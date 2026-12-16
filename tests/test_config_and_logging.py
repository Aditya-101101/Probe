import logging

import pytest

from Agents import build_llm
from config import (
    ConfigurationError,
    load_settings,
    require_llm_api_key,
    require_tavily_api_key,
)
from logging_config import configure_logging, request_id_var


def test_default_settings_match_expected_groq_defaults(monkeypatch):
    for name in (
        "LLM_PROVIDER",
        "LLM_MODEL",
        "LLM_BASE_URL",
        "LLM_TEMPERATURE",
        "LLM_MAX_TOKENS",
        "LLM_TIMEOUT",
        "LLM_MAX_RETRIES",
        "FRONTEND_URL",
        "LOG_LEVEL",
    ):
        monkeypatch.delenv(name, raising=False)

    cfg = load_settings()
    assert cfg.llm_provider == "groq"
    assert cfg.llm_model == "openai/gpt-oss-120b"
    assert cfg.llm_base_url == "https://api.groq.com/openai/v1"
    assert cfg.llm_temperature == 0.0
    assert cfg.llm_max_tokens == 2048
    assert cfg.llm_timeout == 45.0
    assert cfg.llm_max_retries == 1
    assert cfg.search_max_results == 5
    assert cfg.search_snippet_chars == 400
    assert cfg.search_timeout == 20.0
    assert cfg.tool_max_retries == 2
    assert cfg.scrape_timeout == 8.0
    assert cfg.scrape_max_chars == 3000
    assert cfg.scrape_max_bytes == 2_000_000
    assert cfg.agent_recursion_limit == 10
    assert cfg.max_topic_length == 2000
    assert cfg.log_level == "INFO"


def test_gemini_provider_defaults_and_frontend_url_strip(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.delenv("LLM_MODEL", raising=False)
    monkeypatch.delenv("LLM_MAX_TOKENS", raising=False)
    monkeypatch.setenv("FRONTEND_URL", "https://probe.example.com/")
    monkeypatch.setenv("GOOGLE_API_KEY", "test-google-key")

    cfg = load_settings()
    assert cfg.llm_provider == "gemini"
    assert cfg.llm_model == "gemini-3.5-flash"
    assert cfg.llm_max_tokens == 1024
    assert cfg.frontend_url == "https://probe.example.com"

    llm = build_llm(cfg)
    assert llm.model == "gemini-3.5-flash"
    assert llm.max_output_tokens == 1024


def test_missing_api_keys_raise_clear_variable_names(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("TAVILY_API_KEY", raising=False)

    cfg = load_settings()
    with pytest.raises(ConfigurationError, match="GROQ_API_KEY"):
        require_llm_api_key(cfg)
    with pytest.raises(ConfigurationError, match="TAVILY_API_KEY"):
        require_tavily_api_key(cfg)

    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    cfg_gemini = load_settings()
    with pytest.raises(ConfigurationError, match="GOOGLE_API_KEY"):
        require_llm_api_key(cfg_gemini)


def test_logging_levels_suppress_noisy_debug_loggers_and_preserve_request_id():
    configure_logging("DEBUG")
    assert logging.getLogger("openai").level == logging.WARNING
    assert logging.getLogger("openai._base_client").level == logging.INFO
    assert logging.getLogger("httpx").level == logging.WARNING
    assert logging.getLogger("httpx2").level == logging.WARNING
    assert logging.getLogger("httpcore").level == logging.WARNING
    assert logging.getLogger("httpcore2").level == logging.WARNING
    assert logging.getLogger("urllib3").level == logging.WARNING
    assert logging.getLogger("langchain").level == logging.WARNING
    assert logging.getLogger("langchain_core").level == logging.WARNING

    token = request_id_var.set("req-abc123")
    try:
        record = logging.getLogger("test.logger").makeRecord(
            "test.logger", logging.INFO, __file__, 1, "hello", (), None
        )
        assert record.request_id == "req-abc123"
    finally:
        request_id_var.reset(token)
