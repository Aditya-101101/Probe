# Probe

Probe (Research Studio) is a four-stage multi-agent web research application backed by FastAPI, LangChain, and a React 19 + Vite workspace. Given a topic, a sequential pipeline searches the web, scrapes a primary source page, streams a Markdown report over Server-Sent Events (SSE), and produces a structured critic review.

## Features

- **Four-stage sequential pipeline:** Search Agent → Reader Agent → Writer (token-streamed) → Critic.
- **Live SSE streaming:** Stage progress, report chunks, completion duration, and safe error events stream to the browser in real time.
- **Source inspection:** Extracts discovered URLs, search snippets, and scraped-page summaries (without marking failed scrapes as scraped).
- **Structured critic review:** Parses numeric scores (`X/10`), strengths, areas to improve, and final verdict, with raw response toggle.
- **Browser-local workspace:** Saves completed sessions (`research_studio_history_v1`) and theme preference (`research_studio_theme_v1`) in `localStorage` with search, delete, clear, copy, Markdown download, and Web Share support.
- **Configurable LLM provider:** Supports Groq (`openai/gpt-oss-120b` default), OpenRouter (`nvidia/nemotron-3-ultra-550b-a55b:free` default), and Google Gemini (`gemini-3.5-flash` default) via environment variables.

## Architecture

```mermaid
flowchart LR
    Client["React Workspace (Vite)"] -->|"POST /api/research"| API["FastAPI (server.py)"]
    API -->|"X-Request-ID + copy_context"| Pipe["run_research_pipeline (pipeline.py)"]
    Pipe -->|"1. Search"| Search["Search Agent (web_search -> Tavily)"]
    Search -->|"2. Reader"| Reader["Reader Agent (scrape_url -> HTTP/BS4)"]
    Reader -->|"3. Writer (streamed)"| Writer["Writer Chain (LCEL)"]
    Writer -->|"4. Critic"| Critic["Critic Chain (LCEL)"]
    Pipe -->|"SSE events"| Client
```

### Agent and Chain Responsibilities

1. **Search Agent (`build_search_agent`)** — ReAct agent using `web_search` (Tavily) to run 1–2 focused queries and return titles, complete URLs, and key findings.
2. **Reader Agent (`build_reader_agent`)** — ReAct agent using `scrape_url` to pick a relevant public URL, fetch and parse its text while treating page content as untrusted data, and summarize key facts. If all scrapes fail or none are made, the pipeline logs a warning and continues with a fixed no-URL fallback note.
3. **Writer Chain (`build_writer_chain`)** — LCEL chain (`writer_prompt | llm | StrOutputParser`) that streams a structured Markdown report (`Introduction`, `Key Findings`, `Conclusion`, `Sources`).
4. **Critic Chain (`build_critic_chain`)** — LCEL chain (`critic_prompt | llm | StrOutputParser`) that scores the generated report out of 10 and lists strengths, areas to improve, and a one-line verdict.

## Technology Stack

- **Backend:** Python 3.12, FastAPI, Uvicorn, LangChain (`langchain`, `langchain-core`, `langchain-openai`, `langchain-google-genai`), LangGraph, OpenAI SDK, Tavily (`tavily-python`), BeautifulSoup4, Requests, Pydantic, python-dotenv.
- **Frontend:** React 19, Vite 6, `react-markdown`, `remark-gfm`, plain CSS (`LandingPage.css`, `App.css`).
- **Testing:** `pytest` + `httpx` (mocked backend tests), built-in `node:test` (frontend unit tests).

## Repository Structure

