import ipaddress
import logging
import random
import socket
import time
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup
from langchain.tools import tool
from tavily import TavilyClient
from tavily.errors import (
    BadRequestError,
    ForbiddenError,
    InvalidAPIKeyError,
    MissingAPIKeyError,
    TavilyKeylessLimitError,
    TimeoutError as TavilyTimeoutError,
    UsageLimitExceededError,
)

from config import ConfigurationError, Settings, load_settings, require_tavily_api_key

logger = logging.getLogger(__name__)

_REDIRECT_STATUSES = {301, 302, 303, 307, 308}
_RETRYABLE_SCRAPE_STATUSES = {429, 502, 503, 504}
_MAX_REDIRECTS = 5
_MAX_RETRY_AFTER_SECONDS = 10.0

_NON_RETRYABLE_TAVILY_ERRORS = (
    InvalidAPIKeyError,
    MissingAPIKeyError,
    ForbiddenError,
    BadRequestError,
    UsageLimitExceededError,
    TavilyKeylessLimitError,
)


class _RetryableScrapeError(Exception):
    def __init__(self, status_code: int, retry_after: float | None = None):
        super().__init__(f"HTTP {status_code}")
        self.status_code = status_code
        self.retry_after = retry_after


def _safe_host(url: str) -> str:
    try:
        return urlparse(url.strip()).hostname or "unknown"
    except Exception:
        return "unknown"


def _backoff_delay(attempt: int, retry_after: float | None = None) -> float:
    if retry_after is not None:
        return min(max(0.0, retry_after), _MAX_RETRY_AFTER_SECONDS)
    return 0.5 * (2**attempt) + random.uniform(0.0, 0.25)


def _parse_retry_after(value: str | None) -> float | None:
    if not value:
        return None
    try:
        parsed = float(value.strip())
    except ValueError:
        return None
    if parsed < 0:
        return None
    return min(parsed, _MAX_RETRY_AFTER_SECONDS)


def _is_public_ip(ip_str: str) -> bool:
    ip = ipaddress.ip_address(ip_str)
    if getattr(ip, "ipv4_mapped", None) is not None:
        ip = ip.ipv4_mapped
    return ip.is_global


