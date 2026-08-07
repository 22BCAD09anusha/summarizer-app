import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FiFileText, FiFile, FiVideo, FiUploadCloud, FiCopy, FiTrash2, FiCheck } from "react-icons/fi";
import api from "../api.js";
import Navbar from "../components/Navbar.jsx";
import "./Dashboard.css";

const TABS = [
  { id: "text", label: "Text", icon: FiFileText },
  { id: "pdf", label: "PDF", icon: FiFile },
  { id: "video", label: "Video", icon: FiVideo },
];

export default function Dashboard() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("text");

  const [textInput, setTextInput] = useState("");
  const [textTitle, setTextTitle] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [videoFile, setVideoFile] = useState(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const [history, setHistory] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const stored = localStorage.getItem("distill_user");
    if (stored) setUser(JSON.parse(stored));
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const res = await api.get("/summarize/history");
      setHistory(res.data.history);
    } catch {
      /* silent - history is non-critical */
    }
  };

  const resetOutcome = () => {
    setError("");
    setResult(null);
    setCopied(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (activeTab === "pdf") setPdfFile(file);
    if (activeTab === "video") setVideoFile(file);
  };

  const submitText = async () => {
    resetOutcome();
    if (textInput.trim().length < 40) {
      setError("Please paste at least a few sentences to summarize.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.post("/summarize/text", {
        text: textInput,
        title: textTitle || "Pasted text",
      });
      setResult(res.data.summary);
      loadHistory();
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't summarize this text.");
    } finally {
      setLoading(false);
    }
  };

  const submitPdf = async () => {
    resetOutcome();
    if (!pdfFile) {
      setError("Choose a PDF file first.");
      return;
    }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", pdfFile);
      const res = await api.post("/summarize/pdf", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(res.data.summary);
      loadHistory();
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't summarize this PDF.");
    } finally {
      setLoading(false);
    }
  };

  const submitVideo = async () => {
    resetOutcome();
    if (!youtubeUrl && !videoFile) {
      setError("Paste a YouTube link or choose a video file.");
      return;
    }
    setLoading(true);
    try {
      let res;
      if (youtubeUrl) {
        res = await api.post("/summarize/video", { youtube_url: youtubeUrl });
      } else {
        const formData = new FormData();
        formData.append("file", videoFile);
        res = await api.post("/summarize/video", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      }
      setResult(res.data.summary);
      loadHistory();
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't summarize this video.");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = () => {
    if (activeTab === "text") return submitText();
    if (activeTab === "pdf") return submitPdf();
    if (activeTab === "video") return submitVideo();
  };

  const copyResult = async () => {
    if (!result) return;
    const plain = result.summary_text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n");
    await navigator.clipboard.writeText(plain);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const deleteHistoryItem = async (id) => {
    try {
      await api.delete(`/summarize/history/${id}`);
      setHistory((h) => h.filter((item) => item.id !== id));
    } catch {
      /* silent */
    }
  };

  return (
    <div className="dashboard">
      <Navbar user={user} />

      <main className="dashboard__body">
        <section className="panel">
          <div className="panel__header">
            <h1 className="display">What are we distilling today?</h1>
            <p>Paste text, upload a PDF, or link a video to get a clean summary.</p>
          </div>

          <div className="tabs" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`tab ${activeTab === tab.id ? "tab--active" : ""}`}
                onClick={() => {
                  setActiveTab(tab.id);
                  resetOutcome();
                }}
              >
                <tab.icon size={16} />
                {tab.label}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="tab-content"
            >
              {activeTab === "text" && (
                <div className="form-stack">
                  <input
                    className="text-title"
                    placeholder="Title (optional)"
                    value={textTitle}
                    onChange={(e) => setTextTitle(e.target.value)}
                  />
                  <textarea
                    className="text-area"
                    placeholder="Paste an article, report, or notes here…"
                    rows={10}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                  />
                  <div className="hint">{textInput.trim().length} characters</div>
                </div>
              )}

              {activeTab === "pdf" && (
                <div
                  className={`dropzone ${dragActive ? "dropzone--active" : ""}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FiUploadCloud size={28} />
                  <p>
                    {pdfFile ? pdfFile.name : "Drag & drop a PDF, or click to browse"}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf"
                    hidden
                    onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                  />
                </div>
              )}

              {activeTab === "video" && (
                <div className="form-stack">
                  <input
                    className="text-title"
                    placeholder="Paste a YouTube link…"
                    value={youtubeUrl}
                    onChange={(e) => {
                      setYoutubeUrl(e.target.value);
                      if (e.target.value) setVideoFile(null);
                    }}
                  />
                  <div className="or-divider">or</div>
                  <div
                    className={`dropzone ${dragActive ? "dropzone--active" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FiUploadCloud size={28} />
                    <p>
                      {videoFile
                        ? videoFile.name
                        : "Drag & drop a video file, or click to browse"}
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/*"
                      hidden
                      onChange={(e) => {
                        setVideoFile(e.target.files?.[0] || null);
                        if (e.target.files?.[0]) setYoutubeUrl("");
                      }}
                    />
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {error && <div className="panel__error">{error}</div>}

          <button className="btn-generate" onClick={onSubmit} disabled={loading}>
            {loading && <span className="spinner" />}
            {loading ? "Distilling…" : "Generate summary"}
          </button>

          <AnimatePresence>
            {result && (
              <motion.div
                className="result"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
              >
                <div className="result__header">
                  <h3>{result.title}</h3>
                  <button className="icon-btn" onClick={copyResult} title="Copy summary">
                    {copied ? <FiCheck size={16} /> : <FiCopy size={16} />}
                  </button>
                </div>
                <ul className="result__text">
                  {result.summary_text
                    .split("\n")
                    .map((line) => line.replace(/^•\s*/, "").trim())
                    .filter(Boolean)
                    .map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <aside className="history">
          <h2>Recent summaries</h2>
          {history.length === 0 && (
            <p className="history__empty">Nothing here yet — your summaries will show up as you make them.</p>
          )}
          <ul className="history__list">
            {history.map((item) => (
              <li key={item.id} className="history__item">
                <div>
                  <div className="history__title">{item.title}</div>
                  <div className="history__meta">
                    {item.source_type.toUpperCase()} · {new Date(item.created_at).toLocaleDateString()}
                  </div>
                </div>
                <button
                  className="icon-btn icon-btn--danger"
                  onClick={() => deleteHistoryItem(item.id)}
                  title="Delete"
                >
                  <FiTrash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </div>
  );
}