```text
.
├── server.py                  # FastAPI app (/api/health, /api/research SSE, X-Request-ID)
├── pipeline.py                # Four-stage generator, ToolMessage checks, usage callback, error mapping
├── Agents.py                  # LLM factory (Groq / OpenRouter / Gemini), ReAct agents, Writer & Critic LCEL chains
├── Tools.py                   # web_search (Tavily) and scrape_url (SSRF checks, streaming cap, retries)
├── config.py                  # dotenv loading and typed Settings with defaults
├── logging_config.py          # Stdout logging formatter, request_id contextvar, noisy-logger caps
├── requirements.txt           # Pinned production Python dependencies
├── requirements-dev.txt       # Development test dependencies (pytest, httpx)
├── .env.example               # Backend environment variable template
├── tests/                     # Mocked backend test suite
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js         # Proxies /api to http://127.0.0.1:8000 in dev
    ├── .env.example           # Frontend environment variable template (VITE_API_URL)
    ├── test/                  # node:test unit tests (session, sources, api)
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── api.js
        ├── constants.js
        ├── App.css
        ├── LandingPage.css
        ├── research/session.js
        ├── hooks/
        ├── pages/
        ├── landing/
        ├── components/
        │   ├── common/Markdown.jsx
        │   ├── layout/
        │   ├── research/
        │   ├── AppSheets.jsx
        │   ├── BottomSheet.jsx
        │   └── Icons.jsx
        └── utils/
```

## Local Setup

### Backend

```bash
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Fill in GROQ_API_KEY (or OPENROUTER_API_KEY / GOOGLE_API_KEY when using those providers) and TAVILY_API_KEY
uvicorn server:app --reload --port 8000
```

CLI mode (runs `run_research_pipeline` directly from stdin):

```bash
python pipeline.py
```

### Frontend

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
```

In development, Vite proxies `/api` requests to `http://127.0.0.1:8000` (leave `VITE_API_URL` blank when using the proxy).

## Environment Variables

### Backend (`.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | `""` | Required when `LLM_PROVIDER=groq`. |
| `OPENROUTER_API_KEY` | `""` | Required when `LLM_PROVIDER=openrouter`. |
| `GOOGLE_API_KEY` | `""` | Required when `LLM_PROVIDER=gemini`. |
| `TAVILY_API_KEY` | `""` | Required for `web_search`. |
| `LLM_PROVIDER` | `groq` | `groq`, `openrouter`, or `gemini`. |
| `LLM_MODEL` | `openai/gpt-oss-120b` (`groq`) / `nvidia/nemotron-3-ultra-550b-a55b:free` (`openrouter`) / `gemini-3.5-flash` (`gemini`) | Model identifier for the selected provider. |
| `LLM_BASE_URL` | `https://api.groq.com/openai/v1` (`groq`) / `https://openrouter.ai/api/v1` (`openrouter`) | OpenAI-compatible base URL (used for `groq` and `openrouter`). |
| `LLM_TEMPERATURE` | `0` | Sampling temperature. |
| `LLM_MAX_TOKENS` | `2048` (`groq`, `openrouter`) / `1024` (`gemini`) | Maximum output tokens per LLM call. |
| `LLM_TIMEOUT` | `45` | LLM request timeout in seconds. |
| `LLM_MAX_RETRIES` | `1` | SDK retry count for LLM requests. |
| `SEARCH_MAX_RESULTS` | `5` | Maximum Tavily results per search call. |
| `SEARCH_SNIPPET_CHARS` | `400` | Maximum snippet characters retained per result. |
| `SEARCH_TIMEOUT` | `20` | Tavily request timeout in seconds. |
| `TOOL_MAX_RETRIES` | `2` | Maximum retries for transient `web_search` and `scrape_url` errors. |
| `SCRAPE_TIMEOUT` | `8` | HTTP timeout per scrape hop in seconds. |
| `SCRAPE_MAX_CHARS` | `3000` | Maximum extracted text characters returned by `scrape_url`. |
| `SCRAPE_MAX_BYTES` | `2000000` | Maximum response body bytes read per scrape request. |
| `AGENT_RECURSION_LIMIT` | `10` | LangGraph recursion limit for Search and Reader agents. |
| `MAX_TOPIC_LENGTH` | `2000` | Maximum stripped topic length accepted by `POST /api/research`. |
| `FRONTEND_URL` | `""` | Allowed CORS origin (trailing slash is stripped automatically). |
| `LOG_LEVEL` | `INFO` | Root stdout log level. |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `""` | Backend origin (no trailing slash). Leave empty when using Vite dev proxy or same-origin hosting. |

## API and SSE Event Contract

