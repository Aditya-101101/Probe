import ipaddress
import os
import socket
from urllib.parse import urljoin, urlparse

import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from langchain.tools import tool
from tavily import TavilyClient

load_dotenv()

tavily_client = TavilyClient(api_key=os.getenv("TAVILY_API_KEY"))

_REDIRECT_STATUSES = {301, 302, 303, 307, 308}
_MAX_REDIRECTS = 5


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
        raise ValueError(f"Could not resolve hostname: {parsed.hostname}") from exc

    if not addr_info:
        raise ValueError("Could not resolve destination address.")

    for _, _, _, _, sockaddr in addr_info:
        if not _is_public_ip(sockaddr[0]):
            raise ValueError("Access to private or internal network addresses is blocked.")

    return parsed.geturl()


@tool
def web_search(query: str) -> str:
    """Search the web for recent and reliable information on a topic. Returns titles, URLs, and snippets."""
    results = tavily_client.search(query=query, max_results=5)
    items = results.get("results", [])
    if not items:
        return "No search results found."

    out = []
    for r in items:
        out.append(
            f"Title: {r.get('title', 'Untitled')}\n"
            f"URL: {r.get('url', '')}\n"
            f"Snippet: {r.get('content', '')[:400]}\n"
        )

    return "\n-----\n".join(out)


@tool
def scrape_url(url: str) -> str:
    """Scrape and return clean text content from a public HTTP/HTTPS URL for deeper reading."""
    try:
        current_url = _validate_public_url(url)
        headers = {"User-Agent": "Mozilla/5.0"}

        for _ in range(_MAX_REDIRECTS + 1):
            resp = requests.get(
                current_url,
                timeout=8,
                headers=headers,
                allow_redirects=False,
            )
            if resp.status_code in _REDIRECT_STATUSES:
                location = resp.headers.get("Location")
                if not location:
                    raise ValueError("Redirect response missing Location header.")
                current_url = _validate_public_url(urljoin(current_url, location))
                continue
            break
        else:
            raise ValueError("Too many redirects.")

        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        for tag in soup(["script", "style", "nav", "footer"]):
            tag.decompose()
        text = soup.get_text(separator=" ", strip=True)[:3000]
        return f"[Untrusted webpage text from {current_url}]\n{text}"
    except Exception as e:
        return f"Could not scrape URL: {e}"
