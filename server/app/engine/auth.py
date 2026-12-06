"""Cryptographic password hashing (scrypt) and HMAC-signed session management."""

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os
import re
import secrets
from typing import Dict, Optional, Tuple

from app.schemas import AuthSessionResponse, AuthUser, LoginRequest, SignUpRequest

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_SESSION_TTL_HOURS = 24
_SIGNING_SECRET = os.environ.get("TBO_AUTH_SECRET", "tbo-forward-dev-signing-key-2026").encode("utf-8")

# In-memory user & session stores
_USERS_BY_EMAIL: Dict[str, dict] = {}
_ACTIVE_SESSIONS: Dict[str, dict] = {}


def _hash_password(password: str, salt: Optional[bytes] = None) -> str:
    salt_bytes = salt if salt is not None else secrets.token_bytes(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt_bytes,
        n=16384,
        r=8,
        p=1,
        dklen=32,
    )
    return f"{base64.urlsafe_b64encode(salt_bytes).decode()}:{base64.urlsafe_b64encode(derived).decode()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_b64, dk_b64 = stored_hash.split(":", 1)
        salt_bytes = base64.urlsafe_b64decode(salt_b64.encode())
        expected_dk = base64.urlsafe_b64decode(dk_b64.encode())
        actual_dk = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt_bytes,
            n=16384,
            r=8,
            p=1,
            dklen=32,
        )
        return hmac.compare_digest(actual_dk, expected_dk)
    except Exception:
        return False


def _sign_token(payload: dict) -> str:
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    body = base64.urlsafe_b64encode(raw).decode().rstrip("=")
    sig = hmac.new(_SIGNING_SECRET, body.encode("utf-8"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode().rstrip("=")
    return f"{body}.{sig_b64}"


def _verify_signed_token(token: str) -> Optional[dict]:
    try:
        body, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(_SIGNING_SECRET, body.encode("utf-8"), hashlib.sha256).digest()
        expected_b64 = base64.urlsafe_b64encode(expected_sig).decode().rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_b64):
            return None
        padded = body + "=" * (-len(body) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(datetime.now(timezone.utc).timestamp()):
            return None
        return payload
    except Exception:
        return None


def _seed_demo_user() -> None:
    if "ops@tboforward.com" in _USERS_BY_EMAIL:
        return
    _USERS_BY_EMAIL["ops@tboforward.com"] = {
        "user_id": "usr_tbo_demo",
        "full_name": "Aarav Mehta",
        "email": "ops@tboforward.com",
        "organization": "TBO Global Procurement",
        "role": "PROCUREMENT_LEAD",
        "password_hash": _hash_password("TboForward#2026"),
    }


_seed_demo_user()


def _create_session(user_record: dict) -> AuthSessionResponse:
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=_SESSION_TTL_HOURS)
    jti = secrets.token_urlsafe(16)
    payload = {
        "jti": jti,
        "sub": user_record["user_id"],
        "email": user_record["email"],
        "iat": int(now.timestamp()),
        "exp": int(expires.timestamp()),
    }
    token = _sign_token(payload)
    user = AuthUser(
        user_id=user_record["user_id"],
        full_name=user_record["full_name"],
        email=user_record["email"],
        organization=user_record["organization"],
        role=user_record["role"],
    )
    _ACTIVE_SESSIONS[jti] = {
        "user": user,
        "expires_at": expires.isoformat(),
    }
    return AuthSessionResponse(
        token=token,
        expires_at=expires.isoformat(),
        user=user,
    )


def register_user(req: SignUpRequest) -> AuthSessionResponse:
    email = req.email.strip().lower()
    if not _EMAIL_RE.match(email):
        raise ValueError("Please enter a valid work email address.")
    if not re.search(r"[A-Za-z]", req.password) or not re.search(r"\d", req.password):
        raise ValueError("Password must include at least one letter and one number.")
    if email in _USERS_BY_EMAIL:
        raise ValueError("An account with this email already exists. Please sign in.")

    user_record = {
        "user_id": f"usr_{secrets.token_hex(6)}",
        "full_name": req.full_name.strip(),
        "email": email,
        "organization": req.organization.strip() or "TBO Partner Desk",
        "role": "PROCUREMENT_LEAD",
        "password_hash": _hash_password(req.password),
    }
    _USERS_BY_EMAIL[email] = user_record
    return _create_session(user_record)


def authenticate_user(req: LoginRequest) -> AuthSessionResponse:
    email = req.email.strip().lower()
    user_record = _USERS_BY_EMAIL.get(email)
    if user_record is None or not _verify_password(req.password, user_record["password_hash"]):
        raise ValueError("Invalid email or password.")
    return _create_session(user_record)


def validate_session_token(token: str) -> Optional[Tuple[AuthUser, str]]:
    payload = _verify_signed_token(token)
    if payload is None:
        return None
    jti = payload.get("jti")
    if not isinstance(jti, str):
        return None
    session = _ACTIVE_SESSIONS.get(jti)
    if session is None:
        return None
    return session["user"], session["expires_at"]


def revoke_session_token(token: str) -> bool:
    payload = _verify_signed_token(token)
    if payload is None:
        return False
    jti = payload.get("jti")
    if isinstance(jti, str) and jti in _ACTIVE_SESSIONS:
        del _ACTIVE_SESSIONS[jti]
        return True
    return False
