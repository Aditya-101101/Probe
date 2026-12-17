import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()

_DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b"
_DEFAULT_GROQ_MAX_TOKENS = 2048
_DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1"
_DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free"
_DEFAULT_OPENROUTER_MAX_TOKENS = 2048
_DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
_DEFAULT_GEMINI_MODEL = "gemini-3.5-flash"
_DEFAULT_GEMINI_MAX_TOKENS = 1024

_PROVIDER_DEFAULTS = {
    "groq": (_DEFAULT_GROQ_MODEL, _DEFAULT_GROQ_MAX_TOKENS, _DEFAULT_GROQ_BASE_URL),
    "openrouter": (
        _DEFAULT_OPENROUTER_MODEL,
        _DEFAULT_OPENROUTER_MAX_TOKENS,
        _DEFAULT_OPENROUTER_BASE_URL,
    ),
    "gemini": (_DEFAULT_GEMINI_MODEL, _DEFAULT_GEMINI_MAX_TOKENS, ""),
}


class ConfigurationError(ValueError):
    """Raised when required backend configuration is missing or invalid."""


def _get_str(name: str, default: str = "") -> str:
    raw = os.getenv(name)
    if raw is None:
        return default
    cleaned = raw.strip()
    return cleaned if cleaned else default


def _get_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return int(raw.strip())
    except ValueError as exc:
        raise ConfigurationError(f"Invalid integer for {name}") from exc


def _get_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return float(raw.strip())
    except ValueError as exc:
        raise ConfigurationError(f"Invalid number for {name}") from exc


@dataclass(frozen=True)
class Settings:
    llm_provider: str
    llm_model: str
    llm_base_url: str
    llm_temperature: float
    llm_max_tokens: int
    llm_timeout: float
    llm_max_retries: int
    groq_api_key: str
    google_api_key: str
    openrouter_api_key: str
    tavily_api_key: str
    search_max_results: int
    search_snippet_chars: int
    search_timeout: float
    tool_max_retries: int
    scrape_timeout: float
    scrape_max_chars: int
    scrape_max_bytes: int
    agent_recursion_limit: int
    max_topic_length: int
    frontend_url: str
    log_level: str


def load_settings() -> Settings:
    provider = _get_str("LLM_PROVIDER", "groq").lower()
    default_model, default_max_tokens, default_base_url = _PROVIDER_DEFAULTS.get(
        provider, _PROVIDER_DEFAULTS["groq"]
    )

    return Settings(
        llm_provider=provider,
        llm_model=_get_str("LLM_MODEL", default_model),
        llm_base_url=_get_str("LLM_BASE_URL", default_base_url),
        llm_temperature=_get_float("LLM_TEMPERATURE", 0.0),
        llm_max_tokens=_get_int("LLM_MAX_TOKENS", default_max_tokens),
        llm_timeout=_get_float("LLM_TIMEOUT", 45.0),
        llm_max_retries=_get_int("LLM_MAX_RETRIES", 1),
        groq_api_key=_get_str("GROQ_API_KEY", ""),
        google_api_key=_get_str("GOOGLE_API_KEY", ""),
        openrouter_api_key=_get_str("OPENROUTER_API_KEY", ""),
        tavily_api_key=_get_str("TAVILY_API_KEY", ""),
        search_max_results=_get_int("SEARCH_MAX_RESULTS", 5),
        search_snippet_chars=_get_int("SEARCH_SNIPPET_CHARS", 400),
        search_timeout=_get_float("SEARCH_TIMEOUT", 20.0),
        tool_max_retries=_get_int("TOOL_MAX_RETRIES", 2),
        scrape_timeout=_get_float("SCRAPE_TIMEOUT", 8.0),
        scrape_max_chars=_get_int("SCRAPE_MAX_CHARS", 3000),
        scrape_max_bytes=_get_int("SCRAPE_MAX_BYTES", 2_000_000),
        agent_recursion_limit=_get_int("AGENT_RECURSION_LIMIT", 10),
        max_topic_length=_get_int("MAX_TOPIC_LENGTH", 2000),
        frontend_url=_get_str("FRONTEND_URL", "").rstrip("/"),
        log_level=_get_str("LOG_LEVEL", "INFO").upper(),
    )


def validate_llm_model(cfg: Settings) -> None:
    model_lower = cfg.llm_model.lower()
    if cfg.llm_provider == "groq":
        if "api.groq.com" in cfg.llm_base_url.lower() and (
            model_lower.endswith(":free")
            or model_lower.startswith(
                ("gemini-", "models/gemini-", "nvidia/", "anthropic/", "openrouter/")
            )
        ):
            raise ConfigurationError(
                f"Incompatible LLM_MODEL {cfg.llm_model!r} for LLM_PROVIDER='groq'"
            )
        return
    if cfg.llm_provider == "openrouter":
        if "api.groq.com" in cfg.llm_base_url.lower():
            raise ConfigurationError(
                f"Incompatible LLM_BASE_URL {cfg.llm_base_url!r} for LLM_PROVIDER='openrouter'"
            )
        if "/" not in cfg.llm_model or model_lower.startswith("models/"):
            raise ConfigurationError(
                f"Incompatible LLM_MODEL {cfg.llm_model!r} for LLM_PROVIDER='openrouter'"
            )
        return
    if cfg.llm_provider == "gemini":
        if not model_lower.startswith(("gemini-", "models/gemini-")):
            raise ConfigurationError(
                f"Incompatible LLM_MODEL {cfg.llm_model!r} for LLM_PROVIDER='gemini'"
            )
        return
    raise ConfigurationError(f"Unsupported LLM_PROVIDER: {cfg.llm_provider}")


def require_llm_api_key(cfg: Settings) -> str:
    key_map = {
        "groq": ("GROQ_API_KEY", cfg.groq_api_key),
        "openrouter": ("OPENROUTER_API_KEY", cfg.openrouter_api_key),
        "gemini": ("GOOGLE_API_KEY", cfg.google_api_key),
    }
    if cfg.llm_provider not in key_map:
        raise ConfigurationError(f"Unsupported LLM_PROVIDER: {cfg.llm_provider}")

    key_name, api_key = key_map[cfg.llm_provider]
    if not api_key:
        raise ConfigurationError(f"Missing required environment variable: {key_name}")
    validate_llm_model(cfg)
    return api_key


def require_tavily_api_key(cfg: Settings) -> str:
    if not cfg.tavily_api_key:
        raise ConfigurationError(
            "Missing required environment variable: TAVILY_API_KEY"
        )
    return cfg.tavily_api_key


settings = load_settings()
