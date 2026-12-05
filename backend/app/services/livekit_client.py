from contextlib import asynccontextmanager
from typing import AsyncIterator

from livekit import api

from app.config import get_settings


def _normalize_http_url(url: str) -> str:
    """Convert ws:// or wss:// URLs to http:// or https:// for Server API calls."""
    if url.startswith("wss://"):
        return "https://" + url[len("wss://"):]
    if url.startswith("ws://"):
        return "http://" + url[len("ws://"):]
    return url


@asynccontextmanager
async def get_livekit_api() -> AsyncIterator[api.LiveKitAPI]:
    """Yield an initialized LiveKitAPI client and ensure it closes cleanly."""
    settings = get_settings()
    if not settings.livekit_api_key or not settings.livekit_api_secret:
        raise ValueError("LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set in .env")

    lk = api.LiveKitAPI(
        url=_normalize_http_url(settings.livekit_url),
        api_key=settings.livekit_api_key,
        api_secret=settings.livekit_api_secret,
    )
    try:
        yield lk
    finally:
        await lk.aclose()


async def check_livekit_health() -> dict:
    """Verify connectivity to LiveKit Server (rooms) and LiveKit SIP (trunks/rules)."""
    settings = get_settings()
    result: dict = {
        "url": settings.livekit_url,
        "server": {"status": "error", "active_rooms": 0, "error": None},
        "sip": {"status": "error", "inbound_trunks": 0, "dispatch_rules": 0, "error": None},
    }

    try:
        async with get_livekit_api() as lk:
            rooms_resp = await lk.room.list_rooms(api.ListRoomsRequest())
            result["server"] = {
                "status": "ok",
                "active_rooms": len(rooms_resp.rooms),
                "error": None,
            }

            try:
                trunks_resp = await lk.sip.list_sip_inbound_trunk(
                    api.ListSIPInboundTrunkRequest()
                )
                rules_resp = await lk.sip.list_sip_dispatch_rule(
                    api.ListSIPDispatchRuleRequest()
                )
                result["sip"] = {
                    "status": "ok",
                    "inbound_trunks": len(trunks_resp.items),
                    "dispatch_rules": len(rules_resp.items),
                    "error": None,
                }
            except Exception as exc:
                result["sip"]["error"] = str(exc)
    except Exception as exc:
        result["server"]["error"] = str(exc)
        result["sip"]["error"] = str(exc)

    return result