- **`GET /api/health`** → `200 OK` `{"status": "ok"}`
- **`POST /api/research`**
  - Request JSON: `{"topic": "<non-empty string <= MAX_TOPIC_LENGTH>"}` (returns `422` if blank or over length).
  - Response: `text/event-stream` with `X-Request-ID` header. Each frame is `data: <json>\n\n`:
    - `{"type": "stage_start", "stage": "search" | "reader" | "writer" | "critic"}`
    - `{"type": "report_chunk", "content": "<markdown chunk>"}`
    - `{"type": "stage_complete", "stage": "<stage>", "content": "<string>", "duration": <seconds>}`
    - `{"type": "complete", "duration": <total seconds>}`
    - `{"type": "error", "message": "<safe user-facing message>"}`

## Logging and Reliability Mechanisms

- **Request-scoped stdout logging:** Every log line emitted during a request carries `request_id=<id>` via `contextvars.copy_context()` around the synchronous pipeline generator. Secrets, headers, prompts, topics, reports, query strings, and scraped text are excluded from logs; third-party HTTP/LangChain loggers are held at `WARNING` (with `openai._base_client` at `INFO` for SDK retry lines).
- **Tool hardening:**
  - `web_search` retries only timeouts, connection errors, and 5xx HTTP errors with jittered exponential backoff; auth, bad-request, and 429/usage-limit errors are not retried.
  - `scrape_url` validates public HTTP/HTTPS URLs and every redirect hop against private/loopback/reserved IPs, accepts only `text/*` or `application/xhtml+xml`, streams up to `SCRAPE_MAX_BYTES`, closes all responses, and retries only timeouts, connection errors, and `429`/`502`/`503`/`504` (honoring numeric `Retry-After` capped at `10s`).
- **Output validation:** Pipeline inspects agent `ToolMessage` results rather than prose alone—stopping with `error` if no search succeeded or if the search summary, report, or critic feedback is empty, and falling back to a no-URL note if all scrapes fail.
- **Safe error mapping:** Rate-limit, timeout/connection, recursion-limit, authentication/configuration, and unexpected errors map to short safe SSE `error` messages without raw exception text.

## Testing

Backend (all external LLM, Tavily, DNS, and HTTP calls mocked):

```bash
pip install -r requirements-dev.txt
pytest -q
```

Frontend unit tests and production build:

```bash
node --test frontend/test/*.test.js
cd frontend && npm run build
```

## Render Deployment

### Backend (Web Service)

- **Branch:** `master`
- **Root directory:** *(repository root)*
- **Build command:** `pip install -r requirements.txt`
- **Start command:** `uvicorn server:app --host 0.0.0.0 --port $PORT`
- **Environment variables configured:** `FRONTEND_URL`, `GOOGLE_API_KEY`, `GROQ_API_KEY`, `LLM_MODEL`, `OPENROUTER_API_KEY`, `PYTHON_VERSION`, `TAVILY_API_KEY` (leave `LLM_MODEL` unset/blank to use the selected provider's default—`openai/gpt-oss-120b` for `groq` or `nvidia/nemotron-3-ultra-550b-a55b:free` for `openrouter`—or set a compatible model explicitly).

### Frontend (Static Site)

- **Branch:** `master`
- **Root directory:** `frontend`
- **Build command:** `npm ci && npm run build`
- **Publish directory:** `dist`
- **Environment variables configured:** `VITE_API_URL` (set to the Render backend URL, no trailing slash).

## Known Limitations

- **Per-browser history:** Saved sessions and theme preferences are stored in `localStorage` only; there is no server-side persistence or cross-device sync.
- **Stop does not cancel backend execution:** Clicking Stop aborts the browser's `fetch` SSE reader, while any in-flight backend stage continues until it finishes or times out on the server.
- **Single scraped page per run:** The Reader Agent is prompted to pick and scrape one primary URL (at most two attempts if the first fails).
- **No API authentication or rate limiting:** `POST /api/research` does not enforce caller authentication or per-client rate limits.
- **DNS rebinding window in scraper:** `_validate_public_url` resolves DNS before `requests.get` opens the TCP connection, leaving a small TOCTOU window between validation and connection.
- **Silent stream during long provider backoff:** If an upstream LLM SDK retries with a long backoff before yielding chunks, the SSE stream remains open without intermediate heartbeat frames.
- **Missing Apple touch icon asset:** `frontend/index.html` references `/icon.png`, which is not present in `frontend/` or `frontend/public/`.
