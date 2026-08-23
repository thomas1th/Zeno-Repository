"""
api/track.py — Zeno PWA install/engagement analytics endpoint (Vercel Python Function)
========================================================================================
Receives a small "install funnel" event from the frontend (src/lib/trackEvent.ts)
and writes one row into Supabase's public.app_events table. This is the data
source behind install/uninstall analytics — see ANALYTICS.md for how to read it.

Request body (JSON):
    {
      "device_id":    str   — anonymous per-device UUID, generated client-side
                              (src/lib/deviceId.ts), NOT tied to any account.
      "event_type":   str   — one of ALLOWED_EVENT_TYPES below.
      "platform":     str   — "ios" | "android" | "desktop"
      "locale":       str   — e.g. "en", "ar", "en-US"
      "display_mode": str   — "standalone" | "browser"
      "metadata":     dict  — optional small JSON object with extra event
                              context, e.g. {"source": "camera"} (max 10
                              keys, ~1KB serialized; dropped silently if
                              malformed/oversized, never rejects the event)
    }

Every field except device_id/event_type is optional and best-effort: this
endpoint never raises an error that would interrupt the user's experience,
it just silently drops malformed/oversized data (see validation below).

Env vars required: SUPABASE_URL, SUPABASE_SERVICE_KEY (same as api/search.py
and api/feedback.py).
"""

from __future__ import annotations

import json
import os
import re

import requests
from flask import Flask, jsonify, request

app = Flask(__name__)
app.url_map.strict_slashes = False

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")

SUPABASE_TIMEOUT_S = 15

# The five install-funnel stages + the daily "app still installed" heartbeat,
# plus the share events fired from ProductCard (single product), ShowdownView/
# SavedView (winner pick and full collections), and their respective landing
# pages (/go, /go/collection).
# See useSessionPing.ts for why "standalone_session" exists — there is no
# browser "uninstalled" event, so a missing daily ping is the closest usable
# signal for churn.
ALLOWED_EVENT_TYPES = {
    "install_prompt_available",   # browser offered the native install prompt
    "install_accepted",           # user tapped "Install" in the native prompt
    "install_dismissed",          # user dismissed the native prompt
    "installed",                  # browser's `appinstalled` event fired
    "manual_instructions_shown",  # no native prompt available (e.g. iOS) — showed manual steps instead
    "manual_install_confirmed",   # user tapped "Done, I installed it" at the end of the manual steps sheet
    "standalone_session",         # daily heartbeat from an already-installed app
    "share_native",                # user completed a share via the OS share sheet (ProductCard)
    "share_link_copied",           # OS share sheet unavailable — product link copied to clipboard instead
    "share_landing_view",          # a shared product link opened the /go interstitial
    "share_landing_install_click", # recipient tapped "Try the app" on the /go interstitial
    "share_landing_skip_click",    # recipient tapped "skip, just show me the product" on /go
    "share_winner_native",         # user shared a Showdown winner via the OS share sheet
    "share_winner_copied",         # OS share sheet unavailable — winner link copied to clipboard instead
    "share_collection_native",     # user shared a saved group/collection via the OS share sheet
    "share_collection_copied",     # OS share sheet unavailable — collection link copied to clipboard instead
    "collection_landing_view",     # a shared collection link opened the /go/collection interstitial
    "collection_landing_install_click", # recipient tapped "Try the app" on the /go/collection interstitial
    "collection_landing_item_click",    # recipient tapped an individual product inside a shared collection
    "camera_opened",               # user opened the camera to search (SourcePickerSheet / permission-guide retry)
    "gallery_selected",            # user chose "select from gallery" instead
    "search_performed",            # an image search completed successfully — metadata carries source/results_count/gender
    "active_ping",                 # heartbeat sent every ~60s while the app is in the foreground — used to estimate engaged time
}

# device_id is always a crypto.randomUUID() from the client (deviceId.ts).
# Rejecting anything that doesn't match that shape keeps junk/oversized
# values out of the table rather than trusting arbitrary client input.
DEVICE_ID_RE = re.compile(r"^[0-9a-fA-F-]{8,64}$")
ALLOWED_PLATFORMS = {"ios", "android", "desktop"}
ALLOWED_DISPLAY_MODES = {"standalone", "browser"}
LOCALE_RE = re.compile(r"^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})?$")

# metadata is optional free-form context (e.g. {"source": "camera"}). We
# don't validate its shape beyond "it's a JSON object under this size" —
# it's analytics-only, same fail-open philosophy as the rest of this file.
MAX_METADATA_JSON_BYTES = 1000
MAX_METADATA_KEYS = 10


def clean_metadata(value: object) -> dict | None:
    if not isinstance(value, dict) or not value:
        return None
    if len(value) > MAX_METADATA_KEYS:
        return None
    cleaned: dict[str, object] = {}
    for k, v in value.items():
        if not isinstance(k, str) or len(k) > 64:
            continue
        if isinstance(v, (str, int, float, bool)) or v is None:
            if isinstance(v, str) and len(v) > 200:
                v = v[:200]
            cleaned[k] = v
    if not cleaned:
        return None
    try:
        if len(json.dumps(cleaned)) > MAX_METADATA_JSON_BYTES:
            return None
    except (TypeError, ValueError):
        return None
    return cleaned


def supabase_headers() -> dict:
    return {
        "apikey": SUPABASE_SERVICE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }


def clean_enum(value: object, allowed: set[str]) -> str | None:
    """Return value if it's a non-empty string in `allowed`, else None."""
    if isinstance(value, str) and value in allowed:
        return value
    return None


def clean_locale(value: object) -> str | None:
    if isinstance(value, str) and LOCALE_RE.match(value):
        return value[:10]
    return None


@app.route("/", methods=["POST", "OPTIONS"])
@app.route("/api/track", methods=["POST", "OPTIONS"])
def main():
    if request.method == "OPTIONS":
        return jsonify({}), 204

    if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
        return jsonify({"error": "Server misconfigured — missing SUPABASE_URL/SUPABASE_SERVICE_KEY"}), 500

    data = request.get_json(silent=True) or {}

    device_id = (data.get("device_id") or "").strip()
    event_type = (data.get("event_type") or "").strip()

    if not DEVICE_ID_RE.match(device_id):
        return jsonify({"error": "device_id is missing or malformed"}), 400
    if event_type not in ALLOWED_EVENT_TYPES:
        return jsonify({"error": "event_type is not recognized"}), 400

    payload = {
        "device_id": device_id,
        "event_type": event_type,
        "platform": clean_enum(data.get("platform"), ALLOWED_PLATFORMS),
        "locale": clean_locale(data.get("locale")),
        "display_mode": clean_enum(data.get("display_mode"), ALLOWED_DISPLAY_MODES),
        "metadata": clean_metadata(data.get("metadata")),
    }

    try:
        r = requests.post(
            f"{SUPABASE_URL}/rest/v1/app_events",
            headers=supabase_headers(),
            json=payload,
            timeout=SUPABASE_TIMEOUT_S,
        )
        r.raise_for_status()
    except requests.RequestException as e:
        # This is stats-only tracking — a failure here must never surface
        # as an error to the user, so we log it and return 200 regardless.
        print(f"[api/track] Supabase insert failed: {e}")
        return jsonify({"ok": False, "error": str(e)}), 200

    return jsonify({"ok": True}), 201