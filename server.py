import json

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, field_validator
import os
from pipeline import run_research_pipeline

app = FastAPI(title="Research Studio API")


origins = ["http://localhost:5173", os.getenv("FRONTEND_URL", "")]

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
    def topic_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Research topic must not be empty.")
        return cleaned


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/research")
def research(request: ResearchRequest):
    def event_stream():
        try:
            for event in run_research_pipeline(request.topic):
                yield f"data: {json.dumps(event)}\n\n"
        except Exception:
            error_event = {
                "type": "error",
                "message": "Research execution failed.",
            }
            yield f"data: {json.dumps(error_event)}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
