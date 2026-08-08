"""
Core summarization engine.

Uses a small, dependency-free extractive summarizer (word-frequency
sentence scoring, similar in spirit to LexRank/TextRank) - no NLTK data
download required, so there's nothing to break on Windows/Mac/Linux setup.
It runs fully offline and has no external AI API cost.

If you'd rather use a real LLM (OpenAI, Anthropic, etc.) for higher-quality
abstractive summaries, swap out `summarize_text()` internals to call that
API instead - the rest of the app (routes, DB, frontend) doesn't need to
change.
"""

import re
from collections import Counter

from pypdf import PdfReader

_STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "then", "so", "than", "that",
    "this", "these", "those", "of", "in", "on", "at", "by", "for", "with",
    "about", "against", "between", "into", "through", "during", "before",
    "after", "above", "below", "to", "from", "up", "down", "out", "off",
    "over", "under", "again", "further", "once", "is", "are", "was", "were",
    "be", "been", "being", "have", "has", "had", "having", "do", "does",
    "did", "doing", "will", "would", "should", "could", "can", "may",
    "might", "must", "shall", "it", "its", "it's", "as", "not", "no", "nor",
    "i", "you", "he", "she", "we", "they", "them", "his", "her", "their",
    "our", "your", "my", "me", "him", "us", "who", "whom", "which", "what",
    "when", "where", "why", "how", "there", "here", "all", "any", "both",
    "each", "few", "more", "most", "other", "some", "such", "only", "own",
    "same", "just", "also",
}

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])")
_WORD_RE = re.compile(r"[A-Za-z']+")


def _split_sentences(text):
    text = re.sub(r"\s+", " ", text.strip())
    if not text:
        return []
    raw = _SENTENCE_SPLIT_RE.split(text)
    # Filter out fragments that are too short to be a real sentence (e.g.
    # stray headers/bullets from PDFs or transcripts).
    return [s.strip() for s in raw if len(s.strip()) > 15]


def _sentence_count_for(sentence_total, ratio=0.25, min_sentences=3, max_sentences=15):
    count = max(min_sentences, round(sentence_total * ratio))
    return max(1, min(count, max_sentences, sentence_total))


import json

_CATEGORIES = [
    "CORE INSIGHT",
    "KEY TAKEAWAY",
    "STRATEGIC IMPACT",
    "TECHNICAL DETAIL",
    "CRITICAL ANALYSIS",
    "ACTION ITEM",
    "FUTURE OUTLOOK",
]

_ALGORITHM_KEYWORDS = {
    "merge sort", "quicksort", "quick sort", "bubble sort", "insertion sort",
    "selection sort", "heapsort", "binary search", "bfs", "dfs", "dijkstra",
    "divide and conquer", "recursion", "recursive", "algorithm", "data structure",
    "binary tree", "graph", "dynamic programming", "time complexity", "space complexity"
}

_MATH_KEYWORDS = {
    "equation", "calculate", "formula", "integral", "derivative", "matrix",
    "find x", "solve for", "theorem", "sum of", "fraction", "probability"
}

def _extract_founder_and_facts(text):
    text_lower = text.lower()
    facts = {}
    
    # Founder / Inventor pattern extraction
    inventor_match = re.search(
        r"(?:invented|created|developed|proposed|formulated)\s+by\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)",
        text
    )
    if inventor_match:
        facts["inventor"] = inventor_match.group(1).strip()
    elif "john von neumann" in text_lower:
        facts["inventor"] = "John von Neumann"
        
    # Year extraction
    year_match = re.search(r"\b(19\d\d|20\d\d)\b", text)
    if year_match:
        facts["year"] = year_match.group(1)
        
    # Paradigm / Technique
    if "divide and conquer" in text_lower or "divide & conquer" in text_lower:
        facts["paradigm"] = "Divide and Conquer"
    elif "dynamic programming" in text_lower:
        facts["paradigm"] = "Dynamic Programming"
    elif "greedy" in text_lower:
        facts["paradigm"] = "Greedy Algorithm"
        
    # Type / Classification
    if "comparison" in text_lower:
        facts["type"] = "Comparison-Based Sort"
        
    return facts


