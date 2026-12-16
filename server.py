import contextvars
import json
import logging
import uuid

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, field_validator

from config import settings
from logging_config import configure_logging, request_id_var
from pipeline import run_research_pipeline

configure_logging(settings.log_level)
logger = logging.getLogger(__name__)

app = FastAPI(title="Research Studio API")

origins = ["http://localhost:5173", settings.frontend_url]

app.add_middleware(
    CORSMiddleware,
    allow_origins=[url for url in origins if url],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ResearchRequest(BaseModel):
    topic: str

    @field_validator("topic")
    @classmethod
    def topic_must_be_valid(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Research topic must not be empty.")
        if len(cleaned) > settings.max_topic_length:
            raise ValueError(
                f"Research topic must not exceed {settings.max_topic_length} characters."
            )
        return cleaned


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/research")
def research(request: ResearchRequest):
    request_id = uuid.uuid4().hex[:12]

    def event_stream():
        ctx = contextvars.copy_context()
        ctx.run(request_id_var.set, request_id)
        events = run_research_pipeline(request.topic)
        done = object()
        try:
            while (event := ctx.run(next, events, done)) is not done:
                yield f"data: {json.dumps(event)}\n\n"
        except Exception:
            ctx.run(logger.exception, "stream_unexpected_error")
            error_event = {
                "type": "error",
                "message": "Research execution failed.",
            }
            yield f"data: {json.dumps(error_event)}\n\n"
        finally:
            close = getattr(events, "close", None)
            if callable(close):
                ctx.run(close)

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "X-Request-ID": request_id,
        },
    )
