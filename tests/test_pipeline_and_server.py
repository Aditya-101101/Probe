import concurrent.futures
import json
import logging
import threading

from fastapi.testclient import TestClient
from langchain.agents import create_agent
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.errors import GraphRecursionError
import httpx
from openai import AuthenticationError, NotFoundError, RateLimitError

import pipeline
import server
from config import load_settings


class FakeAgent:
    def __init__(self, handler):
        self.handler = handler

    def invoke(self, payload, config=None):
        return self.handler(payload, config)


class FakeWriterChain:
    def __init__(self, chunks):
        self.chunks = chunks

    def stream(self, payload, config=None):
        if callable(self.chunks):
            yield from self.chunks(payload, config)
        else:
            for c in self.chunks:
                yield c


class FakeCriticChain:
    def __init__(self, result):
        self.result = result

    def invoke(self, payload, config=None):
        if callable(self.result):
            return self.result(payload, config)
        return self.result


def _set_keys(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.setenv("GROQ_API_KEY", "gsk-test-secret")
    monkeypatch.setenv("TAVILY_API_KEY", "tvly-test-secret")


def _parse_sse(body_text: str) -> list[dict]:
    events = []
    for frame in body_text.strip().split("\n\n"):
        if frame.startswith("data: "):
            events.append(json.loads(frame[len("data: "):]))
    return events


def test_success_path_event_order_and_request_id_across_logs(monkeypatch, caplog):
    _set_keys(monkeypatch)
    seen_req_ids = []

    def search_handler(payload, config):
        seen_req_ids.append(server.request_id_var.get())
        return {
            "messages": [
                ToolMessage(
                    content="Title: A\nURL: https://example.com\nSnippet: Info",
                    name="web_search",
                    tool_call_id="call_1",
                ),
                AIMessage(content="Summary with https://example.com"),
            ]
        }

    def reader_handler(payload, config):
        seen_req_ids.append(server.request_id_var.get())
        return {
            "messages": [
                ToolMessage(
                    content="[Untrusted webpage text from https://example.com]\nDetails",
                    name="scrape_url",
                    tool_call_id="call_2",
                ),
                AIMessage(content="Reader summary of https://example.com"),
            ]
        }

    monkeypatch.setattr(pipeline, "build_search_agent", lambda cfg: FakeAgent(search_handler))
    monkeypatch.setattr(pipeline, "build_reader_agent", lambda cfg: FakeAgent(reader_handler))
    monkeypatch.setattr(
        pipeline,
        "build_writer_chain",
        lambda cfg: FakeWriterChain(["# Title\n", "Body content"]),
    )
    monkeypatch.setattr(
        pipeline,
        "build_critic_chain",
        lambda cfg: FakeCriticChain("Score: 9/10\n\nOne line verdict:\nGood."),
    )

    caplog.set_level(logging.INFO)
    client = TestClient(server.app)
    resp = client.post("/api/research", json={"topic": "Quantum sensing"})
    assert resp.status_code == 200
    req_id = resp.headers.get("X-Request-ID")
    assert req_id

    events = _parse_sse(resp.text)
    types = [e["type"] for e in events]
    assert types == [
        "stage_start",
        "stage_complete",
        "stage_start",
        "stage_complete",
        "stage_start",
        "report_chunk",
        "report_chunk",
        "stage_complete",
        "stage_start",
        "stage_complete",
        "complete",
    ]
    assert [e.get("stage") for e in events if e["type"] == "stage_start"] == [
        "search",
        "reader",
        "writer",
        "critic",
    ]
    assert seen_req_ids == [req_id, req_id]

    pipeline_records = [r for r in caplog.records if r.name == "pipeline"]
    assert len(pipeline_records) >= 8
    assert all(r.request_id == req_id for r in pipeline_records)
    log_text = "\n".join(r.getMessage() for r in pipeline_records)
    assert "Quantum sensing" not in log_text
    assert "gsk-test-secret" not in log_text
    assert "tvly-test-secret" not in log_text


def test_blank_and_overlong_topic_return_422():
    client = TestClient(server.app)
    r_blank = client.post("/api/research", json={"topic": "   "})
    assert r_blank.status_code == 422

    r_long = client.post("/api/research", json={"topic": "a" * 2001})
    assert r_long.status_code == 422


def test_search_failure_stops_pipeline_without_complete(monkeypatch):
    _set_keys(monkeypatch)

    monkeypatch.setattr(
        pipeline,
        "build_search_agent",
        lambda cfg: FakeAgent(
            lambda p, c: {
                "messages": [
                    ToolMessage(
                        content="Search failed: request timed out.",
                        name="web_search",
                        tool_call_id="1",
                    ),
                    AIMessage(content="I invented some search results."),
                ]
            }
        ),
    )

    events = list(pipeline.run_research_pipeline("Test topic"))
    assert [e["type"] for e in events] == ["stage_start", "error"]


def test_one_scrape_failure_then_success_and_all_scrapes_fail(monkeypatch):
    _set_keys(monkeypatch)
    monkeypatch.setattr(
        pipeline,
        "build_search_agent",
        lambda cfg: FakeAgent(
            lambda p, c: {
                "messages": [
                    ToolMessage(
                        content="Title: T\nURL: https://example.com\nSnippet: S",
                        name="web_search",
                        tool_call_id="1",
                    ),
                    AIMessage(content="Search summary"),
                ]
            }
        ),
    )
    monkeypatch.setattr(
        pipeline, "build_writer_chain", lambda cfg: FakeWriterChain(["Report text"])
    )
    monkeypatch.setattr(
        pipeline, "build_critic_chain", lambda cfg: FakeCriticChain("Score: 8/10")
    )

    # One fail then one success -> preserves reader summary
    monkeypatch.setattr(
        pipeline,
        "build_reader_agent",
        lambda cfg: FakeAgent(
            lambda p, c: {
                "messages": [
                    ToolMessage(
                        content="Could not scrape URL: timeout.",
                        name="scrape_url",
                        tool_call_id="2",
                    ),
                    ToolMessage(
                        content="[Untrusted webpage text from https://example.com]\nActual body",
                        name="scrape_url",
                        tool_call_id="3",
                    ),
                    AIMessage(content="Summary from https://example.com"),
                ]
            }
        ),
    )
    events_recovered = list(pipeline.run_research_pipeline("Test topic"))
    reader_done = next(
        e for e in events_recovered if e["type"] == "stage_complete" and e["stage"] == "reader"
    )
    assert "https://example.com" in reader_done["content"]
    assert events_recovered[-1]["type"] == "complete"

    # All scrapes fail -> continues with fixed no-URL note
    monkeypatch.setattr(
        pipeline,
        "build_reader_agent",
        lambda cfg: FakeAgent(
            lambda p, c: {
                "messages": [
                    ToolMessage(
                        content="Could not scrape URL: error.",
                        name="scrape_url",
                        tool_call_id="2",
                    ),
                    AIMessage(content="Hallucinated summary of https://example.com"),
                ]
            }
        ),
    )
    events_fallback = list(pipeline.run_research_pipeline("Test topic"))
    reader_fallback = next(
        e for e in events_fallback if e["type"] == "stage_complete" and e["stage"] == "reader"
    )
    assert reader_fallback["content"] == pipeline.NO_PAGE_RETRIEVED_NOTE
    assert "http" not in reader_fallback["content"]
    assert events_fallback[-1]["type"] == "complete"


def test_empty_report_and_rate_limit_safe_message(monkeypatch):
    _set_keys(monkeypatch)
    monkeypatch.setattr(
        pipeline,
        "build_search_agent",
        lambda cfg: FakeAgent(
            lambda p, c: {
                "messages": [
                    ToolMessage(
                        content="Title: T\nURL: https://example.com\nSnippet: S",
                        name="web_search",
                        tool_call_id="1",
                    ),
                    AIMessage(content="Search summary"),
                ]
            }
        ),
    )
    monkeypatch.setattr(
        pipeline,
        "build_reader_agent",
        lambda cfg: FakeAgent(
            lambda p, c: {
                "messages": [
                    ToolMessage(
                        content="Page content",
                        name="scrape_url",
                        tool_call_id="2",
                    ),
                    AIMessage(content="Reader summary"),
                ]
            }
        ),
    )

    # Empty report stops before critic or complete
    monkeypatch.setattr(pipeline, "build_writer_chain", lambda cfg: FakeWriterChain(["   "]))
    events_empty = list(pipeline.run_research_pipeline("Test topic"))
    assert events_empty[-1]["type"] == "error"
    assert all(e.get("stage") != "critic" for e in events_empty)
    assert all(e["type"] != "complete" for e in events_empty)

    # Rate limit returns safe message without leaking body
    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    resp = httpx.Response(429, request=req, headers={"retry-after": "5"})
    rate_err = RateLimitError(
        "SECRET_RATE_DETAIL_LEAK",
        response=resp,
        body={"error": {"message": "SECRET_BODY_LEAK"}},
    )

    def raise_rate(p, c):
        raise rate_err

    monkeypatch.setattr(
        pipeline, "build_writer_chain", lambda cfg: FakeWriterChain(raise_rate)
    )
    events_rl = list(pipeline.run_research_pipeline("Test topic"))
    assert events_rl[-1]["type"] == "error"
    assert "Rate limit" in events_rl[-1]["message"]
    assert "SECRET_RATE_DETAIL_LEAK" not in events_rl[-1]["message"]
    assert "SECRET_BODY_LEAK" not in events_rl[-1]["message"]


def test_recursion_limit_handled_safely(monkeypatch):
    _set_keys(monkeypatch)
    monkeypatch.setattr(
        pipeline,
        "build_search_agent",
        lambda cfg: FakeAgent(lambda p, c: (_ for _ in ()).throw(GraphRecursionError("too many steps"))),
    )
    events = list(pipeline.run_research_pipeline("Test topic"))
    assert events[-1]["type"] == "error"
    assert "step limit" in events[-1]["message"].lower()


def test_empty_critic_emits_error_after_report_without_complete(monkeypatch):
    _set_keys(monkeypatch)
    monkeypatch.setattr(
        pipeline,
        "build_search_agent",
        lambda cfg: FakeAgent(
            lambda p, c: {
                "messages": [
                    ToolMessage(
                        content="Title: T\nURL: https://example.com\nSnippet: S",
                        name="web_search",
                        tool_call_id="1",
                    ),
                    AIMessage(content="Search summary"),
                ]
            }
        ),
    )
    monkeypatch.setattr(
        pipeline,
        "build_reader_agent",
        lambda cfg: FakeAgent(
            lambda p, c: {
                "messages": [
                    ToolMessage(
                        content="Scraped body",
                        name="scrape_url",
                        tool_call_id="2",
                    ),
                    AIMessage(content="Reader summary"),
                ]
            }
        ),
    )
    monkeypatch.setattr(
        pipeline, "build_writer_chain", lambda cfg: FakeWriterChain(["# Report\n", "Body"])
    )
    monkeypatch.setattr(
        pipeline, "build_critic_chain", lambda cfg: FakeCriticChain("   ")
    )

    events = list(pipeline.run_research_pipeline("Test topic"))
    types = [e["type"] for e in events]
    assert "report_chunk" in types
    assert "complete" not in types
    assert types[-1] == "error"


def test_usage_callback_and_tool_logs_carry_request_id(monkeypatch, caplog):
    _set_keys(monkeypatch)
    import Tools

    def search_handler(payload, config):
        # Trigger a tool-level log inside the search stage
        Tools.logger.warning("web_search_retry attempt=1 delay=0.50s error_type=TimeoutError")
        cb = config["callbacks"][0]
        cb.on_chat_model_start({}, [])
        return {
            "messages": [
                ToolMessage(
                    content="Title: T\nURL: https://example.com\nSnippet: S",
                    name="web_search",
                    tool_call_id="1",
                ),
                AIMessage(content="Search summary"),
            ]
        }

    def reader_handler(payload, config):
        Tools.logger.warning("scrape_failed host=example.com error_type=Timeout")
        return {
            "messages": [
                ToolMessage(
                    content="Could not scrape URL: timeout.",
                    name="scrape_url",
                    tool_call_id="2",
                ),
                AIMessage(content="Fallback"),
            ]
        }

    monkeypatch.setattr(pipeline, "build_search_agent", lambda cfg: FakeAgent(search_handler))
    monkeypatch.setattr(pipeline, "build_reader_agent", lambda cfg: FakeAgent(reader_handler))
    monkeypatch.setattr(
        pipeline, "build_writer_chain", lambda cfg: FakeWriterChain(["Report text"])
    )
    monkeypatch.setattr(
        pipeline, "build_critic_chain", lambda cfg: FakeCriticChain("Score: 8/10")
    )

    caplog.set_level(logging.INFO)
    client = TestClient(server.app)
    resp = client.post("/api/research", json={"topic": "Topic"})
    assert resp.status_code == 200
    req_id = resp.headers["X-Request-ID"]

    tool_records = [r for r in caplog.records if r.name == "Tools"]
    assert len(tool_records) == 2
    assert all(r.request_id == req_id for r in tool_records)

    pipeline_records = [r for r in caplog.records if r.name == "pipeline"]
    assert all(r.request_id == req_id for r in pipeline_records)
    assert any("input_tokens=unavailable" in r.getMessage() for r in pipeline_records)


def test_concurrent_requests_isolate_request_ids_and_usage_counters(monkeypatch, caplog):
    _set_keys(monkeypatch)
    barrier = threading.Barrier(2, timeout=5)

    class FakeResp:
        def __init__(self, in_tok, out_tok):
            self.llm_output = {
                "token_usage": {
                    "prompt_tokens": in_tok,
                    "completion_tokens": out_tok,
                    "total_tokens": in_tok + out_tok,
                }
            }
            self.generations = []

    def search_handler(payload, config):
        user_msg = payload["messages"][0][1]
        is_first = "Topic Alpha" in user_msg
        barrier.wait()
        cb = config["callbacks"][0]
        cb.on_chat_model_start({}, [])
        cb.on_llm_end(FakeResp(10, 5) if is_first else FakeResp(100, 50))
        return {
            "messages": [
                ToolMessage(
                    content="Title: T\nURL: https://example.com\nSnippet: S",
                    name="web_search",
                    tool_call_id="1",
                ),
                AIMessage(content="Summary Alpha" if is_first else "Summary Beta"),
            ]
        }

    def reader_handler(payload, config):
        cb = config["callbacks"][0]
        cb.on_chat_model_start({}, [])
        cb.on_llm_end(FakeResp(20, 10) if "Topic Alpha" in payload["messages"][0][1] else FakeResp(200, 40))
        return {
            "messages": [
                ToolMessage(
                    content="Scraped text",
                    name="scrape_url",
                    tool_call_id="2",
                ),
                AIMessage(content="Reader summary"),
            ]
        }

    monkeypatch.setattr(pipeline, "build_search_agent", lambda cfg: FakeAgent(search_handler))
    monkeypatch.setattr(pipeline, "build_reader_agent", lambda cfg: FakeAgent(reader_handler))
    monkeypatch.setattr(
        pipeline, "build_writer_chain", lambda cfg: FakeWriterChain(["Report body"])
    )
    monkeypatch.setattr(
        pipeline, "build_critic_chain", lambda cfg: FakeCriticChain("Score: 8/10")
    )

    caplog.set_level(logging.INFO)
    client = TestClient(server.app)

    def run_req(topic):
        return client.post("/api/research", json={"topic": topic})

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(run_req, "Topic Alpha")
        f2 = pool.submit(run_req, "Topic Beta")
        r1 = f1.result(timeout=10)
        r2 = f2.result(timeout=10)

    assert r1.status_code == 200
    assert r2.status_code == 200
    id1 = r1.headers["X-Request-ID"]
    id2 = r2.headers["X-Request-ID"]
    assert id1 != id2

    search_logs_1 = [
        r.getMessage()
        for r in caplog.records
        if r.name == "pipeline"
        and getattr(r, "request_id", None) == id1
        and "stage_complete stage=search" in r.getMessage()
    ]
    search_logs_2 = [
        r.getMessage()
        for r in caplog.records
        if r.name == "pipeline"
        and getattr(r, "request_id", None) == id2
        and "stage_complete stage=search" in r.getMessage()
    ]
    assert len(search_logs_1) == 1 and "total_tokens=15" in search_logs_1[0]
    assert len(search_logs_2) == 1 and "total_tokens=150" in search_logs_2[0]


def test_provider_errors_never_leak_keys_prompts_topics_or_scraped_content(monkeypatch, caplog):
    _set_keys(monkeypatch)
    secret_topic = "SECRET_TOPIC_XYZ"
    secret_blob = "gsk_SECRET_KEY_123 SECRET_PROMPT_ABC SECRET_SCRAPED_HTML"

    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    resp = httpx.Response(401, request=req)
    auth_err = AuthenticationError(
        f"Invalid key {secret_blob} for {secret_topic}",
        response=resp,
        body={"error": {"message": secret_blob}},
    )

    monkeypatch.setattr(
        pipeline,
        "build_search_agent",
        lambda cfg: FakeAgent(lambda p, c: (_ for _ in ()).throw(auth_err)),
    )

    caplog.set_level(logging.DEBUG)
    client = TestClient(server.app)
    r = client.post("/api/research", json={"topic": secret_topic})
    assert r.status_code == 200
    events = _parse_sse(r.text)
    assert events[-1]["type"] == "error"
    assert secret_blob not in events[-1]["message"]
    assert secret_topic not in events[-1]["message"]

    all_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "SECRET_KEY_123" not in all_logs
    assert "SECRET_PROMPT_ABC" not in all_logs
    assert secret_topic not in all_logs
    assert "SECRET_SCRAPED_HTML" not in all_logs


def test_model_not_found_maps_to_safe_configuration_error(monkeypatch, caplog):
    _set_keys(monkeypatch)
    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    resp = httpx.Response(404, request=req)
    not_found = NotFoundError(
        "Model bad-model does not exist RAW_DETAIL",
        response=resp,
        body={"error": {"message": "RAW_BODY_DETAIL"}},
    )

    monkeypatch.setattr(
        pipeline,
        "build_search_agent",
        lambda cfg: FakeAgent(lambda p, c: (_ for _ in ()).throw(not_found)),
    )

    caplog.set_level(logging.INFO)
    client = TestClient(server.app)
    r = client.post("/api/research", json={"topic": "Test topic"})
    assert r.status_code == 200
    events = _parse_sse(r.text)
    assert events[-1]["type"] == "error"
    assert "model configuration" in events[-1]["message"].lower()
    assert "RAW_DETAIL" not in events[-1]["message"]
    assert "RAW_BODY_DETAIL" not in events[-1]["message"]
    all_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "RAW_DETAIL" not in all_logs
    assert "RAW_BODY_DETAIL" not in all_logs


def test_agent_recursion_limit_fits_two_tool_calls_and_blocks_infinite_loop():
    @tool
    def dummy_tool(x: str) -> str:
        """Dummy tool."""
        return f"result:{x}"

    class SequenceToolModel(BaseChatModel):
        calls_to_make: int = 2
        _count: int = 0

        @property
        def _llm_type(self) -> str:
            return "fake-seq"

        def bind_tools(self, tools, **kwargs):
            return self

        def _generate(self, messages, stop=None, run_manager=None, **kwargs):
            self._count += 1
            if self._count <= self.calls_to_make:
                msg = AIMessage(
                    content="",
                    tool_calls=[
                        {
                            "id": f"call_{self._count}",
                            "name": "dummy_tool",
                            "args": {"x": str(self._count)},
                        }
                    ],
                )
            else:
                msg = AIMessage(content="Final verified summary")
            return ChatResult(generations=[ChatGeneration(message=msg)])

    limit = load_settings().agent_recursion_limit
    assert limit == 10

    two_call_agent = create_agent(
        model=SequenceToolModel(calls_to_make=2),
        tools=[dummy_tool],
        system_prompt="Test",
    )
    out = two_call_agent.invoke(
        {"messages": [("user", "hi")]},
        config={"recursion_limit": limit},
    )
    assert out["messages"][-1].content == "Final verified summary"

    loop_agent = create_agent(
        model=SequenceToolModel(calls_to_make=100),
        tools=[dummy_tool],
        system_prompt="Test",
    )
    try:
        loop_agent.invoke(
            {"messages": [("user", "hi")]},
            config={"recursion_limit": limit},
        )
        assert False, "Expected GraphRecursionError"
    except GraphRecursionError:
        pass


