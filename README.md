# AI OCR ChatBot

A ChatGPT-style chat app that runs entirely on your own machine: a local **Ollama** model (`qwen2.5:3b`) answers your messages, and you can upload images to have **OCR** pull the text out of them before you ask questions about it.

This is a full rewrite of an earlier Streamlit prototype into a standard three-layer web stack — a plain HTML/CSS/JS frontend, a Node.js/Express API, and a PostgreSQL database — so it's easy to read, run, and explain. It also ships with everything needed to run it in Docker with a single command.

---

## 1. How it's put together

```
AI-OCR-ChatBot/
│
├── frontend/                  Static site: no build step, no framework
│   ├── index.html             Page structure (sidebar + chat + composer)
│   ├── css/
│   │   ├── style.css          Core design (dark theme, layout, components)
│   │   └── responsive.css     Mobile breakpoints
│   ├── js/
│   │   ├── api.js             Every fetch() call to the backend, in one place
│   │   ├── ui.js              DOM rendering only — no state, no fetches
│   │   └── app.js             App state + event listeners, ties api.js + ui.js together
│   └── assets/
│       └── logo.svg
│
├── backend/                   Node.js + Express API
│   ├── server.js               App entry point — starts the server
│   ├── db.js                   PostgreSQL connection pool, runs schema.sql
│   ├── routes/chatRoutes.js     URL → controller function mapping
│   ├── controllers/chatController.js   Request handling logic
│   ├── services/
│   │   ├── ollamaService.js     Talks to the local Ollama server
│   │   └── pythonOCRService.js  Spawns python/ocr.py per image
│   ├── middleware/upload.js     Multer config for image uploads
│   ├── python/ocr.py            OCR script (Pillow + pytesseract)
│   └── uploads/                 Uploaded images are saved here
│
├── database/
│   └── schema.sql              Table definitions (sessions, messages, ocr_results)
│
├── Dockerfile                   Builds one image: backend + frontend + OCR deps
├── docker-compose.yml           Runs that image alongside a PostgreSQL container
├── .dockerignore
├── requirements.txt            Python dependencies for OCR
├── .env.example                 Copy this to ".env" for docker-compose
└── backend/.env.example         Copy this to "backend/.env" for running without Docker
```

**Why a Python script for OCR inside a Node backend?** Tesseract's Python bindings (`pytesseract`) are the most accurate, well-tested OCR option, so instead of using a JS-based OCR library, the Express backend simply **spawns** `python ocr.py <image>` as a child process for each uploaded image and reads back the extracted text as JSON. Everything else — routing, the database, the chat logic — stays in Node.

