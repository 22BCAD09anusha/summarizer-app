import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  FiFileText,
  FiFile,
  FiVideo,
  FiUploadCloud,
  FiCopy,
  FiTrash2,
  FiCheck,
  FiRotateCw,
  FiGrid,
  FiBookOpen,
  FiClock,
  FiZap,
  FiCornerUpLeft,
  FiInfo,
  FiGitBranch,
  FiCpu,
  FiCode,
} from "react-icons/fi";
import api from "../api.js";
import Navbar from "../components/Navbar.jsx";
import MermaidDiagram from "../components/MermaidDiagram.jsx";
import "./Dashboard.css";

const TABS = [
  { id: "text", label: "Text", icon: FiFileText },
  { id: "pdf", label: "PDF", icon: FiFile },
  { id: "video", label: "Video", icon: FiVideo },
];

const parseSummaryContent = (summaryText) => {
  if (!summaryText) return null;

  try {
    const data = typeof summaryText === "string" ? JSON.parse(summaryText) : summaryText;
    if (data && (Array.isArray(data.points) || data.tech_info)) {
      return data;
    }
  } catch (e) {
    /* Fall back to legacy plain text parsing */
  }

  const lines = summaryText
    .split("\n")
    .map((l) => l.replace(/^•\s*/, "").trim())
    .filter(Boolean);

  const categories = [
    "CORE INSIGHT",
    "STRATEGIC IMPACT",
    "KEY TAKEAWAY",
    "TECHNICAL DETAIL",
    "CRITICAL ANALYSIS",
    "ACTION ITEM",
  ];

  const points = lines.map((line, i) => {
    const boundary = line.search(/[,;:]\s|\s-\s/);
    let title = line;
    let rest = "";
    if (boundary > 10 && boundary < line.length * 0.7) {
      title = line.slice(0, boundary).trim();
      rest = line.slice(boundary + 1).trim();
    } else {
      const words = line.split(" ");
      title = words.slice(0, Math.min(6, words.length)).join(" ");
      if (title.length < line.length) title += "...";
    }

    return {
      id: i + 1,
      category: categories[i % categories.length],
      title: title,
      front_summary: line,
      deep_explanation: line,
    };
  });

  return {
    executive_tldr: lines.slice(0, 2).join(" ") || summaryText.slice(0, 200),
    read_time_saved: "~3 min read",
    original_word_count: summaryText.split(/\s+/).length,
    is_visual_type: false,
    points: points,
  };
};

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
  const [viewMode, setViewMode] = useState("grid"); // "grid" | "document"

  const [history, setHistory] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [flipped, setFlipped] = useState({});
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
    setFlipped({});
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
    const parsed = parseSummaryContent(result.summary_text);
    if (!parsed) return;

    let textToCopy = `EXECUTIVE TL;DR SUMMARY:\n${parsed.executive_tldr}\n\nKEY BREAKDOWNS:\n`;
    if (parsed.points) {
      parsed.points.forEach((p, idx) => {
        textToCopy += `${idx + 1}. [${p.category}] ${p.title}\nSummary: ${p.front_summary}\nDeep Explanation: ${p.deep_explanation}\n\n`;
      });
    }

    await navigator.clipboard.writeText(textToCopy);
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

  const selectHistoryItem = (item) => {
    resetOutcome();
    setResult(item);
  };

  const parsedSummary = result ? parseSummaryContent(result.summary_text) : null;
  const techInfo = parsedSummary?.tech_info;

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
            {result && parsedSummary && (
              <motion.div
                className="result"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35 }}
              >
                {/* Result Top Bar */}
                <div className="result__topbar">
                  <div className="result__title-group">
                    <span className="result__source-pill">
                      {result.source_type?.toUpperCase() || "SUMMARY"}
                    </span>
                    <h3 className="result__title">{result.title}</h3>
                  </div>

                  <div className="result__actions">
                    <div className="view-toggle">
                      <button
                        className={`view-toggle__btn ${
                          viewMode === "grid" ? "view-toggle__btn--active" : ""
                        }`}
                        onClick={() => setViewMode("grid")}
                        title="3D Flip Deck Grid"
                      >
                        <FiGrid size={15} />
                        <span>3D Cards</span>
                      </button>
                      <button
                        className={`view-toggle__btn ${
                          viewMode === "document" ? "view-toggle__btn--active" : ""
                        }`}
                        onClick={() => setViewMode("document")}
                        title="Linear Document View"
                      >
                        <FiBookOpen size={15} />
                        <span>Document</span>
                      </button>
                    </div>

                    <button
                      className="icon-btn icon-btn--primary"
                      onClick={copyResult}
                      title="Copy full summary & explanation"
                    >
                      {copied ? <FiCheck size={16} /> : <FiCopy size={16} />}
                    </button>
                  </div>
                </div>

                {/* Executive Summary Banner */}
                <div className="tldr-banner">
                  <div className="tldr-banner__header">
                    <div className="tldr-banner__title">
                      <FiZap className="tldr-icon" />
                      Executive Overview (TL;DR)
                    </div>
                    <div className="tldr-banner__stats">
                      <span className="stat-pill">
                        <FiClock size={13} />
                        {parsedSummary.read_time_saved}
                      </span>
                      {parsedSummary.original_word_count > 0 && (
                        <span className="stat-pill">
                          <FiFileText size={13} />
                          {parsedSummary.original_word_count.toLocaleString()} words
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="tldr-banner__text">{parsedSummary.executive_tldr}</p>
                </div>

                {/* VISUAL DIAGRAM & ALGORITHM SECTION (Shown automatically for algorithms/sums) */}
                {techInfo && techInfo.is_visual_type && (
                  <div className="visual-tech-card">
                    {/* Key Facts & Founder Banner */}
                    {techInfo.facts && (techInfo.facts.inventor || techInfo.facts.paradigm) && (
                      <div className="facts-banner">
                        {techInfo.facts.inventor && (
                          <div className="fact-pill fact-pill--inventor">
                            <span className="fact-label">Inventor / Founder:</span>
                            <span className="fact-val">{techInfo.facts.inventor} {techInfo.facts.year ? `(${techInfo.facts.year})` : ""}</span>
                          </div>
                        )}
                        {techInfo.facts.paradigm && (
                          <div className="fact-pill fact-pill--paradigm">
                            <span className="fact-label">Paradigm:</span>
                            <span className="fact-val">{techInfo.facts.paradigm}</span>
                          </div>
                        )}
                        {techInfo.facts.type && (
                          <div className="fact-pill fact-pill--type">
                            <span className="fact-label">Type:</span>
                            <span className="fact-val">{techInfo.facts.type}</span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="visual-tech-card__header">
                      <div className="visual-tech-title">
                        <FiGitBranch className="visual-icon" />
                        <span>Visual Divide-and-Merge Tree Diagram</span>
                      </div>
                      {techInfo.complexity && (
                        <div className="complexity-group">
                          <span className="complexity-badge complexity-badge--time">
                            <FiClock size={12} /> Time: {techInfo.complexity.time}
                          </span>
                          <span className="complexity-badge complexity-badge--space">
                            <FiCpu size={12} /> Space: {techInfo.complexity.space}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Mermaid Visual Diagram */}
                    {techInfo.diagram && (
                      <div className="visual-diagram-box">
                        <div className="diagram-label">
                          <span>Multi-Level Tree Diagram (Textbook Visual Representation)</span>
                        </div>
                        <MermaidDiagram chart={techInfo.diagram} />
                      </div>
                    )}


                    {/* Worked Step-by-Step Example Box */}
                    {techInfo.worked_example && (
                      <div className="worked-example-box">
                        <h4 className="worked-title">
                          <FiZap size={14} /> Step-by-Step Worked Example Walkthrough
                        </h4>
                        <div className="worked-input-badge">
                          <strong>Input:</strong> {techInfo.worked_example.input}
                        </div>

                        <div className="worked-steps-list">
                          {techInfo.worked_example.steps.map((st, idx) => (
                            <div key={idx} className="worked-step-card">
                              <div className="worked-step-num">{idx + 1}</div>
                              <div className="worked-step-body">
                                <strong>{st.step}</strong>
                                <p>{st.action}</p>
                                <div className="worked-state-tag">{st.state}</div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="worked-output-badge">
                          <strong>Output:</strong> {techInfo.worked_example.output}
                        </div>
                      </div>
                    )}

                    {/* Code Snippet Box */}
                    {techInfo.code_snippet && (
                      <div className="code-snippet-box">
                        <div className="code-snippet-header">
                          <FiCode size={14} />
                          <span>Implementation Code / Pseudocode</span>
                        </div>
                        <pre><code>{techInfo.code_snippet}</code></pre>
                      </div>
                    )}
                  </div>
                )}

                {/* 3D Flip Deck Mode */}
                {viewMode === "grid" && parsedSummary.points && (
                  <div className="deck-section">
                    <div className="deck-section__bar">
                      <p className="result__hint">
                        <FiRotateCw className="hint-icon" />
                        Click any card to flip between <strong>Summary</strong> and <strong>Deep Explanation</strong>
                      </p>
                      <span className="deck-count">{parsedSummary.points.length} Key Cards</span>
                    </div>

                    <motion.div
                      className="result__grid"
                      initial="hidden"
                      animate="show"
                      variants={{ show: { transition: { staggerChildren: 0.08 } } }}
                    >
                      {parsedSummary.points.map((point, i) => {
                        const isFlipped = !!flipped[i];
                        return (
                          <motion.div
                            key={point.id || i}
                            className={`point-card point-card--c${i % 5} ${
                              isFlipped ? "point-card--flipped" : ""
                            }`}
                            variants={{
                              hidden: { opacity: 0, y: 20 },
                              show: { opacity: 1, y: 0 },
                            }}
                            onClick={() =>
                              setFlipped((f) => ({ ...f, [i]: !f[i] }))
                            }
                          >
                            <div className="point-card__inner">
                              {/* FRONT OF CARD */}
                              <div className="point-card__front">
                                <div className="point-card__top">
                                  <span className="category-pill">{point.category}</span>
                                  <span className="point-card__badge">
                                    {String(i + 1).padStart(2, "0")}
                                  </span>
                                </div>

                                <h4 className="point-card__lead">{point.title}</h4>
                                <p className="point-card__summary">{point.front_summary}</p>

                                <div className="point-card__flip-cue">
                                  <span>Tap for deep breakdown</span>
                                  <FiRotateCw size={13} className="flip-spin-icon" />
                                </div>
                              </div>

                              {/* BACK OF CARD */}
                              <div className="point-card__back">
                                <div className="point-card__top">
                                  <div className="back-header-tag">
                                    <FiInfo size={14} />
                                    <span>Deep Breakdown & Context</span>
                                  </div>
                                  <span className="category-pill category-pill--back">
                                    {point.category}
                                  </span>
                                </div>

                                <div className="point-card__back-body">
                                  <h4 className="back-title">{point.title}</h4>
                                  <p className="point-card__explanation">
                                    {point.deep_explanation}
                                  </p>
                                </div>

                                <div className="point-card__flip-cue point-card__flip-cue--back">
                                  <FiCornerUpLeft size={13} />
                                  <span>Tap to return to summary</span>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </motion.div>
                  </div>
                )}

                {/* Document View Mode */}
                {viewMode === "document" && parsedSummary.points && (
                  <motion.div
                    className="doc-view"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.2 }}
                  >
                    <h4 className="doc-view__heading">Detailed Analytical Breakdown</h4>
                    <div className="doc-view__list">
                      {parsedSummary.points.map((point, i) => (
                        <div key={point.id || i} className="doc-item">
                          <div className="doc-item__num">{i + 1}</div>
                          <div className="doc-item__content">
                            <div className="doc-item__header">
                              <span className="category-pill">{point.category}</span>
                              <h5>{point.title}</h5>
                            </div>
                            <p className="doc-item__summary">{point.front_summary}</p>
                            <div className="doc-item__explanation-box">
                              <strong>💡 Context & In-Depth Analysis:</strong>
                              <p>{point.deep_explanation}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <aside className="history">
          <h2>Recent summaries</h2>
          {history.length === 0 && (
            <p className="history__empty">
              Nothing here yet — your summaries will show up as you make them.
            </p>
          )}
          <ul className="history__list">
            {history.map((item) => (
              <li
                key={item.id}
                className="history__item"
                onClick={() => selectHistoryItem(item)}
                style={{ cursor: "pointer" }}
              >
                <div>
                  <div className="history__title">{item.title}</div>
                  <div className="history__meta">
                    {item.source_type.toUpperCase()} ·{" "}
                    {new Date(item.created_at).toLocaleDateString()}
                  </div>
                </div>
                <button
                  className="icon-btn icon-btn--danger"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteHistoryItem(item.id);
                  }}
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


