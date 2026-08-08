import re
import secrets
from datetime import datetime, timedelta

from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity

from extensions import db
from models import User, PasswordReset

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not full_name or not email or not password:
        return jsonify({"error": "full_name, email and password are required"}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Enter a valid email address"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists"}), 409

    user = User(full_name=full_name, email=email)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()

    token = create_access_token(identity=str(user.id))
    return jsonify({"token": token, "user": user.to_dict()}), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password"}), 401

    token = create_access_token(identity=str(user.id))
    return jsonify({"token": token, "user": user.to_dict()}), 200


@auth_bp.get("/me")
@jwt_required()
def me():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404
    return jsonify({"user": user.to_dict()}), 200


@auth_bp.patch("/me")
@jwt_required()
def update_profile():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}
    full_name = (data.get("full_name") or "").strip()
    email = (data.get("email") or "").strip().lower()

    if full_name:
        user.full_name = full_name

    if email:
        if not EMAIL_RE.match(email):
            return jsonify({"error": "Enter a valid email address"}), 400
        existing = User.query.filter_by(email=email).first()
        if existing and existing.id != user.id:
            return jsonify({"error": "Email already in use"}), 409
        user.email = email

    db.session.commit()
    return jsonify({"user": user.to_dict()}), 200


@auth_bp.post("/change-password")
@jwt_required()
def change_password():
    user_id = get_jwt_identity()
    user = User.query.get(user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}
    current = data.get("current_password") or ""
    new = data.get("new_password") or ""

    if not user.check_password(current):
        return jsonify({"error": "Current password is incorrect"}), 401
    if len(new) < 6:
        return jsonify({"error": "New password must be at least 6 characters"}), 400

    user.set_password(new)
    db.session.commit()
    return jsonify({"message": "Password updated"}), 200


@auth_bp.post("/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    if not email or not EMAIL_RE.match(email):
        return jsonify({"error": "Enter a valid email address"}), 400

    user = User.query.filter_by(email=email).first()
    if not user:
        # Do not reveal whether the email exists
        return jsonify({"message": "If an account exists, a reset token was generated"}), 200

    # remove old tokens for this user
    PasswordReset.query.filter_by(user_id=user.id).delete()

    token = secrets.token_urlsafe(32)
    pr = PasswordReset(user_id=user.id, token=token)
    db.session.add(pr)
    db.session.commit()

    # NOTE: In production, send `token` to the user's email with a reset link.
    # For development, return the token so testers can use it.
    return jsonify({"message": "Reset token created", "token": token}), 200


@auth_bp.post("/reset-password")
def reset_password():
    data = request.get_json(silent=True) or {}
    token = data.get("token") or ""
    new = data.get("new_password") or ""

    if not token or not new:
        return jsonify({"error": "token and new_password are required"}), 400
    pr = PasswordReset.query.filter_by(token=token).first()
    if not pr or pr.is_expired(hours=1):
        return jsonify({"error": "Invalid or expired token"}), 400

    user = User.query.get(pr.user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    if len(new) < 6:
        return jsonify({"error": "New password must be at least 6 characters"}), 400

    user.set_password(new)
    # delete all tokens for this user
    PasswordReset.query.filter_by(user_id=user.id).delete()
    db.session.commit()

    return jsonify({"message": "Password has been reset"}), 200
