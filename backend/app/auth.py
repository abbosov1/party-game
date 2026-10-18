import os
import time
import jwt
import hashlib
import secrets
from typing import Optional, Dict, Any, Tuple
from google.oauth2 import id_token
from google.auth.transport import requests
import httpx

JWT_SECRET = os.getenv("JWT_SECRET", "party-game-secret-jwt-key-2026-campus")
JWT_ALGORITHM = "HS256"

ACCESS_TOKEN_EXPIRE_SECONDS = 86400 * 7     # 7 days
REFRESH_TOKEN_EXPIRE_SECONDS = 86400 * 30   # 30 days

def hash_password(password: str, salt: Optional[str] = None) -> Tuple[str, str]:
    """
    Hashes a password using PBKDF2-HMAC-SHA256 with a unique salt.
    """
    if not salt:
        salt = secrets.token_hex(16)
    pwd_hash = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000).hex()
    return pwd_hash, salt

def verify_password(password: str, password_hash: str, salt: str) -> bool:
    """
    Verifies a plaintext password against the stored password hash.
    """
    if not password or not password_hash or not salt:
        return False
    computed_hash, _ = hash_password(password, salt)
    return secrets.compare_digest(computed_hash, password_hash)

def create_tokens(user_id: str, username: str) -> Dict[str, str]:
    """
    Generates both access and refresh JWT tokens for a user session.
    """
    now = int(time.time())
    access_payload = {
        "sub": user_id,
        "username": username,
        "type": "access",
        "iat": now,
        "exp": now + ACCESS_TOKEN_EXPIRE_SECONDS,
    }
    refresh_payload = {
        "sub": user_id,
        "username": username,
        "type": "refresh",
        "iat": now,
        "exp": now + REFRESH_TOKEN_EXPIRE_SECONDS,
    }
    access_token = jwt.encode(access_payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    refresh_token = jwt.encode(refresh_payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token": access_token,  # Backward compatibility
    }

def create_access_token(user_id: str, email: str = "", expires_delta_seconds: int = ACCESS_TOKEN_EXPIRE_SECONDS) -> str:
    """
    Creates an access token (backward compatibility helper).
    """
    now = int(time.time())
    payload = {
        "sub": user_id,
        "email": email,
        "type": "access",
        "iat": now,
        "exp": now + expires_delta_seconds,
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    """
    Decodes and validates a JWT token.
    """
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except Exception as e:
        print(f"JWT decode error: {e}")
        return None

def verify_google_id_token_sync(token: str, client_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    try:
        req = requests.Request()
        web_id = client_id or os.getenv("GOOGLE_WEB_CLIENT_ID") or ""
        audience = web_id if (web_id and not web_id.startswith("YOUR_")) else None
        id_info = id_token.verify_oauth2_token(token, req, audience=audience)
        return {
            "google_id": id_info.get("sub"),
            "email": id_info.get("email"),
            "name": id_info.get("name", ""),
            "picture": id_info.get("picture", ""),
            "sub": id_info.get("sub"),
        }
    except Exception:
        return None

async def verify_google_token(token: str) -> Optional[Dict[str, Any]]:
    verified = verify_google_id_token_sync(token)
    if verified:
        return verified
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            # 1. Try tokeninfo as id_token
            res = await client.get(f"https://oauth2.googleapis.com/tokeninfo?id_token={token}")
            if res.status_code == 200:
                data = res.json()
                return {
                    "google_id": data.get("sub"),
                    "email": data.get("email"),
                    "name": data.get("name", ""),
                    "picture": data.get("picture", ""),
                    "sub": data.get("sub"),
                }

            # 2. Try tokeninfo as access_token
            res2 = await client.get(f"https://oauth2.googleapis.com/tokeninfo?access_token={token}")
            if res2.status_code == 200:
                data2 = res2.json()
                # If access_token has email, retrieve userinfo for full profile
                userinfo_res = await client.get("https://www.googleapis.com/oauth2/v3/userinfo", headers={"Authorization": f"Bearer {token}"})
                userinfo = userinfo_res.json() if userinfo_res.status_code == 200 else {}
                return {
                    "google_id": userinfo.get("sub") or data2.get("sub") or data2.get("user_id"),
                    "email": userinfo.get("email") or data2.get("email"),
                    "name": userinfo.get("name", ""),
                    "picture": userinfo.get("picture", ""),
                    "sub": userinfo.get("sub") or data2.get("sub"),
                }
    except Exception:
        pass
    return None
