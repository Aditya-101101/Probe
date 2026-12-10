import time
from collections.abc import Iterator

from Agents import build_reader_agent, build_search_agent, critic_chain, writer_chain


def _extract_text(content) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, dict) and "text" in item:
                parts.append(str(item["text"]))
            else:
                parts.append(str(item))
        return "\n".join(parts)
    return str(content or "")


def run_research_pipeline(topic: str) -> Iterator[dict]:
    clean_topic = topic.strip()
    if not clean_topic:
        yield {"type": "error", "message": "Research topic must not be empty."}
        return

    pipeline_start = time.perf_counter()
    current_stage = "search"

    try:
        # Stage 1: Search Agent
        yield {"type": "stage_start", "stage": "search"}
        stage_start = time.perf_counter()
        search_agent = build_search_agent()
        search_result = search_agent.invoke(
            {
                "messages": [
                    (
                        "user",
                        f"Find recent, reliable and detailed information about: {clean_topic}",
                    )
                ]
            }
        )
        search_results = _extract_text(search_result["messages"][-1].content)
        yield {
            "type": "stage_complete",
            "stage": "search",
            "content": search_results,
            "duration": round(time.perf_counter() - stage_start, 2),
        }

        # Stage 2: Reader Agent
        current_stage = "reader"
        yield {"type": "stage_start", "stage": "reader"}
        stage_start = time.perf_counter()
        reader_agent = build_reader_agent()
        reader_result = reader_agent.invoke(
            {
                "messages": [
                    (
                        "user",
                        f"Based on the following search results about '{clean_topic}', "
                        f"pick the most relevant URL and scrape it for deeper content.\n\n"
                        f"Search Results:\n{search_results}",
                    )
                ]
            }
        )
        scraped_content = _extract_text(reader_result["messages"][-1].content)
        yield {
            "type": "stage_complete",
            "stage": "reader",
            "content": scraped_content,
            "duration": round(time.perf_counter() - stage_start, 2),
        }

        # Stage 3: Writer Chain (streamed)
        current_stage = "writer"
        yield {"type": "stage_start", "stage": "writer"}
        stage_start = time.perf_counter()
        research_combined = (
            f"SEARCH RESULTS:\n{search_results}\n\n"
            f"DETAILED SCRAPED CONTENT:\n{scraped_content}"
        )
        report_chunks = []
        for chunk in writer_chain.stream(
            {"topic": clean_topic, "research": research_combined}
        ):
            if chunk:
                report_chunks.append(chunk)
                yield {"type": "report_chunk", "content": chunk}

        report = "".join(report_chunks)
        yield {
            "type": "stage_complete",
            "stage": "writer",
            "content": report,
            "duration": round(time.perf_counter() - stage_start, 2),
        }

        # Stage 4: Critic Chain
        current_stage = "critic"
        yield {"type": "stage_start", "stage": "critic"}
        stage_start = time.perf_counter()
        feedback = critic_chain.invoke({"report": report})
        yield {
            "type": "stage_complete",
            "stage": "critic",
            "content": feedback,
            "duration": round(time.perf_counter() - stage_start, 2),
        }

        yield {
            "type": "complete",
            "duration": round(time.perf_counter() - pipeline_start, 2),
        }
    except Exception as exc:
        print(f"Pipeline failed during {current_stage} stage: {type(exc).__name__}")
        yield {
            "type": "error",
            "message": f"Research execution failed during the {current_stage} stage.",
        }


if __name__ == "__main__":
    user_topic = input("\nEnter a research topic: ")
    for event in run_research_pipeline(user_topic):
        event_type = event["type"]
        if event_type == "stage_start":
            print(f"\n{'=' * 50}\nStage started: {event['stage']}\n{'=' * 50}")
        elif event_type == "report_chunk":
            print(event["content"], end="", flush=True)
        elif event_type == "stage_complete":
            if event["stage"] != "writer":
                print(event["content"])
            print(f"\n[{event['stage']} completed in {event['duration']}s]")
        elif event_type == "complete":
            print(f"\nResearch complete in {event['duration']}s")
        elif event_type == "error":
            print(f"\nError: {event['message']}")