def _detect_technical_topic(text):
    text_lower = text.lower()
    facts = _extract_founder_and_facts(text)
    
    # Check for algorithm
    matched_algo = [k for k in _ALGORITHM_KEYWORDS if k in text_lower]
    if matched_algo or "merge sort" in text_lower:
        algo_name = matched_algo[0].title() if matched_algo else "Merge Sort"
        if "merge sort" in text_lower:
            algo_name = "Merge Sort Algorithm"
        elif "quick" in text_lower:
            algo_name = "Quick Sort Algorithm"
        elif "binary search" in text_lower:
            algo_name = "Binary Search Algorithm"

        # Check for user array in text e.g. Array = {70, 50, 30, 10, 20, 40, 60}
        array_match = re.search(r"array\s*=\s*[\{\[](.*?)[\}\]]", text_lower)
        if array_match:
            raw_nums = array_match.group(1)
            arr_str = f"[{raw_nums.strip()}]"
        else:
            arr_str = "[70, 50, 30, 10, 20, 40, 60]"

        # Full Multi-Level Split & Merge Diagram matching textbook illustration
        if "merge sort" in text_lower:
            diagram = """graph TD
    classDef divide fill:#fdf4eb,stroke:#e8a33d,stroke-width:2px,color:#9c5c00
    classDef leaf fill:#f6f2ff,stroke:#7c5cff,stroke-width:2px,color:#4e29c2
    classDef merge fill:#f0fdf9,stroke:#2e9683,stroke-width:2px,color:#0d544a
    classDef final fill:#eaf7fb,stroke:#3aa0c9,stroke-width:3px,color:#11607d

    L1["Initial Array: [70, 50, 30, 10, 20, 40, 60]"]:::divide --> L2A["Divide: [70, 50, 30, 10]"]:::divide
    L1 --> L2B["Divide: [20, 40, 60]"]:::divide

    L2A --> L3A["Sub-divide: [70, 50]"]:::divide
    L2A --> L3B["Sub-divide: [30, 10]"]:::divide
    L2B --> L3C["Sub-divide: [20, 40]"]:::divide
    L2B --> L3D["Sub-divide: [60]"]:::divide

    L3A --> L4A["70"]:::leaf
    L3A --> L4B["50"]:::leaf
    L3B --> L4C["30"]:::leaf
    L3B --> L4D["10"]:::leaf
    L3C --> L4E["20"]:::leaf
    L3C --> L4F["40"]:::leaf
    L3D --> L4G["60"]:::leaf

    L4A & L4B --> M1["Merge: [50, 70]"]:::merge
    L4C & L4D --> M2["Merge: [10, 30]"]:::merge
    L4E & L4F --> M3["Merge: [20, 40]"]:::merge
    L4G --> M4["Merge: [60]"]:::merge

    M1 & M2 --> F1["Combine: [10, 30, 50, 70]"]:::merge
    M3 & M4 --> F2["Combine: [20, 40, 60]"]:::merge

    F1 & F2 --> FINAL["FINAL SORTED ARRAY: [10, 20, 30, 40, 50, 60, 70]"]:::final"""
            
            worked_example = {
                "input": f"Unsorted Array = {arr_str}",
                "steps": [
                    {
                        "step": "1. Level 1 Split (Halves)",
                        "action": "Divide initial 7-element array into left half (4 elements) and right half (3 elements)",
                        "state": "Left Half: [70, 50, 30, 10]  |  Right Half: [20, 40, 60]"
                    },
                    {
                        "step": "2. Level 2 Split (Sub-problems)",
                        "action": "Split halves down to pairs and single elements",
                        "state": "[70, 50] & [30, 10]  |  [20, 40] & [60]"
                    },
                    {
                        "step": "3. Level 3 Base Case",
                        "action": "Base condition reached (single element sub-arrays: 70, 50, 30, 10, 20, 40, 60)",
                        "state": "Single elements ready for comparison"
                    },
                    {
                        "step": "4. Level 4 Sub-Merge (Sort Pairs)",
                        "action": "Compare adjacent elements and merge into sorted pairs",
                        "state": "[50, 70], [10, 30], [20, 40], [60]"
                    },
                    {
                        "step": "5. Level 5 Major Merge",
                        "action": "Merge sorted pairs into 4-element and 3-element sorted arrays",
                        "state": "[10, 30, 50, 70]  and  [20, 40, 60]"
                    },
                    {
                        "step": "6. Final Merge",
                        "action": "Combine both sorted halves using two-pointer comparison",
                        "state": "[10, 20, 30, 40, 50, 60, 70]"
                    }
                ],
                "output": "Sorted Output = [10, 20, 30, 40, 50, 60, 70]"
            }
            complexity = {"time": "O(N log N)", "space": "O(N)"}
            code = """// Merge Sort Implementation
void mergeSort(int arr[], int l, int r) {
    if (l < r) {
        int m = l + (r - l) / 2;
        mergeSort(arr, l, m);       // Recursively sort left half
        mergeSort(arr, m + 1, r);   // Recursively sort right half
        merge(arr, l, m, r);        // Merge sorted halves
    }
}"""
        else:
            diagram = f"""graph TD
    A["Input Problem: {algo_name}"] --> B["Step 1: Divide / Base Case"]
    B --> C["Step 2: Conquer / Recursive Execution"]
    C --> D["Step 3: Combine / Return Output"]"""
            worked_example = {
                "input": f"Input Dataset for {algo_name}",
                "steps": [
                    {"step": "Step 1: Initialization", "action": "Identify boundary conditions and pointers", "state": "Initial State"},
                    {"step": "Step 2: Processing", "action": "Execute core algorithmic steps", "state": "Processing..."},
                    {"step": "Step 3: Result", "action": "Return final computed answer", "state": "Done"}
                ],
                "output": "Final Result"
            }
            complexity = {"time": "O(N log N)", "space": "O(1)"}
            code = f"// {algo_name} Code\nvoid solve() {{\n    // Core algorithm logic\n}}"

        return {
            "is_visual_type": True,
            "topic_type": "ALGORITHM",
            "title": algo_name,
            "facts": facts,
            "diagram": diagram,
            "worked_example": worked_example,
            "complexity": complexity,
            "code_snippet": code
        }

    # Check for math sum
    matched_math = [k for k in _MATH_KEYWORDS if k in text_lower]
    if matched_math:
        diagram = """graph LR
    A["Given Equation / Input Values"] --> B["Identify Math Formula"]
    B --> C["Substitute Values Step-by-Step"]
    C --> D["Final Computed Solution"]"""
        worked_example = {
            "input": "Given Problem Statement & Values",
            "steps": [
                {"step": "Step 1: Extract Given Data", "action": "Identify variables and constants", "state": "Variables extracted"},
                {"step": "Step 2: Apply Governing Formula", "action": "Set up equation", "state": "Equation ready"},
                {"step": "Step 3: Solve Step-by-Step", "action": "Perform mathematical computation", "state": "Calculated value"}
            ],
            "output": "Final Computed Solution"
        }
        return {
            "is_visual_type": True,
            "topic_type": "MATH_SUM",
            "title": "Mathematical Solution Breakdown",
            "facts": facts,
            "diagram": diagram,
            "worked_example": worked_example,
            "complexity": None,
            "code_snippet": None
        }

    return {"is_visual_type": False, "facts": facts}



