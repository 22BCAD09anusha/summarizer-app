# Distill — Text / PDF / Video Summarizer

Full-stack app: **React (Vite) + Flask**, with a splash screen, login/register
(JWT auth), and a dashboard that summarizes pasted text, uploaded PDFs, and
videos (YouTube link or uploaded file).

```
summarizer-app/
├── backend/     Flask API (auth, summarization, SQLite DB)
└── frontend/    React app (Vite, framer-motion animations)
```

---

## 0. Prerequisites

Install these once, if you don't already have them:

- **Python 3.10+** — https://www.python.org/downloads/
- **Node.js 18+** and npm — https://nodejs.org/
- **VS Code** — https://code.visualstudio.com/
- **ffmpeg** (only needed if you want to summarize *uploaded* video files,
  not just YouTube links) — https://ffmpeg.org/download.html
  - Windows: `winget install ffmpeg` (or download and add to PATH)
  - Mac: `brew install ffmpeg`
  - Linux: `sudo apt install ffmpeg`

Open the unzipped `summarizer-app` folder in VS Code (`File > Open Folder`).
Use two terminals in VS Code (`Terminal > New Terminal`, and the `+` icon
to split) — one for the backend, one for the frontend.

---

## 1. Backend setup (Flask API)

In VS Code terminal #1:

```bash
cd backend

# Create a virtual environment
python -m venv venv

# Activate it
# Windows:
venv\Scripts\activate
# Mac/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy the example env file
# Windows:
copy .env.example .env
# Mac/Linux:
cp .env.example .env

# Run the server
python app.py
```

The API now runs at **http://localhost:5000**. On first run it creates a
local SQLite database file (`backend/app.db`) automatically — no separate
database install needed.

Test it worked by visiting **http://localhost:5000/api/health** — you should
see `{"status": "ok"}`.

> **Note on video summarization:** YouTube-link summaries work out of the box
> (as long as the video has captions/transcript). Summarizing an *uploaded*
> video file requires `ffmpeg` installed and internet access (it uses Google's
> free speech-to-text web API through the `SpeechRecognition` package). If you
> don't need uploaded-video support, you can skip installing ffmpeg — the
> YouTube-link and text/PDF features will work fine regardless.

---

## 2. Frontend setup (React)

In VS Code terminal #2 (leave the backend running in terminal #1):

```bash
cd frontend
npm install
npm run dev
```

The app now runs at **http://localhost:5173** — open that in your browser.
Vite is already configured to proxy `/api/...` requests to the Flask server
on port 5000, so you don't need to change any URLs.

---

## 3. Using the app

1. **Splash screen** plays automatically for ~2.5s on first load each
   browser session.
2. **Register** an account (name, email, password) at `/register`.
3. You're redirected to the **Dashboard**, where you can:
   - **Text tab** — paste text and get a summary.
   - **PDF tab** — drag & drop or browse a `.pdf` file.
   - **Video tab** — paste a YouTube link, or upload a video file.
4. Every summary is saved to your account and shown in the **Recent
   summaries** sidebar (with delete support).
5. **Sign out** from the top-right of the navbar.

---

## 4. Project structure reference

### Backend (`/backend`)

| File | Purpose |
|---|---|
| `app.py` | App factory, blueprint registration, DB init |
| `config.py` | Config (secrets, DB URL, upload limits) |
| `extensions.py` | Shared `db`, `jwt`, `cors` instances |
| `models.py` | `User` and `Summary` SQLAlchemy models |
| `auth_routes.py` | `/api/auth/register`, `/login`, `/me` |
| `summarize_routes.py` | `/api/summarize/text`, `/pdf`, `/video`, `/history` |
| `summarizer.py` | Text extraction (PDF/YouTube/video) + LexRank summarization |

### Frontend (`/frontend/src`)

| File | Purpose |
|---|---|
| `pages/Splash.jsx` | Animated splash / intro screen |
| `pages/Login.jsx`, `Register.jsx` | Auth screens (split-panel design) |
| `pages/Dashboard.jsx` | Main summarizer UI (tabs, upload, results, history) |
| `components/Navbar.jsx` | Top nav with user avatar + sign out |
| `components/ProtectedRoute.jsx` | Redirects to `/login` if not authenticated |
| `api.js` | Axios instance that auto-attaches the JWT token |
| `index.css` | Design tokens (colors, fonts) used across the app |

---

## 5. How the summarizer works

Summarization uses **sumy's LexRank algorithm** — an extractive method that
picks the most representative sentences from the source text. It runs fully
offline (no API key, no cost) once you've installed `requirements.txt`.

- **Text** → summarized directly.
- **PDF** → text extracted with `pypdf`, then summarized.
- **YouTube video** → transcript pulled with `youtube-transcript-api`, then
  summarized.
- **Uploaded video** → audio extracted with `moviepy`, transcribed with
  `SpeechRecognition`, then summarized.

### Want higher-quality, abstractive summaries instead?

Swap the body of `summarize_text()` in `backend/summarizer.py` to call an
LLM API (Anthropic, OpenAI, etc.) instead of LexRank. Nothing else in the
app needs to change — routes, database, and the whole frontend stay the
same, since they only care about getting a summary string back.

---

## 6. Common issues

| Problem | Fix |
|---|---|
| `ModuleNotFoundError` on backend start | Make sure your virtualenv is activated, then re-run `pip install -r requirements.txt` |
| CORS errors in browser console | Make sure the Flask server is running on port 5000 — the Vite proxy expects it there |
| PDF summary says "couldn't extract text" | The PDF is likely scanned images, not real text — you'd need OCR (not included) |
| YouTube summary fails | The video may have no captions/transcript available |
| Uploaded video summary fails | Make sure `ffmpeg` is installed and on your PATH |
| Port 5000 already in use (macOS) | Disable "AirPlay Receiver" in System Settings, or change the port in `app.py` |

---

## 7. Next steps / ideas to extend

- Add password-reset / email verification.
- Add a "download summary as PDF" button (reuse the PDF-generation skill).
- Swap LexRank for an LLM call for more natural, abstractive summaries.
- Add pagination to the history sidebar.
- Deploy backend (Render/Railway) + frontend (Vercel/Netlify) for a live URL.
