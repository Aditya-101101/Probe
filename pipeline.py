import logging
import time
from collections.abc import Iterator

import httpx
import requests
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import ToolMessage
from langgraph.errors import GraphRecursionError
from openai import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AuthenticationError,
    NotFoundError,
    PermissionDeniedError,
    RateLimitError,
)

from Agents import (
    build_critic_chain,
    build_reader_agent,
    build_search_agent,
    build_writer_chain,
)
from config import (
    ConfigurationError,
    load_settings,
    require_llm_api_key,
    require_tavily_api_key,
)
from logging_config import configure_logging

logger = logging.getLogger(__name__)

NO_PAGE_RETRIEVED_NOTE = (
    "No external webpage could be retrieved during reading; "
    "synthesize from verified search results only."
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
        in_tok = usage.get("input_tokens") or usage.get("prompt_tokens") or 0
        out_tok = usage.get("output_tokens") or usage.get("completion_tokens") or 0
        tot_tok = usage.get("total_tokens")
        if tot_tok is None:
            tot_tok = in_tok + out_tok
        self.input_tokens += int(in_tok)
        self.output_tokens += int(out_tok)
        self.total_tokens += int(tot_tok)

    @staticmethod
    def _extract_usage(response) -> dict | None:
        llm_output = getattr(response, "llm_output", None)
        if isinstance(llm_output, dict):
            token_usage = llm_output.get("token_usage") or llm_output.get("usage_metadata")
            if isinstance(token_usage, dict) and token_usage:
                return token_usage

        for group in getattr(response, "generations", None) or []:
            for gen in group:
                msg = getattr(gen, "message", None)
                if msg is None:
                    continue
                usage_meta = getattr(msg, "usage_metadata", None)
                if isinstance(usage_meta, dict) and usage_meta:
                    return usage_meta
                resp_meta = getattr(msg, "response_metadata", None)
                if isinstance(resp_meta, dict):
                    token_usage = resp_meta.get("token_usage")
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
            f"llm_requests={self.request_count} "
            f"input_tokens={self.input_tokens} "
            f"output_tokens={self.output_tokens} "
            f"total_tokens={self.total_tokens}"
        )


def _extract_text(content) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict) and "text" in item:
                parts.append(str(item["text"]))
            else:
                parts.append(str(item))
        return "\n".join(parts)
    return str(content or "")


def _tool_message_texts(agent_result: dict, expected_tool_name: str) -> list[str]:
    texts = []
    for msg in agent_result.get("messages", []):
        is_tool = isinstance(msg, ToolMessage) or getattr(msg, "type", None) == "tool"
        if not is_tool:
            continue
        msg_name = getattr(msg, "name", None)
        if msg_name is not None and msg_name != expected_tool_name:
            continue
        if getattr(msg, "status", None) == "error":
            continue
        texts.append(_extract_text(getattr(msg, "content", "")))
    return texts


def _is_search_success(text: str) -> bool:
    stripped = text.strip()
    return (
        bool(stripped)
        and not stripped.startswith("Search failed:")
        and stripped != "No search results found."
    )


def _is_scrape_success(text: str) -> bool:
    stripped = text.strip()
    return bool(stripped) and not stripped.startswith("Could not scrape URL:")


def _map_search_failure_message(tool_texts: list[str]) -> str:
    if tool_texts and all("usage limit reached" in t.lower() for t in tool_texts):
        return "Rate limit reached. Please wait a moment and try again."
    if tool_texts and all(
        "authentication error" in t.lower() or "not configured" in t.lower()
        for t in tool_texts
    ):
        return "Research service is not configured properly."
    return "Could not find search results for this topic."