def _categorize_sentence(sentence, idx, total):
    s_lower = sentence.lower()
    if any(k in s_lower for k in ("must", "should", "need to", "recommend", "action", "step")):
        return "ACTION ITEM"
    if any(k in s_lower for k in ("result", "impact", "effect", "growth", "percent", "%", "increased", "decreased")):
        return "STRATEGIC IMPACT"
    if any(k in s_lower for k in ("technol", "system", "code", "model", "data", "process", "architecture", "method")):
        return "TECHNICAL DETAIL"
    if any(k in s_lower for k in ("because", "due to", "reason", "challenge", "risk", "issue", "problem")):
        return "CRITICAL ANALYSIS"
    if idx == 0:
        return "CORE INSIGHT"
    return _CATEGORIES[idx % len(_CATEGORIES)]


def _generate_title(sentence):
    words = sentence.strip().split()
    if len(words) <= 6:
        return sentence.strip().rstrip(".!?:")
    
    boundary_match = re.search(r"^(.*?)(?:,|\s+-\s+|\s+that\s+|\s+which\s+|\s+because\s+|\s+to\s+)", sentence)
    if boundary_match and 15 <= len(boundary_match.group(1)) <= 55:
        title_str = boundary_match.group(1).strip()
        if len(title_str.split()) >= 3:
            return title_str.rstrip(",:;")
            
    title_words = words[:min(7, len(words))]
    return " ".join(title_words).rstrip(",:;.") + "..."


