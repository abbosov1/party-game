import httpx
from typing import Optional, Dict, Any

async def verify_google_token(token: str) -> Optional[Dict[str, Any]]:
    """
    Verifies a Google OAuth2 token (ID token or access token) with Google's servers.
    """
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            # First try as ID token
            res = await client.get(f"https://oauth2.googleapis.com/tokeninfo?id_token={token}")
            if res.status_code == 200:
                data = res.json()
                return {
                    "google_id": data.get("sub"),
                    "email": data.get("email"),
                    "name": data.get("name", ""),
                    "picture": data.get("picture", "")
                }

            # Next try as access token
            res2 = await client.get(
                "https://www.googleapis.com/oauth2/v3/userinfo",
                headers={"Authorization": f"Bearer {token}"}
            )
            if res2.status_code == 200:
                data = res2.json()
                return {
                    "google_id": data.get("sub"),
                    "email": data.get("email"),
                    "name": data.get("name", ""),
                    "picture": data.get("picture", "")
                }
    except Exception as e:
        print(f"Google token verification error: {e}")
    return None
