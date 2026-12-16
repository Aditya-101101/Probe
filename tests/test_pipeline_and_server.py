import json
import logging

from fastapi.testclient import TestClient
from langchain_core.messages import AIMessage, ToolMessage
from langgraph.errors import GraphRecursionError
import httpx
from openai import RateLimitError

import pipeline
import server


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