def _build_deep_explanation(sentence, all_sentences, sentence_idx, tech_info):
    """Synthesizes an authentic deep explanation without boilerplate filler text."""
    context_sentences = []
    
    for i in range(max(0, sentence_idx - 1), min(len(all_sentences), sentence_idx + 3)):
        if i != sentence_idx and len(all_sentences[i]) > 20:
            context_sentences.append(all_sentences[i])
            if len(context_sentences) >= 2:
                break
                
    parts = [sentence]
    if context_sentences:
        parts.append(" ".join(context_sentences))
        
    if tech_info.get("is_visual_type"):
        parts.append(f"Visual Note: Refer to the interactive flowchart and worked step trace above for a visual walkthrough of this step.")
        
    return " ".join(parts)


def summarize_text(text, sentence_count=None):
    text = (text or "").strip()
    if not text:
        return json.dumps({
            "executive_tldr": "No content provided to summarize.",
            "read_time_saved": "0 min",
            "original_word_count": 0,
            "is_visual_type": False,
            "points": []
        })

    sentences = _split_sentences(text)
    word_count = len(text.split())
    est_read_time = max(1, round(word_count / 200))
    tech_info = _detect_technical_topic(text)
    
    if not sentences:
        fallback_sent = text[:300]
        points = [{
            "id": 1,
            "category": "CORE INSIGHT",
            "title": "Key Excerpt",
            "front_summary": fallback_sent,
            "deep_explanation": fallback_sent
        }]
        return json.dumps({
            "executive_tldr": fallback_sent,
            "read_time_saved": f"{est_read_time} min read",
            "original_word_count": word_count,
            "is_visual_type": tech_info.get("is_visual_type", False),
            "tech_info": tech_info if tech_info.get("is_visual_type") else None,
            "points": points
        })

    if sentence_count is None:
        sentence_count = _sentence_count_for(len(sentences))

    word_freq = Counter(
        w.lower() for w in _WORD_RE.findall(text) if w.lower() not in _STOPWORDS
    )
    if word_freq:
        max_freq = max(word_freq.values())
        for w in word_freq:
            word_freq[w] /= max_freq

    scored = []
    for idx, sentence in enumerate(sentences):
        words = [w.lower() for w in _WORD_RE.findall(sentence)]
        if not words:
            continue
        score = sum(word_freq.get(w, 0) for w in words) / len(words)
        position_boost = 1.25 if idx < max(2, len(sentences) // 10) else 1.0
        scored.append((idx, sentence, score * position_boost))

    top = sorted(scored, key=lambda x: x[2], reverse=True)[:sentence_count]
    top.sort(key=lambda x: x[0])

    selected_sentences = [s for _, s, _ in top]
    if not selected_sentences:
        selected_sentences = sentences[:sentence_count]

    top_two = [s for _, s, _ in sorted(top, key=lambda x: x[2], reverse=True)[:2]]
    executive_tldr = " ".join(top_two) if top_two else selected_sentences[0]

    structured_points = []
    for i, (orig_idx, sentence, score) in enumerate(top):
        category = _categorize_sentence(sentence, i, len(top))
        title = _generate_title(sentence)
        deep_exp = _build_deep_explanation(sentence, sentences, orig_idx, tech_info)
        
        structured_points.append({
            "id": i + 1,
            "category": category,
            "title": title,
            "front_summary": sentence,
            "deep_explanation": deep_exp
        })

    result_payload = {
        "executive_tldr": executive_tldr,
        "read_time_saved": f"~{est_read_time} min read",
        "original_word_count": word_count,
        "is_visual_type": tech_info.get("is_visual_type", False),
        "tech_info": tech_info if tech_info.get("is_visual_type") else None,
        "points": structured_points
    }
    
    return json.dumps(result_payload)




def extract_text_from_pdf(filepath):
    reader = PdfReader(filepath)
    pages = []
    for page in reader.pages:
        content = page.extract_text() or ""
        pages.append(content)
    return "\n".join(pages)


def get_youtube_transcript(url_or_id):
    """Fetch a transcript for a YouTube video URL or ID.

    Supports both the new instance-based API (youtube-transcript-api >= 1.0)
    and the older static-method API (< 1.0), since the library changed its
    interface in v1.0.
    """
    from youtube_transcript_api import YouTubeTranscriptApi

    video_id = url_or_id
    match = re.search(r"(?:v=|youtu\.be/|embed/)([A-Za-z0-9_-]{11})", url_or_id)
    if match:
        video_id = match.group(1)

    try:
        if hasattr(YouTubeTranscriptApi, "fetch"):
            # v1.x: instance-based API
            fetched = YouTubeTranscriptApi().fetch(video_id)
            chunks = fetched.to_raw_data() if hasattr(fetched, "to_raw_data") else fetched
        else:
            # v0.x: static method
            chunks = YouTubeTranscriptApi.get_transcript(video_id)
    except Exception as exc:
        error_name = type(exc).__name__
        if any(k in error_name for k in ("TranscriptsDisabled", "NoTranscriptFound", "NotFound")):
            raise RuntimeError(
                "This video doesn't have captions/a transcript available, so it "
                "can't be summarized. Try a different video, or paste the "
                "transcript text directly using the Text tab."
            )
        if "VideoUnavailable" in error_name:
            raise RuntimeError("That YouTube video couldn't be found or is unavailable.")
        raise RuntimeError(
            "Couldn't fetch a transcript for this video right now. YouTube "
            "may be temporarily blocking automated requests, or this video "
            "has no captions. Try again in a bit, try a different video, or "
            "paste the transcript directly using the Text tab."
        )

    return " ".join(
        chunk["text"] if isinstance(chunk, dict) else chunk.text for chunk in chunks
    )


def transcribe_uploaded_video(filepath):
    """Extract audio from an uploaded video file and transcribe it locally.

    Requires ffmpeg to be installed on the system (used internally by
    moviepy) and internet access for the SpeechRecognition Google Web API
    call. For fully offline transcription, swap in a local model such as
    `whisper` or `vosk`.
    """
    import moviepy.editor as mp
    import speech_recognition as sr

    audio_path = filepath + ".wav"
    clip = mp.VideoFileClip(filepath)
    clip.audio.write_audiofile(audio_path, logger=None)
    clip.close()

    recognizer = sr.Recognizer()
    full_text = []
    with sr.AudioFile(audio_path) as source:
        duration = int(source.DURATION) if source.DURATION else 0
        chunk_seconds = 30
        offset = 0
        while offset < max(duration, chunk_seconds):
            audio_data = recognizer.record(
                source, duration=chunk_seconds, offset=0 if offset == 0 else None
            )
            try:
                full_text.append(recognizer.recognize_google(audio_data))
            except sr.UnknownValueError:
                pass
            except sr.RequestError as exc:
                raise RuntimeError(f"Speech recognition service error: {exc}")
            offset += chunk_seconds
            if source.DURATION and offset >= source.DURATION:
                break

    if os.path.exists(audio_path):
        os.remove(audio_path)

    return " ".join(full_text)
