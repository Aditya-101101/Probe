import logging
import time
from collections.abc import Iterator

import httpx
import requests
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import ToolMessage
from langgraph.errors import GraphRecursionError
from openai import (
    APIConnectionError, APIStatusError, APITimeoutError,
    AuthenticationError, NotFoundError, PermissionDeniedError, RateLimitError,
)

from Agents import build_critic_chain, build_reader_agent, build_search_agent, build_writer_chain
from config import ConfigurationError, load_settings, require_llm_api_key, require_tavily_api_key
from logging_config import configure_logging

logger = logging.getLogger(__name__)

NO_PAGE_RETRIEVED_NOTE = (
    "No external webpage could be retrieved during reading; "
    "synthesize from verified search results only."
)
_CONNECTION_ERRORS = (
    APITimeoutError, APIConnectionError, TimeoutError,
    httpx.TimeoutException, httpx.ConnectError,
    requests.exceptions.Timeout, requests.exceptions.ConnectionError,
)


class _UsageCallbackHandler(BaseCallbackHandler):
    def __init__(self) -> None:
        self.request_count = 0
        self.input_tokens = 0
        self.output_tokens = 0
        self.total_tokens = 0
        self._has_usage = False

    def on_chat_model_start(self, serialized, messages, **kwargs) -> None:
        self.request_count += 1

    def on_llm_start(self, serialized, prompts, **kwargs) -> None:
        self.request_count += 1

    def on_llm_end(self, response, **kwargs) -> None:
        usage = self._extract_usage(response)
        if not usage:
            return
        self._has_usage = True
        in_tok = int(usage.get("input_tokens") or usage.get("prompt_tokens") or 0)
        out_tok = int(usage.get("output_tokens") or usage.get("completion_tokens") or 0)
        raw_total = usage.get("total_tokens")
        self.input_tokens += in_tok
        self.output_tokens += out_tok
        self.total_tokens += in_tok + out_tok if raw_total is None else int(raw_total)

    @staticmethod
    def _extract_usage(response) -> dict | None:
        llm_output = getattr(response, "llm_output", None)
        if isinstance(llm_output, dict):
            usage = llm_output.get("token_usage") or llm_output.get("usage_metadata")
            if isinstance(usage, dict) and usage:
                return usage
        for group in getattr(response, "generations", None) or []:
            for gen in group:
                msg = getattr(gen, "message", None)
                usage = getattr(msg, "usage_metadata", None)
                if isinstance(usage, dict) and usage:
                    return usage
                meta = getattr(msg, "response_metadata", None)
                if isinstance(meta, dict):
                    token_usage = meta.get("token_usage")
                    if isinstance(token_usage, dict) and token_usage:
                        return token_usage
        return None

    def summary_fields(self) -> str:
        if not self._has_usage:
            return (
                f"llm_requests={self.request_count} "
                "input_tokens=unavailable output_tokens=unavailable total_tokens=unavailable"
            )
        return (
            f"llm_requests={self.request_count} input_tokens={self.input_tokens} "
            f"output_tokens={self.output_tokens} total_tokens={self.total_tokens}"
        )


def _extract_text(content) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(str(item["text"]) if isinstance(item, dict) and "text" in item else str(item) for item in content)
    return str(content or "")


def _tool_message_texts(agent_result: dict, expected_tool_name: str) -> list[str]:
    texts = []
    for msg in agent_result.get("messages", []):
        is_tool = isinstance(msg, ToolMessage) or getattr(msg, "type", None) == "tool"
        if not is_tool or getattr(msg, "status", None) == "error":
            continue
        msg_name = getattr(msg, "name", None)
        if msg_name is not None and msg_name != expected_tool_name:
            continue
        texts.append(_extract_text(getattr(msg, "content", "")))
    return texts


def _is_search_success(text: str) -> bool:
    stripped = text.strip()
    return bool(stripped) and not stripped.startswith("Search failed:") and stripped != "No search results found."


def _is_scrape_success(text: str) -> bool:
    stripped = text.strip()
    return bool(stripped) and not stripped.startswith("Could not scrape URL:")


def _map_search_failure_message(tool_texts: list[str]) -> str:
    lowered = [t.lower() for t in tool_texts]
    if lowered and all("usage limit reached" in t for t in lowered):
        return "Rate limit reached. Please wait a moment and try again."
    if lowered and all("authentication error" in t or "not configured" in t for t in lowered):
        return "Research service is not configured properly."
    return "Could not find search results for this topic."


