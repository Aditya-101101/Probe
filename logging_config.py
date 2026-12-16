import contextvars
import logging
import sys

request_id_var: contextvars.ContextVar[str] = contextvars.ContextVar(
    "request_id", default="-"
)

_HANDLER_TAG = "_probe_stdout_handler"
_factory_installed = False

_WARNING_LOGGERS = (
    "openai",
    "httpx",
    "httpx2",
    "httpcore",
    "httpcore2",
    "urllib3",
    "langchain",
    "langchain_core",
    "langchain_openai",
    "langchain_google_genai",
    "langgraph",
    "langsmith",
    "tavily",
    "google_genai",
    "google.auth",
)


def _install_record_factory() -> None:
    global _factory_installed
    if _factory_installed:
        return
    prev_factory = logging.getLogRecordFactory()

    def record_factory(*args, **kwargs):
        record = prev_factory(*args, **kwargs)
        record.request_id = request_id_var.get()
        return record

    logging.setLogRecordFactory(record_factory)
    _factory_installed = True


class RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_var.get()
        return True


def configure_logging(level_name: str = "INFO") -> None:
    _install_record_factory()
    level = getattr(logging, (level_name or "INFO").upper(), logging.INFO)
    root = logging.getLogger()
    root.setLevel(level)

    for handler in list(root.handlers):
        if getattr(handler, _HANDLER_TAG, False):
            root.removeHandler(handler)

    handler = logging.StreamHandler(sys.stdout)
    setattr(handler, _HANDLER_TAG, True)
    handler.setLevel(level)
    handler.addFilter(RequestIdFilter())
    handler.setFormatter(
        logging.Formatter(
            "%(asctime)s %(levelname)s %(name)s request_id=%(request_id)s %(message)s"
        )
    )
    root.addHandler(handler)

    for logger_name in _WARNING_LOGGERS:
        logging.getLogger(logger_name).setLevel(logging.WARNING)

    # Keep openai._base_client at INFO so SDK "Retrying request ..." lines appear
    # without enabling DEBUG HTTP request/response body logs.
    logging.getLogger("openai._base_client").setLevel(logging.INFO)