def _map_exception_to_message(exc: Exception, stage: str) -> str:
    if isinstance(exc, GraphRecursionError):
        logger.error("pipeline_recursion_limit stage=%s", stage)
        return "Research stopped because an agent exceeded its step limit."
    if isinstance(exc, ConfigurationError):
        logger.error("pipeline_config_error stage=%s error=%s", stage, exc)
        return "Research service is not configured properly."
    if isinstance(exc, RateLimitError) or type(exc).__name__ == "ResourceExhausted":
        retry_after = "-"
        resp = getattr(exc, "response", None)
        if resp is not None and hasattr(resp, "headers"):
            retry_after = resp.headers.get("retry-after", "-")
        logger.warning(
            "pipeline_rate_limit stage=%s retry_after=%s", stage, retry_after
        )
        return "Rate limit reached. Please wait a moment and try again."
    if isinstance(
        exc,
        (
            APITimeoutError,
            APIConnectionError,
            TimeoutError,
            httpx.TimeoutException,
            httpx.ConnectError,
            requests.exceptions.Timeout,
            requests.exceptions.ConnectionError,
        ),
    ):
        logger.warning(
            "pipeline_connection_error stage=%s error_type=%s",
            stage,
            type(exc).__name__,
        )
        return "Research request timed out or could not reach an external service."
    if isinstance(exc, NotFoundError):
        logger.error(
            "pipeline_model_not_found stage=%s error_type=%s",
            stage,
            type(exc).__name__,
        )
        return "Research service model configuration is invalid or unavailable."
    if isinstance(exc, (AuthenticationError, PermissionDeniedError)):
        logger.error(
            "pipeline_auth_error stage=%s error_type=%s",
            stage,
            type(exc).__name__,
        )
        return "Research service is not configured properly."
    if isinstance(exc, APIStatusError):
        status = getattr(exc, "status_code", "-")
        logger.warning(
            "pipeline_provider_error stage=%s status=%s", stage, status
        )
        if status == 429:
            return "Rate limit reached. Please wait a moment and try again."
        if status in (401, 403):
            return "Research service is not configured properly."
        if status == 404:
            return "Research service model configuration is invalid or unavailable."
        return "Research execution failed."

    logger.exception("pipeline_unexpected_error stage=%s", stage)
    return "Research execution failed."