**Why PostgreSQL?** All chat sessions, messages, and OCR results are stored in PostgreSQL via three related tables (`sessions`, `messages`, `ocr_results` — see `database/schema.sql`), connected through a pooled connection in `backend/db.js`. The schema runs automatically every time the server starts (all statements use `IF NOT EXISTS`, so it's safe to run repeatedly).

### Request flow, in one sentence each

- **Chat:** browser → `POST /api/chat` → `chatController` saves the user's message, asks `ollamaService` for a reply, saves the reply, sends it back.
- **OCR:** browser → `POST /api/ocr` (multipart upload) → `upload.js` (multer) saves the image files → `pythonOCRService` runs `ocr.py` on each one → results are saved to `ocr_results` and returned to the browser.
- **History:** the sidebar calls `GET /api/history` for the chat list and `GET /api/chat/:id` to load one chat's full messages + OCR results when clicked.

---

## 2. Prerequisites

Install these once, in this order:

1. **Node.js** (v18 or newer) — https://nodejs.org
2. **Python** (3.9 or newer) — https://python.org — make sure "Add to PATH" is checked during install on Windows
3. **Tesseract OCR engine** (the actual OCR software `pytesseract` calls into):
   - Windows: install from https://github.com/UB-Mannheim/tesseract/wiki, then note the install path (usually `C:\Program Files\Tesseract-OCR\tesseract.exe`)
   - Mac: `brew install tesseract`
   - Linux: `sudo apt install tesseract-ocr`
4. **PostgreSQL** (v13 or newer) — https://www.postgresql.org/download/ — remember the password you set for the `postgres` user during install
5. **Ollama** — https://ollama.com — then pull the model:
   ```
   ollama pull qwen2.5:3b
   ```

> **Prefer Docker?** Skip straight to [section 7](#7-run-it-with-docker-instead) — Docker installs PostgreSQL and Tesseract for you inside containers, so you'd only need Node/Python/Ollama if you're *not* using Docker.

---

## 3. Setup

### Step 1 — Python OCR dependencies

From the project root:

```bash
pip install -r requirements.txt
```

> **Windows note:** if `pytesseract` can't find Tesseract automatically, open `backend/python/ocr.py` and add this line near the top (after the imports), pointing at your install path:
> ```python
> pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
> ```

### Step 2 — Create the database

Using `psql` or a GUI tool like pgAdmin, create an empty database (the tables inside it are created automatically by the app):

```sql
CREATE DATABASE ai_ocr_chatbot;
```

### Step 3 — Backend

```bash
cd backend
npm install
copy .env.example .env      # Windows
# cp .env.example .env      # Mac/Linux
```

Open `backend/.env` and fill in:
- `PYTHON_PATH` — use `python` on Windows or `python3` on Mac/Linux
- `DB_USER` / `DB_PASSWORD` — whatever you set up for PostgreSQL in Step 2
- `DB_NAME` — `ai_ocr_chatbot` (or whatever you named it above)

### Step 4 — Start Ollama

In its own terminal window, make sure Ollama is running:

```bash
ollama serve
```

(If you installed Ollama's desktop app, it's usually already running in the background — you can skip this.)

### Step 5 — Run the app

```bash
cd backend
npm start
```

You should see:

```
✅ PostgreSQL schema ready
✅ AI OCR ChatBot backend running at http://localhost:5000
```

Open **http://localhost:5000** in your browser — the backend serves the frontend directly, so that's the only URL you need.

---

## 4. Using it

- **New chat** — starts a fresh conversation in the sidebar.
- **Upload image button** (📎 icon next to the message box) — pick one or more JPG/PNG/WEBP images. Each shows a scanning animation while OCR runs, then the extracted text appears in the panel above the message box.
- **Ask about the image** — just type your question normally; the extracted text is automatically included as context for the AI's next reply.
- **Search chats** — filters the sidebar list as you type.
- **Theme toggle** — switches between dark and light in the sidebar footer.
- **Click a thumbnail** — opens the full-size image.

---

## 5. REST API reference

| Method | Endpoint            | Body / Params                          | Description                          |
|--------|----------------------|-----------------------------------------|---------------------------------------|
| POST   | `/api/chat`          | `{ message, sessionId? }`               | Send a message, get the AI's reply   |
| POST   | `/api/ocr`           | multipart: `images[]`, `sessionId?`     | Upload images, get OCR text back     |
| GET    | `/api/history`       | —                                        | List all saved chats                 |
| GET    | `/api/chat/:id`      | —                                        | Get one chat's messages + OCR results|
| DELETE | `/api/history/:id`   | —                                        | Delete a saved chat                  |

---

## 7. Run it with Docker instead

This is the fastest way to get everything running — PostgreSQL and Tesseract are installed for you inside containers, so you only need Docker itself and Ollama on your host machine.

### Prerequisites for this section

- **Docker Desktop** (Mac/Windows) or **Docker Engine + Compose plugin** (Linux) — https://docs.docker.com/get-docker/
- **Ollama** running on your host machine with the model pulled:
  ```
  ollama pull qwen2.5:3b
  ollama serve
  ```
  (Ollama itself is intentionally *not* containerized — it needs direct access to your machine's CPU/GPU and model storage, and almost everyone already has it running locally.)

### Steps

```bash
# From the project root
copy .env.example .env      # Windows
# cp .env.example .env      # Mac/Linux
```

Open `.env` and set a real `DB_PASSWORD` if you don't want to keep the default.

Then build and start everything with one command:

```bash
docker compose up --build
```

This starts two containers:
- **db** — PostgreSQL 16, with its data persisted in a Docker volume (`pgdata`) so it survives restarts
- **app** — the Node/Express backend (serving the frontend too) plus Python + Tesseract for OCR, with uploaded images persisted in a Docker volume (`uploads_data`)

Once you see:

```
ocr_chatbot_app | ✅ PostgreSQL schema ready
ocr_chatbot_app | ✅ AI OCR ChatBot backend running at http://localhost:5000
```

open **http://localhost:5000** — same app, same URL, now fully containerized.

### Useful commands

```bash
docker compose up -d --build   # run in the background
docker compose logs -f app     # follow the backend's logs
docker compose down            # stop everything (keeps your data)
docker compose down -v         # stop everything AND delete the database/uploads volumes
```

### Publishing your own image (optional)

There's no publicly hosted Docker Hub image for this project — since it bundles your own Ollama model choice and OCR config, it's meant to be built locally with `docker compose up --build`. If you'd like to publish your own image so others (or another machine) can pull it instead of building from source:

```bash
docker build -t <your-dockerhub-username>/ai-ocr-chatbot .
docker push <your-dockerhub-username>/ai-ocr-chatbot
```

Then anyone can run it with `docker run -p 5000:5000 --env-file .env <your-dockerhub-username>/ai-ocr-chatbot` (pointed at a PostgreSQL instance they provide).

---

## 8. Troubleshooting

- **404 errors / "Failed to fetch" in the browser console** — this almost always means the frontend was opened with VS Code's **Live Server** extension (usually `http://127.0.0.1:5500`) instead of through the backend. Live Server only serves static files — it has no idea about `/api/chat`, `/api/ocr`, etc., which only exist on the Node backend (port 5000). Two ways to fix it:
  1. **Recommended:** don't use Live Server at all. Run `npm start` in `backend/` and open **http://localhost:5000** — the backend serves the frontend itself, so there's only one URL to remember.
  2. **If you want Live Server's auto-reload:** that's fine — `frontend/js/api.js` already detects this and points API calls at `http://localhost:5000` automatically. Just make sure the backend (`npm start`) is running in parallel in another terminal.
- **"Could not reach Ollama"** — make sure `ollama serve` is running and that you've run `ollama pull qwen2.5:3b`. In Docker, this also means the container can't reach your host — confirm `OLLAMA_URL=http://host.docker.internal:11434` in your root `.env` (on Linux, `docker-compose.yml` already maps this via `extra_hosts`).
- **PostgreSQL connection errors ("ECONNREFUSED", "password authentication failed")** — without Docker: double-check `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` in `backend/.env` match what you set up in Step 2, and that the PostgreSQL service is actually running. With Docker: check `docker compose logs db` — the `app` container automatically retries the connection for ~20 seconds while Postgres starts up, so this is usually a credentials mismatch between your root `.env` and what the `db` container was first created with (if you change `DB_PASSWORD` after the first run, also run `docker compose down -v` to reset the volume).
- **OCR returns empty text / errors** — confirm Tesseract itself is installed (step 3 above), not just `pytesseract`. On Windows, set `tesseract_cmd` as described in Step 1. (Docker already includes Tesseract, so this shouldn't come up there.)
- **"Failed to start Python process"** — check `PYTHON_PATH` in `backend/.env` matches the command that works in your terminal (`python` vs `python3`). Not applicable in Docker — it's set automatically.
- **Port already in use** — change `PORT` in `backend/.env` (or in the root `.env` for Docker).
