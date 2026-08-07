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


def summarize_text(text, sentence_count=None):
    text = (text or "").strip()
    if not text:
        return ""

    sentences = _split_sentences(text)
    if not sentences:
        return text[:500]

    if sentence_count is None:
        sentence_count = _sentence_count_for(len(sentences))

    if len(sentences) <= sentence_count:
        return "\n".join(f"• {s}" for s in sentences)

    # Score each word by frequency (excluding stopwords), then score each
    # sentence by the sum of its words' scores, normalized by length so
    # long sentences don't win purely on word count.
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
        # Small boost for early sentences - openings tend to carry the
        # main point in articles, reports, and transcripts.
        position_boost = 1.15 if idx < max(2, len(sentences) // 10) else 1.0
        scored.append((idx, sentence, score * position_boost))

    top = sorted(scored, key=lambda x: x[2], reverse=True)[:sentence_count]
    top.sort(key=lambda x: x[0])  # restore original reading order

    # Return as bullet points (one sentence per line) rather than one dense
    # paragraph - easier to scan, especially for longer PDFs/videos.
    bullets = [s for _, s, _ in top]
    return "\n".join(f"• {b}" for b in bullets) if bullets else "\n".join(
        f"• {s}" for s in sentences[:sentence_count]
    )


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
