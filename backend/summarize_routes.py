import os
import uuid

from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import jwt_required, get_jwt_identity
from werkzeug.utils import secure_filename

from extensions import db
from models import Summary
import summarizer as summ

summarize_bp = Blueprint("summarize", __name__, url_prefix="/api/summarize")


def _allowed(filename, allowed_exts):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in allowed_exts


def _save_summary(user_id, source_type, title, original_length, summary_text):
    record = Summary(
        user_id=user_id,
        source_type=source_type,
        title=title[:255],
        original_length=original_length,
        summary_text=summary_text,
    )
    db.session.add(record)
    db.session.commit()
    return record


@summarize_bp.post("/text")
@jwt_required()
def summarize_text_route():
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    title = (data.get("title") or "Pasted text").strip()

    if not text:
        return jsonify({"error": "text is required"}), 400
    if len(text) < 40:
        return jsonify({"error": "Please provide a bit more text to summarize"}), 400

    result = summ.summarize_text(text)
    record = _save_summary(get_jwt_identity(), "text", title, len(text), result)
    return jsonify({"summary": record.to_dict()}), 200


@summarize_bp.post("/pdf")
@jwt_required()
def summarize_pdf_route():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    file = request.files["file"]
    if file.filename == "" or not _allowed(
        file.filename, current_app.config["ALLOWED_PDF_EXTENSIONS"]
    ):
        return jsonify({"error": "Please upload a valid .pdf file"}), 400

    os.makedirs(current_app.config["UPLOAD_FOLDER"], exist_ok=True)
    filename = f"{uuid.uuid4().hex}_{secure_filename(file.filename)}"
    filepath = os.path.join(current_app.config["UPLOAD_FOLDER"], filename)
    file.save(filepath)

    try:
        text = summ.extract_text_from_pdf(filepath)
        if not text.strip():
            return jsonify(
                {"error": "Couldn't extract text from this PDF (it may be scanned images)"}
            ), 422
        result = summ.summarize_text(text)
    except Exception as exc:
        return jsonify({"error": f"Failed to process PDF: {exc}"}), 500
    finally:
        if os.path.exists(filepath):
            os.remove(filepath)

    record = _save_summary(
        get_jwt_identity(), "pdf", file.filename, len(text), result
    )
    return jsonify({"summary": record.to_dict()}), 200


@summarize_bp.post("/video")
@jwt_required()
def summarize_video_route():
    """Accepts EITHER a JSON body with a youtube_url OR a multipart file upload."""
    youtube_url = None
    if request.is_json:
        youtube_url = (request.get_json(silent=True) or {}).get("youtube_url")

    try:
        if youtube_url:
            text = summ.get_youtube_transcript(youtube_url)
            title = youtube_url
            source_type = "video"
        elif "file" in request.files:
            file = request.files["file"]
            if file.filename == "" or not _allowed(
                file.filename, current_app.config["ALLOWED_VIDEO_EXTENSIONS"]
            ):
                return jsonify({"error": "Please upload a valid video file"}), 400

            os.makedirs(current_app.config["UPLOAD_FOLDER"], exist_ok=True)
            filename = f"{uuid.uuid4().hex}_{secure_filename(file.filename)}"
            filepath = os.path.join(current_app.config["UPLOAD_FOLDER"], filename)
            file.save(filepath)
            try:
                text = summ.transcribe_uploaded_video(filepath)
            finally:
                if os.path.exists(filepath):
                    os.remove(filepath)
            title = file.filename
            source_type = "video"
        else:
            return jsonify(
                {"error": "Provide a youtube_url in JSON or a video file upload"}
            ), 400

        if not text.strip():
            return jsonify({"error": "Couldn't extract a transcript from this video"}), 422

        result = summ.summarize_text(text)
    except Exception as exc:
        return jsonify({"error": f"Failed to process video: {exc}"}), 500

    record = _save_summary(
        get_jwt_identity(), source_type, title, len(text), result
    )
    return jsonify({"summary": record.to_dict()}), 200


@summarize_bp.get("/history")
@jwt_required()
def history():
    user_id = get_jwt_identity()
    records = (
        Summary.query.filter_by(user_id=user_id)
        .order_by(Summary.created_at.desc())
        .limit(50)
        .all()
    )
    return jsonify({"history": [r.to_dict() for r in records]}), 200


@summarize_bp.delete("/history/<int:summary_id>")
@jwt_required()
def delete_history_item(summary_id):
    user_id = get_jwt_identity()
    record = Summary.query.filter_by(id=summary_id, user_id=user_id).first()
    if not record:
        return jsonify({"error": "Not found"}), 404
    db.session.delete(record)
    db.session.commit()
    return jsonify({"ok": True}), 200