def _provider_error_fields(exc: Exception) -> tuple[str, str]:
    status = getattr(exc, "status_code", None)
    if status is None:
        status = getattr(getattr(exc, "response", None), "status_code", None)
    status_str = str(status) if isinstance(status, int) else "-"
    raw_code = getattr(exc, "code", None)
    if raw_code is None:
        body = getattr(exc, "body", None)
        if isinstance(body, dict):
            err_obj = body.get("error")
            raw_code = err_obj.get("code") if isinstance(err_obj, dict) else body.get("code")
    if isinstance(raw_code, str) and raw_code.replace("_", "").replace("-", "").isalnum():
        return status_str, raw_code[:40]
    return status_str, "-"


def _safe_retry_after(exc: Exception) -> str:
    headers = getattr(getattr(exc, "response", None), "headers", None)
    if not headers:
        return "-"
    value = str(headers.get("retry-after", "")).strip()[:32]
    if value and all(ch.isalnum() or ch in " .:-,+/" for ch in value):
        return value
    return "-"


def _map_exception_to_message(exc: Exception, stage: str) -> str:
    error_type = type(exc).__name__
    status, code = _provider_error_fields(exc)
    level = logging.ERROR

    if isinstance(exc, GraphRecursionError):
        event = "pipeline_recursion_limit"
        diagnostic = "agent_step_limit_exceeded"
        message = "Research stopped because an agent exceeded its step limit."
    elif isinstance(exc, ConfigurationError):
        event = "pipeline_config_error"
        diagnostic = str(exc)
        message = "Research service is not configured properly."
    elif isinstance(exc, RateLimitError) or error_type == "ResourceExhausted":
        level = logging.WARNING
        event = "pipeline_rate_limit"
        diagnostic = f"provider_rate_limit retry_after={_safe_retry_after(exc)}"
        message = "Rate limit reached. Please wait a moment and try again."
    elif isinstance(exc, _CONNECTION_ERRORS):
        level = logging.WARNING
        event = "pipeline_connection_error"
        diagnostic = "timeout_or_connection_failure"
        message = "Research request timed out or could not reach an external service."
    elif isinstance(exc, NotFoundError):
        event = "pipeline_model_not_found"
        diagnostic = "model_not_found"
        message = "Research service model configuration is invalid or unavailable."
    elif isinstance(exc, (AuthenticationError, PermissionDeniedError)):
        event = "pipeline_auth_error"
        diagnostic = "provider_auth_rejected"
        message = "Research service is not configured properly."
    elif isinstance(exc, APIStatusError):
        level = logging.WARNING
        event = "pipeline_provider_error"
        diagnostic = "provider_http_error"
        if status == "429":
            message = "Rate limit reached. Please wait a moment and try again."
        elif status in ("401", "403"):
            message = "Research service is not configured properly."
        elif status == "404":
            message = "Research service model configuration is invalid or unavailable."
        else:
            message = "Research execution failed."
    else:
        logger.exception(
            "pipeline_unexpected_error stage=%s error_type=%s diagnostic=unexpected_failure",
            stage, error_type,
        )
        return "Research execution failed."

    logger.log(
        level,
        "%s stage=%s error_type=%s status=%s code=%s diagnostic=%s",
        event, stage, error_type, status, code, diagnostic,
    )
    return message


def _begin_stage(stage: str) -> tuple[float, _UsageCallbackHandler, dict]:
    logger.info("stage_start stage=%s", stage)
    return time.perf_counter(), _UsageCallbackHandler(), {"type": "stage_start", "stage": stage}


def _complete_stage(stage: str, start: float, usage: _UsageCallbackHandler, content: str) -> dict:
    duration = round(time.perf_counter() - start, 2)
    logger.info("stage_complete stage=%s duration=%.2fs %s", stage, duration, usage.summary_fields())
    return {"type": "stage_complete", "stage": stage, "content": content, "duration": duration}


def _fail_stage(stage: str, start: float, usage: _UsageCallbackHandler, reason: str, message: str) -> dict:
    duration = round(time.perf_counter() - start, 2)
    logger.warning("stage_failed stage=%s reason=%s duration=%.2fs %s", stage, reason, duration, usage.summary_fields())
    return {"type": "error", "message": message}


