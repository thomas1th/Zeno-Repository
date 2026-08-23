"""
api/feedback.py — Zeno PWA feedback endpoint (Vercel Python Function)
====================================================================
Endpoint     {rating, comment, locale, platform, page}    
      public.feedback   Supabase     REST  
(    api/search.py — requests   supabase-py).

Environment variables   ( search.py):
  SUPABASE_URL, SUPABASE_SERVICE_KEY
"""

from __future__ import annotations

import os

import requests
from flask import Flask, jsonify, request

app = Flask(__name__)
app.url_map.strict_slashes = False

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")

MAX_COMMENT_LEN = 1000
SUPABASE_TIMEOUT_S = 15


def supabase_headers() -> dict:
    return {
        "apikey": SUPABASE_SERVICE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }


@app.route("/", methods=["POST", "OPTIONS"])
@app.route("/api/feedback", methods=["POST", "OPTIONS"])
def main():
    if request.method == "OPTIONS":
        return jsonify({}), 204

    if not SUPABASE_URL or not SUPABASE_SERVICE_KEY:
        return jsonify({"error": "Server misconfigured — missing SUPABASE_URL/SUPABASE_SERVICE_KEY"}), 500

    data = request.get_json(silent=True) or {}

    rating = data.get("rating")
    try:
        rating = int(rating)
    except (TypeError, ValueError):
        return jsonify({"error": "rating لازم يكون رقم من 1 لـ 5"}), 400
    if rating < 1 or rating > 5:
        return jsonify({"error": "rating لازم يكون بين 1 و 5"}), 400

    comment = (data.get("comment") or "").strip()[:MAX_COMMENT_LEN]
    locale = (data.get("locale") or "")[:10]
    platform = (data.get("platform") or "")[:20]
    page = (data.get("page") or "")[:50]
    user_agent = (request.headers.get("User-Agent") or "")[:300]

    payload = {
        "rating": rating,
        "comment": comment or None,
        "locale": locale or None,
        "platform": platform or None,
        "page": page or None,
        "user_agent": user_agent or None,
    }

    try:
        r = requests.post(
            f"{SUPABASE_URL}/rest/v1/feedback",
            headers=supabase_headers(),
            json=payload,
            timeout=SUPABASE_TIMEOUT_S,
        )
        r.raise_for_status()
    except requests.RequestException as e:
        return jsonify({"error": f"تعذر حفظ الفيدباك: {e}"}), 502

    return jsonify({"ok": True}), 201