def run_research_pipeline(topic: str) -> Iterator[dict]:
    cfg = load_settings()
    clean_topic = topic.strip()
    if not clean_topic:
        yield {"type": "error", "message": "Research topic must not be empty."}
        return
    if len(clean_topic) > cfg.max_topic_length:
        yield {
            "type": "error",
            "message": f"Research topic must not exceed {cfg.max_topic_length} characters.",
        }
        return

    pipeline_start = time.perf_counter()
    current_stage = "config"
    logger.info("pipeline_start topic_length=%d", len(clean_topic))

    try:
        require_llm_api_key(cfg)
        require_tavily_api_key(cfg)

        # Stage 1: Search Agent
        current_stage = "search"
        logger.info("stage_start stage=search")
        yield {"type": "stage_start", "stage": "search"}
        stage_start = time.perf_counter()
        search_cb = _UsageCallbackHandler()
        search_agent = build_search_agent(cfg)
        search_result = search_agent.invoke(
            {
                "messages": [
                    (
                        "user",
                        f"Find recent, reliable and detailed information about: {clean_topic}",
                    )
                ]
            },
            config={
                "callbacks": [search_cb],
                "recursion_limit": cfg.agent_recursion_limit,
            },
        )
        search_tool_texts = _tool_message_texts(search_result, "web_search")
        search_results = _extract_text(search_result["messages"][-1].content)

        if not any(_is_search_success(t) for t in search_tool_texts):
            duration = round(time.perf_counter() - stage_start, 2)
            logger.warning(
                "stage_failed stage=search reason=no_successful_search duration=%.2fs %s",
                duration,
                search_cb.summary_fields(),
            )
            logger.info(
                "pipeline_complete total_duration=%.2fs status=error",
                round(time.perf_counter() - pipeline_start, 2),
            )
            yield {"type": "error", "message": _map_search_failure_message(search_tool_texts)}
            return

        if not search_results.strip():
            duration = round(time.perf_counter() - stage_start, 2)
            logger.warning(
                "stage_failed stage=search reason=empty_summary duration=%.2fs %s",
                duration,
                search_cb.summary_fields(),
            )
            logger.info(
                "pipeline_complete total_duration=%.2fs status=error",
                round(time.perf_counter() - pipeline_start, 2),
            )
            yield {
                "type": "error",
                "message": "Could not find search results for this topic.",
            }
            return

        search_duration = round(time.perf_counter() - stage_start, 2)
        logger.info(
            "stage_complete stage=search duration=%.2fs %s",
            search_duration,
            search_cb.summary_fields(),
        )
        yield {
            "type": "stage_complete",
            "stage": "search",
            "content": search_results,
            "duration": search_duration,
        }

        # Stage 2: Reader Agent
        current_stage = "reader"
        logger.info("stage_start stage=reader")
        yield {"type": "stage_start", "stage": "reader"}
        stage_start = time.perf_counter()
        reader_cb = _UsageCallbackHandler()
        reader_agent = build_reader_agent(cfg)
        reader_result = reader_agent.invoke(
            {
                "messages": [
                    (
                        "user",
                        f"Based on the following search results about '{clean_topic}', "
                        f"pick the most relevant URL and scrape it for deeper content.\n\n"
                        f"Search Results:\n{search_results}",
                    )
                ]
            },
            config={
                "callbacks": [reader_cb],
                "recursion_limit": cfg.agent_recursion_limit,
            },
        )
        reader_tool_texts = _tool_message_texts(reader_result, "scrape_url")
        scraped_content = _extract_text(reader_result["messages"][-1].content)

        if not any(_is_scrape_success(t) for t in reader_tool_texts):
            logger.warning("reader_fallback stage=reader reason=no_page_retrieved")
            scraped_content = NO_PAGE_RETRIEVED_NOTE
        elif not scraped_content.strip():
            scraped_content = "\n\n".join(
                t for t in reader_tool_texts if _is_scrape_success(t)
            )

        reader_duration = round(time.perf_counter() - stage_start, 2)
        logger.info(
            "stage_complete stage=reader duration=%.2fs %s",
            reader_duration,
            reader_cb.summary_fields(),
        )
        yield {
            "type": "stage_complete",
            "stage": "reader",
            "content": scraped_content,
            "duration": reader_duration,
        }

        # Stage 3: Writer Chain (streamed)
        current_stage = "writer"
        logger.info("stage_start stage=writer")
        yield {"type": "stage_start", "stage": "writer"}
        stage_start = time.perf_counter()
        writer_cb = _UsageCallbackHandler()
        writer_chain = build_writer_chain(cfg)
        research_combined = (
            f"SEARCH RESULTS:\n{search_results}\n\n"
            f"DETAILED SCRAPED CONTENT:\n{scraped_content}"
        )
        report_chunks = []
        for chunk in writer_chain.stream(
            {"topic": clean_topic, "research": research_combined},
            config={"callbacks": [writer_cb]},
        ):
            if chunk:
                report_chunks.append(chunk)
                yield {"type": "report_chunk", "content": chunk}

        report = "".join(report_chunks)
        writer_duration = round(time.perf_counter() - stage_start, 2)
        if not report.strip():
            logger.warning(
                "stage_failed stage=writer reason=empty_report duration=%.2fs %s",
                writer_duration,
                writer_cb.summary_fields(),
            )
            logger.info(
                "pipeline_complete total_duration=%.2fs status=error",
                round(time.perf_counter() - pipeline_start, 2),
            )
            yield {
                "type": "error",
                "message": "Could not generate a research report.",
            }
            return

        logger.info(
            "stage_complete stage=writer duration=%.2fs %s",
            writer_duration,
            writer_cb.summary_fields(),
        )
        yield {
            "type": "stage_complete",
            "stage": "writer",
            "content": report,
            "duration": writer_duration,
        }

        # Stage 4: Critic Chain
        current_stage = "critic"
        logger.info("stage_start stage=critic")
        yield {"type": "stage_start", "stage": "critic"}
        stage_start = time.perf_counter()
        critic_cb = _UsageCallbackHandler()
        critic_chain = build_critic_chain(cfg)
        feedback = _extract_text(
            critic_chain.invoke(
                {"report": report},
                config={"callbacks": [critic_cb]},
            )
        )
        critic_duration = round(time.perf_counter() - stage_start, 2)
        if not feedback.strip():
            logger.warning(
                "stage_failed stage=critic reason=empty_feedback duration=%.2fs %s",
                critic_duration,
                critic_cb.summary_fields(),
            )
            logger.info(
                "pipeline_complete total_duration=%.2fs status=error",
                round(time.perf_counter() - pipeline_start, 2),
            )
            yield {
                "type": "error",
                "message": "Could not complete the critic review.",
            }
            return

        logger.info(
            "stage_complete stage=critic duration=%.2fs %s",
            critic_duration,
            critic_cb.summary_fields(),
        )
        yield {
            "type": "stage_complete",
            "stage": "critic",
            "content": feedback,
            "duration": critic_duration,
        }

        total_duration = round(time.perf_counter() - pipeline_start, 2)
        logger.info(
            "pipeline_complete total_duration=%.2fs status=completed",
            total_duration,
        )
        yield {
            "type": "complete",
            "duration": total_duration,
        }

    except Exception as exc:
        safe_message = _map_exception_to_message(exc, current_stage)
        logger.info(
            "pipeline_complete total_duration=%.2fs status=error",
            round(time.perf_counter() - pipeline_start, 2),
        )
        yield {"type": "error", "message": safe_message}


if __name__ == "__main__":
    configure_logging(load_settings().log_level)
    user_topic = input("\nEnter a research topic: ")
    for event in run_research_pipeline(user_topic):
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
