# Distill — Text · PDF · Video Summarizer

## 📌 Project Title
Distill — Text, PDF & Video Summarizer

## 🎯 Objective
The objective of this project is to build a full-stack summarization web application using React and Flask that generates concise summaries from pasted text, uploaded PDFs, YouTube videos, and uploaded video files. The application demonstrates practical use of REST API design, authentication, file handling, natural language processing, and full-stack integration — skills commonly used in web development and applied NLP.

## ✨ Features
- 📝 **Text Summarization** – Paste any text and get a concise extractive summary
- 📄 **PDF Summarization** – Upload a PDF and generate a summary of its content
- 🎥 **Video Summarization** – Summarize YouTube videos via link, or uploaded video files
- 🔐 **User Authentication** – Register/login with JWT-based session handling
- 📚 **Summary History** – View past summaries tied to your account
- 💻 **Modern Dashboard UI** – Tabbed interface (Text / PDF / Video) built with React

## 📸 Screenshots
> Replace the images below with your own captures from `docs/screenshots/`.

**Splash Screen**
![Splash](docs/screenshots/splash.png)

**Login / Register**
![Login](docs/screenshots/login.png)

**Dashboard (Text / PDF / Video Tabs)**
![Dashboard](docs/screenshots/dashboard.png)

**Summary History**
![History](docs/screenshots/history.png)

## 💻 Technologies Used
**Frontend**
- React (Vite)
- Axios – API requests with JWT attached

**Backend**
- Flask – REST API
- SQLAlchemy – `User` and `Summary` models
- JWT – authentication
- SQLite – database

**Summarization Engine**
- `sumy` (LexRank) – extractive text summarization
- `youtube-transcript-api` – YouTube transcript extraction
- `ffmpeg` + `SpeechRecognition` – audio extraction & transcription for uploaded videos

## 🧩 Core Modules
**Module 1 – Authentication**
Register, login, and fetch current user via JWT (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`).

**Module 2 – Text Summarization**
Accepts raw text and returns an extractive summary (`/api/summarize/text`).

**Module 3 – PDF Summarization**
Accepts an uploaded PDF, extracts its text, and returns a summary (`/api/summarize/pdf`).

**Module 4 – Video Summarization**
Accepts a YouTube link or uploaded video file, transcribes it, and returns a summary (`/api/summarize/video`).

**Module 5 – Summary History**
Returns the logged-in user's past summaries (`/api/summaries`).

## 🚀 How to Run

**Prerequisites:** Python 3.10+, Node.js 18+, (optional) `ffmpeg` for uploaded-video summaries.

**Backend:**
```bash
cd backend
python -m venv venv
venv\Scripts\activate      # Windows
pip install -r requirements.txt
copy .env.example .env     # Windows
python app.py
```
Runs on `http://localhost:5000`.

**Frontend:**
```bash
cd frontend
npm install
npm run dev
```
Runs on `http://localhost:5173` (proxies `/api` to the backend).

## 📂 Project Structure
```
summarizer-app/
├── backend/       # Flask API (auth, summarization, SQLite)
├── frontend/      # React (Vite) app
└── README.md
```

## ⚠️ Challenges Faced
- Handling three different input types (text, PDF, video) through one unified summarization pipeline
- Extracting accurate transcripts from uploaded videos using `ffmpeg` + `SpeechRecognition`
- Managing JWT authentication across the frontend Axios instance and protected backend routes
- Keeping CORS and proxy configuration correctly aligned between the Vite dev server and Flask backend

## 🔮 Future Improvements
- Switch from extractive (LexRank) to abstractive summarization using an LLM
- Add support for more document formats (Word, PPTX)
- Add downloadable/export options for summaries (PDF, TXT)
- Deploy with a production database and hosting setup

## 👩‍💻 Author
Anusha Hegde