def run_research_pipeline(topic: str) -> Iterator[dict]:
    cfg = load_settings()
    clean_topic = topic.strip()
    if not clean_topic:
        yield {"type": "error", "message": "Research topic must not be empty."}
        return
    if len(clean_topic) > cfg.max_topic_length:
        yield {"type": "error", "message": f"Research topic must not exceed {cfg.max_topic_length} characters."}
        return

    pipeline_start = time.perf_counter()
    current_stage = "config"
    status = "interrupted"
    logger.info("pipeline_start topic_length=%d", len(clean_topic))

    try:
        require_llm_api_key(cfg)
        require_tavily_api_key(cfg)

        # Stage 1: Search Agent
        current_stage = "search"
        stage_start, search_cb, start_event = _begin_stage(current_stage)
        yield start_event
        search_prompt = f"Find recent, reliable and detailed information about: {clean_topic}"
        search_result = build_search_agent(cfg).invoke(
            {"messages": [("user", search_prompt)]},
            config={"callbacks": [search_cb], "recursion_limit": cfg.agent_recursion_limit},
        )
        search_tools = _tool_message_texts(search_result, "web_search")
        search_results = _extract_text(search_result["messages"][-1].content)
        if not any(_is_search_success(t) for t in search_tools):
            status = "failed"
            yield _fail_stage(current_stage, stage_start, search_cb, "no_successful_search", _map_search_failure_message(search_tools))
            return
        if not search_results.strip():
            status = "failed"
            yield _fail_stage(current_stage, stage_start, search_cb, "empty_summary", "Could not find search results for this topic.")
            return
        yield _complete_stage(current_stage, stage_start, search_cb, search_results)

        # Stage 2: Reader Agent
        current_stage = "reader"
        stage_start, reader_cb, start_event = _begin_stage(current_stage)
        yield start_event
        reader_prompt = (
            f"Based on the following search results about '{clean_topic}', "
            "pick the most relevant URL and scrape it for deeper content.\n\n"
            f"Search Results:\n{search_results}"
        )
        reader_result = build_reader_agent(cfg).invoke(
            {"messages": [("user", reader_prompt)]},
            config={"callbacks": [reader_cb], "recursion_limit": cfg.agent_recursion_limit},
        )
        reader_tools = _tool_message_texts(reader_result, "scrape_url")
        scraped_content = _extract_text(reader_result["messages"][-1].content)
        if not any(_is_scrape_success(t) for t in reader_tools):
            logger.warning("reader_fallback stage=reader reason=no_page_retrieved")
            scraped_content = NO_PAGE_RETRIEVED_NOTE
        elif not scraped_content.strip():
            scraped_content = "\n\n".join(t for t in reader_tools if _is_scrape_success(t))
        yield _complete_stage(current_stage, stage_start, reader_cb, scraped_content)

        # Stage 3: Writer Chain (streamed)
        current_stage = "writer"
        stage_start, writer_cb, start_event = _begin_stage(current_stage)
        yield start_event
        research_combined = f"SEARCH RESULTS:\n{search_results}\n\nDETAILED SCRAPED CONTENT:\n{scraped_content}"
        report_chunks = []
        for chunk in build_writer_chain(cfg).stream(
            {"topic": clean_topic, "research": research_combined},
            config={"callbacks": [writer_cb]},
        ):
            if chunk:
                report_chunks.append(chunk)
                yield {"type": "report_chunk", "content": chunk}

        report = "".join(report_chunks)
        if not report.strip():
            status = "failed"
            yield _fail_stage(current_stage, stage_start, writer_cb, "empty_report", "Could not generate a research report.")
            return
        yield _complete_stage(current_stage, stage_start, writer_cb, report)

        # Stage 4: Critic Chain
        current_stage = "critic"
        stage_start, critic_cb, start_event = _begin_stage(current_stage)
        yield start_event
        feedback = _extract_text(build_critic_chain(cfg).invoke({"report": report}, config={"callbacks": [critic_cb]}))
        if not feedback.strip():
            status = "failed"
            yield _fail_stage(current_stage, stage_start, critic_cb, "empty_feedback", "Could not complete the critic review.")
            return
        yield _complete_stage(current_stage, stage_start, critic_cb, feedback)

        status = "completed"
        yield {"type": "complete", "duration": round(time.perf_counter() - pipeline_start, 2)}

    except Exception as exc:
        status = "failed"
        yield {"type": "error", "message": _map_exception_to_message(exc, current_stage)}
    finally:
        logger.info("pipeline_complete total_duration=%.2fs status=%s", round(time.perf_counter() - pipeline_start, 2), status)


if __name__ == "__main__":
    configure_logging(load_settings().log_level)
    for event in run_research_pipeline(input("\nEnter a research topic: ")):
        event_type = event["type"]
        if event_type == "stage_start":
            print(f"\n{'=' * 50}\nStage started: {event['stage']}\n{'=' * 50}")
        elif event_type == "report_chunk":
            print(event["content"], end="", flush=True)
        elif event_type == "stage_complete":
            if event["stage"] != "writer":
                print(event["content"])
            print(f"\n[{event['stage']} completed in {event['duration']}s]")
        elif event_type == "complete":
            print(f"\nResearch complete in {event['duration']}s")
        elif event_type == "error":
            print(f"\nError: {event['message']}")