def _validate_public_url(url: str) -> str:
    parsed = urlparse(url.strip())
    scheme = parsed.scheme.lower()
    if scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Only public HTTP/HTTPS URLs are allowed.")
    if parsed.username or parsed.password:
        raise ValueError("URLs with embedded credentials are not allowed.")

    port = parsed.port or (443 if scheme == "https" else 80)
    try:
        addr_info = socket.getaddrinfo(parsed.hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValueError("Could not resolve destination hostname.") from exc

    if not addr_info:
        raise ValueError("Could not resolve destination address.")

    for _, _, _, _, sockaddr in addr_info:
        if not _is_public_ip(sockaddr[0]):
            raise ValueError(
                "Access to private or internal network addresses is blocked."
            )

    return parsed.geturl()


def get_tavily_client(cfg: Settings | None = None) -> TavilyClient:
    active = cfg or load_settings()
    api_key = require_tavily_api_key(active)
    return TavilyClient(api_key=api_key)


def _tavily_failure_message(exc: Exception) -> str:
    if isinstance(exc, ConfigurationError):
        return "Search failed: search service is not configured."
    if isinstance(exc, (InvalidAPIKeyError, MissingAPIKeyError, ForbiddenError)):
        return "Search failed: authentication error."
    if isinstance(exc, (UsageLimitExceededError, TavilyKeylessLimitError)):
        return "Search failed: usage limit reached."
    if isinstance(exc, BadRequestError):
        return "Search failed: invalid search request."
    if isinstance(exc, (TavilyTimeoutError, requests.exceptions.Timeout)):
        return "Search failed: request timed out."
    if isinstance(exc, requests.exceptions.ConnectionError):
        return "Search failed: connection error."
    if isinstance(exc, requests.exceptions.HTTPError):
        status = exc.response.status_code if exc.response is not None else None
        if status == 429:
            return "Search failed: usage limit reached."
        return "Search failed: search provider error."
    return "Search failed: unexpected error."


def _is_retryable_tavily_error(exc: Exception) -> bool:
    if isinstance(exc, _NON_RETRYABLE_TAVILY_ERRORS):
        return False
    if isinstance(
        exc,
        (
            TavilyTimeoutError,
            requests.exceptions.Timeout,
            requests.exceptions.ConnectionError,
        ),
    ):
        return True
    if isinstance(exc, requests.exceptions.HTTPError) and exc.response is not None:
        return 500 <= exc.response.status_code < 600
    return False


@tool
def web_search(query: str) -> str:
    """Search the web for recent and reliable information on a topic. Returns titles, URLs, and snippets."""
    cfg = load_settings()
    try:
        client = get_tavily_client(cfg)
    except ConfigurationError as exc:
        logger.error("web_search_config_error error=%s", exc)
        return _tavily_failure_message(exc)

    last_exc: Exception | None = None
    for attempt in range(cfg.tool_max_retries + 1):
        try:
            results = client.search(
                query=query,
                max_results=cfg.search_max_results,
                timeout=cfg.search_timeout,
            )
            break
        except Exception as exc:
            last_exc = exc
            if attempt < cfg.tool_max_retries and _is_retryable_tavily_error(exc):
                delay = _backoff_delay(attempt)
                logger.warning(
                    "web_search_retry attempt=%d delay=%.2fs error_type=%s",
                    attempt + 1,
                    delay,
                    type(exc).__name__,
                )
                time.sleep(delay)
                continue

            status = (
                exc.response.status_code
                if isinstance(exc, requests.exceptions.HTTPError)
                and exc.response is not None
                else "-"
            )
            logger.warning(
                "web_search_failed error_type=%s status=%s",
                type(exc).__name__,
                status,
            )
            return _tavily_failure_message(exc)
    else:
        return _tavily_failure_message(last_exc or RuntimeError("Search failed"))

    items = results.get("results") or []
    if not items:
        return "No search results found."

    out = []
    for r in items:
        title = r.get("title") or "Untitled"
        url = r.get("url") or ""
        snippet = (r.get("content") or "")[: cfg.search_snippet_chars]
        out.append(f"Title: {title}\nURL: {url}\nSnippet: {snippet}\n")

    return "\n-----\n".join(out)


def _is_text_or_html(content_type: str) -> bool:
    mime = (content_type or "").split(";", 1)[0].strip().lower()
    return mime == "application/xhtml+xml" or mime.startswith("text/")


def _read_limited_text(resp: requests.Response, max_bytes: int) -> str:
    chunks: list[bytes] = []
    total = 0
    for chunk in resp.iter_content(chunk_size=8192):
        if not chunk:
            continue
        remaining = max_bytes - total
        if remaining <= 0:
            break
        if len(chunk) > remaining:
            chunks.append(chunk[:remaining])
            total += remaining
            break
        chunks.append(chunk)
        total += len(chunk)

    raw = b"".join(chunks)
    encoding = resp.encoding or resp.apparent_encoding or "utf-8"
    return raw.decode(encoding, errors="replace")


def _fetch_validated_page(start_url: str, cfg: Settings) -> tuple[str, str]:
    current_url = _validate_public_url(start_url)
    headers = {"User-Agent": "Mozilla/5.0"}

    for _ in range(_MAX_REDIRECTS + 1):
        with requests.get(
            current_url,
            timeout=cfg.scrape_timeout,
            headers=headers,
            allow_redirects=False,
            stream=True,
        ) as resp:
            if resp.status_code in _REDIRECT_STATUSES:
                location = resp.headers.get("Location")
                if not location:
                    raise ValueError("Redirect response missing Location header.")
                current_url = _validate_public_url(urljoin(current_url, location))
                continue

            if resp.status_code in _RETRYABLE_SCRAPE_STATUSES:
                retry_after = _parse_retry_after(resp.headers.get("Retry-After"))
                raise _RetryableScrapeError(resp.status_code, retry_after)

            resp.raise_for_status()

            content_type = resp.headers.get("Content-Type", "")
            if not _is_text_or_html(content_type):
                raise ValueError("Only text or HTML pages can be scraped.")

            html_text = _read_limited_text(resp, cfg.scrape_max_bytes)
            return current_url, html_text

    raise ValueError("Too many redirects.")


def _scrape_failure_message(exc: Exception) -> str:
    if isinstance(exc, ValueError):
        return f"Could not scrape URL: {exc}"
    if isinstance(exc, requests.exceptions.Timeout):
        return "Could not scrape URL: request timed out."
    if isinstance(exc, requests.exceptions.ConnectionError):
        return "Could not scrape URL: connection error."
    if isinstance(exc, (_RetryableScrapeError, requests.exceptions.HTTPError)):
        return "Could not scrape URL: remote server returned an error."
    return "Could not scrape URL: unable to retrieve page."


@tool
def scrape_url(url: str) -> str:
    """Scrape and return clean text content from a public HTTP/HTTPS URL for deeper reading."""
    cfg = load_settings()
    host = _safe_host(url)

    for attempt in range(cfg.tool_max_retries + 1):
        try:
            final_url, html_text = _fetch_validated_page(url, cfg)
            soup = BeautifulSoup(html_text, "html.parser")
            for tag in soup(["script", "style", "nav", "footer"]):
                tag.decompose()
            text = soup.get_text(separator=" ", strip=True)[: cfg.scrape_max_chars]
            return f"[Untrusted webpage text from {final_url}]\n{text}"
        except ValueError as exc:
            logger.warning("scrape_rejected host=%s error=%s", host, exc)
            return _scrape_failure_message(exc)
        except (
            _RetryableScrapeError,
            requests.exceptions.Timeout,
            requests.exceptions.ConnectionError,
        ) as exc:
            if attempt < cfg.tool_max_retries:
                retry_after = (
                    exc.retry_after if isinstance(exc, _RetryableScrapeError) else None
                )
                delay = _backoff_delay(attempt, retry_after)
                logger.warning(
                    "scrape_retry host=%s attempt=%d delay=%.2fs error_type=%s",
                    host,
                    attempt + 1,
                    delay,
                    type(exc).__name__,
                )
                time.sleep(delay)
                continue
            logger.warning(
                "scrape_failed host=%s error_type=%s",
                host,
                type(exc).__name__,
            )
            return _scrape_failure_message(exc)
        except requests.exceptions.HTTPError as exc:
            status = exc.response.status_code if exc.response is not None else "-"
            logger.warning("scrape_failed host=%s status=%s", host, status)
            return _scrape_failure_message(exc)
        except Exception as exc:
            logger.warning(
                "scrape_failed host=%s error_type=%s",
                host,
                type(exc).__name__,
            )
            return _scrape_failure_message(exc)
