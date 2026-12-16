import socket
from unittest.mock import MagicMock

import requests
from tavily.errors import InvalidAPIKeyError, TimeoutError as TavilyTimeoutError, UsageLimitExceededError

import Tools


def _mock_public_dns(monkeypatch, ip="93.184.216.34"):
    monkeypatch.setattr(
        Tools.socket,
        "getaddrinfo",
        lambda host, port, type=0: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))],
    )


def _make_response(
    status_code=200,
    headers=None,
    chunks=None,
):
    resp = MagicMock()
    resp.status_code = status_code
    resp.headers = headers or {"Content-Type": "text/html; charset=utf-8"}
    resp.encoding = "utf-8"
    resp.apparent_encoding = "utf-8"
    resp.iter_content.return_value = chunks or [b"<html><body><p>Hello world</p></body></html>"]
    resp.__enter__.return_value = resp
    resp.__exit__.return_value = False
    if status_code >= 400:
        err = requests.exceptions.HTTPError(f"HTTP {status_code}", response=resp)
        resp.raise_for_status.side_effect = err
    else:
        resp.raise_for_status.return_value = None
    return resp


def test_ssrf_blocks_private_ip_and_redirect_to_private_ip(monkeypatch):
    monkeypatch.setattr(
        Tools.socket,
        "getaddrinfo",
        lambda host, port, type=0: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("127.0.0.1", port))],
    )
    out = Tools.scrape_url.invoke({"url": "http://localhost/admin"})
    assert out.startswith("Could not scrape URL:")
    assert "blocked" in out.lower()

    # Now public first hop, redirect to private IP
    def mixed_dns(host, port, type=0):
        ip = "10.0.0.5" if host == "internal.example" else "93.184.216.34"
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))]

    monkeypatch.setattr(Tools.socket, "getaddrinfo", mixed_dns)
    redirect_resp = _make_response(
        status_code=302,
        headers={"Location": "http://internal.example/secret"},
    )
    monkeypatch.setattr(Tools.requests, "get", lambda *a, **kw: redirect_resp)

    out2 = Tools.scrape_url.invoke({"url": "https://public.example.com/start"})
    assert out2.startswith("Could not scrape URL:")
    assert "blocked" in out2.lower()
    redirect_resp.__exit__.assert_called()


def test_scrape_retry_bounded_and_honors_capped_retry_after(monkeypatch):
    _mock_public_dns(monkeypatch)
    monkeypatch.setenv("TOOL_MAX_RETRIES", "2")
    sleeps = []
    monkeypatch.setattr(Tools.time, "sleep", lambda s: sleeps.append(s))

    r429 = _make_response(status_code=429, headers={"Retry-After": "99"})
    r200 = _make_response(status_code=200, chunks=[b"<html><body><p>Recovered</p></body></html>"])
    calls = []

    def fake_get(*args, **kwargs):
        calls.append(1)
        return r429 if len(calls) <= 2 else r200

    monkeypatch.setattr(Tools.requests, "get", fake_get)
    out = Tools.scrape_url.invoke({"url": "https://example.com/page?token=secret"})
    assert "Recovered" in out
    assert len(calls) == 3
    assert sleeps == [10.0, 10.0]

    # Permanent 404 is not retried
    calls.clear()
    sleeps.clear()
    r404 = _make_response(status_code=404)
    monkeypatch.setattr(Tools.requests, "get", lambda *a, **kw: (calls.append(1) or r404))
    out_404 = Tools.scrape_url.invoke({"url": "https://example.com/missing"})
    assert out_404.startswith("Could not scrape URL:")
    assert len(calls) == 1
    assert sleeps == []


def test_scrape_rejects_non_html_and_caps_bytes(monkeypatch):
    _mock_public_dns(monkeypatch)
    pdf_resp = _make_response(status_code=200, headers={"Content-Type": "application/pdf"})
    monkeypatch.setattr(Tools.requests, "get", lambda *a, **kw: pdf_resp)
    out_pdf = Tools.scrape_url.invoke({"url": "https://example.com/doc.pdf"})
    assert out_pdf.startswith("Could not scrape URL:")

    monkeypatch.setenv("SCRAPE_MAX_BYTES", "25")
    big_resp = _make_response(
        status_code=200,
        chunks=[b"<html><body>Hello ", b"World Extra Ignored</body></html>"],
    )
    monkeypatch.setattr(Tools.requests, "get", lambda *a, **kw: big_resp)
    out_big = Tools.scrape_url.invoke({"url": "https://example.com/big"})
    assert "Hello World" in out_big
    assert "Extra Ignored" not in out_big


def test_web_search_retries_transient_skips_permanent_and_handles_none_content(monkeypatch):
    monkeypatch.setenv("TAVILY_API_KEY", "tvly-test")
    monkeypatch.setenv("TOOL_MAX_RETRIES", "2")
    monkeypatch.setattr(Tools.time, "sleep", lambda s: None)

    # 1. Transient timeout twice then success with content: None
    attempts = []

    class FakeClient:
        def search(self, **kwargs):
            attempts.append(kwargs)
            if len(attempts) < 3:
                raise TavilyTimeoutError(20)
            return {
                "results": [
                    {"title": "Doc 1", "url": "https://example.com/1", "content": None}
                ]
            }

    monkeypatch.setattr(Tools, "get_tavily_client", lambda cfg: FakeClient())
    res = Tools.web_search.invoke({"query": "test query"})
    assert len(attempts) == 3
    assert attempts[0]["timeout"] == 20.0
    assert "Title: Doc 1" in res
    assert "Snippet: " in res

    # 2. Permanent errors (usage limit / invalid key) are NOT retried
    for exc in (UsageLimitExceededError("quota"), InvalidAPIKeyError("bad key")):
        perm_attempts = []

        class PermFailClient:
            def search(self, **kwargs):
                perm_attempts.append(1)
                raise exc

        monkeypatch.setattr(Tools, "get_tavily_client", lambda cfg: PermFailClient())
        out = Tools.web_search.invoke({"query": "test query"})
        assert out.startswith("Search failed:")
        assert len(perm_attempts) == 1
