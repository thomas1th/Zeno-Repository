"""
api/search.py — Zeno PWA search endpoint (Vercel Python Function)
====================================================================
    self-contained       zeno_hybrid_search.py،    
Flask endpoint   CLI،       Vercel Function.

 
  Stage 1 — candidate generation   search_products() RPC (pgvector HNSW)
  Stage 2 — color-aware rerank   CIEDE2000 (zeno_colorlib logic)

       Supabase     REST   (requests)  
مكتبة supabase-py،       dependencies     serverless.

Environment variables   (    Vercel dashboard → Settings
→ Environment Variables، git):
  SUPABASE_URL, SUPABASE_SERVICE_KEY
  HF_ENDPOINT_URL, HF_API_TOKEN, ZENO_API_SECRET
"""

from __future__ import annotations

import io
import itertools
import math
import os
from concurrent.futures import ThreadPoolExecutor, as_completed

import numpy as np
import requests
from flask import Flask, jsonify, request
from PIL import Image

app = Flask(__name__)
app.url_map.strict_slashes = False

# ── shared HTTP session ─────────────────────────────────────────────
# قبل كده كل نداء لـ requests.post/get كان بيفتح اتصال TCP/TLS جديد مع
# Supabase أو HF من الصفر. لما بنبعت أكتر من طلب لنفس الـ host في نفس
# invocation (زي 4 استعلامات Supabase لكل جنس، أو استدعاء HF مرتين)،
# استخدام Session واحدة بيخلي urllib3 يعيد استخدام نفس الاتصال (connection
# pooling) بدل TLS handshake جديد لكل طلب — ده وحده بيوفر مئات المللي
# ثانية لكل طلب إضافي لنفس الـ host. الـ pool هنا مهيأ يكفي للطلبات
# المتوازية (threads) اللي ضفناها تحت.
_session = requests.Session()
_adapter = requests.adapters.HTTPAdapter(pool_connections=10, pool_maxsize=10)
_session.mount("https://", _adapter)
_session.mount("http://", _adapter)

# ── env ──────────────────────────────────────────────────────────
HF_ENDPOINT_URL = os.environ.get("HF_ENDPOINT_URL", "")
HF_API_TOKEN = os.environ.get("HF_API_TOKEN", "")
ZENO_API_SECRET = os.environ.get("ZENO_API_SECRET", "")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")

# ── tunables — same values as zeno_hybrid_search.py ────────────────
CANDIDATE_POOL_SIZE = 150  # كانت 60 — رفعناها عشان اللون يقدر يلاقي تطابق أقرب فعليًا (الكتالوج صغير، مش مكلف)
DEFAULT_TOP_K = 60
W_EMBED = 0.55
W_COLOR = 0.25
W_CATEGORY = 0.20
MIN_EMBED_SCORE = 0.25  # كانت 0.30 — نزّلناها شوية عشان يدخل مرشحين أكتر، ومعتمدين دلوقتي على طبقة الكاتيجوري كحماية بديلة
HF_TIMEOUT_S = 45
SUPABASE_TIMEOUT_S = 20

IMAGE_REQUEST_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    ),
}


def crop_to_foreground(img: "Image.Image", margin_ratio: float = 0.06) -> "Image.Image":
    """
    بتحدد صندوق (bounding box) حوالين "مش الخلفية" في الصورة (بنفس
    منطق اكتشاف الخلفية المستخدم في extract_palette)، وتقص الصورة
    عليه + هامش بسيط. الهدف: لو المستخدم صوّر المنتج وحواليه خلفية/
    غرفة/جزء من جسمه، الـ embedding يركّز على المنتج نفسه بدل ما
    يتشوّش بالخلفية.

    آمنة: لو مفيش forground واضح (أو الصورة كلها متجانسة)، بترجع
    الصورة الأصلية زي ما هي من غير تعديل.
    """
    small = img.copy()
    small.thumbnail((300, 300))
    arr = np.asarray(small).reshape(-1, 3).astype(np.float64)
    lab = rgb_to_lab(arr)
    chroma = np.hypot(lab[:, 1], lab[:, 2])
    bg_mask = (lab[:, 0] > BG_L_THRESHOLD) & (chroma < BG_CHROMA_THRESHOLD)
    fg_mask = (~bg_mask).reshape(small.size[1], small.size[0])

    if fg_mask.sum() < fg_mask.size * MIN_FOREGROUND_RATIO:
        return img  # مفيش forground موثوق — منعدلش الصورة

    ys, xs = np.where(fg_mask)
    y0, y1 = ys.min(), ys.max()
    x0, x1 = xs.min(), xs.max()

    # لو الصندوق بيغطي الصورة كلها تقريبًا أصلاً، مفيش داعي نقص
    box_area_ratio = ((x1 - x0) * (y1 - y0)) / fg_mask.size
    if box_area_ratio > 0.92:
        return img

    sx = img.size[0] / small.size[0]
    sy = img.size[1] / small.size[1]
    mx = int((x1 - x0) * sx * margin_ratio) + 1
    my = int((y1 - y0) * sy * margin_ratio) + 1

    left = max(0, int(x0 * sx) - mx)
    top = max(0, int(y0 * sy) - my)
    right = min(img.size[0], int(x1 * sx) + mx)
    bottom = min(img.size[1], int(y1 * sy) + my)

    if right - left < 20 or bottom - top < 20:
        return img

    return img.crop((left, top, right, bottom))


# ── HF embedding call (same contract as zeno_embedder.get_embedding) ──
def get_embedding(image_bytes: bytes) -> list[float]:
    r = _session.post(
        HF_ENDPOINT_URL,
        headers={
            "Authorization": f"Bearer {HF_API_TOKEN}",
            "X-Api-Secret": ZENO_API_SECRET,
            "Content-Type": "image/jpeg",
        },
        data=image_bytes,
        timeout=HF_TIMEOUT_S,
    )
    r.raise_for_status()
    data = r.json()

    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for key in ("embedding", "vector", "data"):
            if key in data:
                v = data[key]
                if isinstance(v, list) and v and isinstance(v[0], list):
                    return v[0]
                return v
    raise ValueError(f"unrecognized embedding response shape: {type(data)}")


# ── HF palette call (segmentation حقيقي — بديل extract_palette المحلي
#    لصورة البحث. نفس عقد get_embedding بالظبط) ──────────────────────
def get_palette_from_hf(image_bytes: bytes, region: str = "full") -> list[dict]:
    r = _session.post(
        f"{HF_ENDPOINT_URL.rstrip('/')}/palette",
        params={"region": region},
        headers={
            "Authorization": f"Bearer {HF_API_TOKEN}",
            "X-Api-Secret": ZENO_API_SECRET,
            "Content-Type": "image/jpeg",
        },
        data=image_bytes,
        timeout=HF_TIMEOUT_S,
    )
    r.raise_for_status()
    return r.json()


# موديل الـ segmentation عنده فئة واحدة بس اسمها "clothes" — مش بيفرّق
# بين تيشرت وبنطلون لو ظاهرين مع بعض في صورة بحث المستخدم (نفس
# الـ mapping المستخدم في zeno_color_indexer.py وقت الفهرسة، لازم
# يفضلوا متطابقين مع بعض).
TOP_CATEGORIES = {
    "mens_tshirts", "mens_shirts", "mens_polo", "mens_oversized", "mens_hoodies",
    "mens_linen", "mens_tops",
    "womens_tops", "womens_tshirts", "womens_shirts", "womens_crop",
    "womens_oversized", "womens_hoodies", "womens_linen",
}
BOTTOM_CATEGORIES = {
    "mens_pants", "mens_cargo", "mens_jeans", "mens_joggers", "mens_shorts",
    # womens_jeans/cargo/joggers/wideleg اتدمجوا كلهم في womens_pants
    # واحدة (يوليو 2026) — شوف 08_migration_merge_womens_bottoms.sql
    "womens_pants", "womens_leggings", "womens_skirts", "womens_shorts",
}

# ── خريطة الجنس لكل فئة (لازم تفضل متطابقة مع CATEGORIES في zeno_import.py
# و categories في schema.sql) — مستخدمة في predict_top_categories() عشان
# نقيّد تخمين الفئة بنفس جنس الفلتر اللي المستخدم مختاره، بدل ما نقارن
# صورة البحث بمتوسطات كل الفئات (رجالي ونسائي) مع بعض. لو الفلتر
# "unisex" أو مفيش فلتر خالص، مبنفلترش حاجة.
CATEGORY_GENDER: dict[str, str] = {
    "mens_oversized": "men", "mens_tshirts": "men", "mens_shirts": "men",
    "mens_polo": "men", "mens_hoodies": "men", "mens_linen": "men",
    "mens_tops": "men", "mens_cargo": "men", "mens_jeans": "men",
    "mens_pants": "men", "mens_shorts": "men", "mens_joggers": "men",
    "mens_sets": "men", "mens_shoes": "men", "mens_sandals": "men",
    "mens_boots": "men",
    "womens_oversized": "women", "womens_tshirts": "women", "womens_tops": "women",
    "womens_shirts": "women", "womens_crop": "women", "womens_hoodies": "women",
    "womens_linen": "women", "womens_jeans": "women", "womens_pants": "women",
    "womens_wideleg": "women", "womens_cargo": "women", "womens_shorts": "women",
    "womens_skirts": "women", "womens_dresses": "women", "womens_leggings": "women",
    "womens_joggers": "women", "womens_sets": "women", "womens_shoes": "women",
    "womens_sandals": "women", "womens_boots": "women",
    "other": "unisex", "unisex_shoes": "unisex", "unisex_sandals": "unisex",
    "unisex_boots": "unisex",
}


def region_for_category(category_id: str | None) -> str:
    if category_id in TOP_CATEGORIES:
        return "top"
    if category_id in BOTTOM_CATEGORIES:
        return "bottom"
    return "full"


# ── color logic — ported from zeno_colorlib.py (numpy + Pillow only) ──
DEFAULT_K = 5  # كانت 3 — رفعناها عشان توصيف أدق للمنتجات متعددة الألوان/المقلّمة
MAX_THUMBNAIL_DIM = 150
BG_L_THRESHOLD = 88.0  # رجّعناها للقيمة الأصلية — تجربة 84 ملهاش تأثير حقيقي
BG_CHROMA_THRESHOLD = 6.0
MIN_FOREGROUND_RATIO = 0.05
HIGHLIGHT_CLIP_KEEP_PERCENT = 20  # شبكة أمان بديلة (متحقق بمحاكاة رياضية)
WHITE_GARMENT_MEDIAN_L_THRESHOLD = 65.0  # لو أغلب البكسلات شبه المحايدة فاتحة أصلًا، ده لون حقيقي مش لمعان — منقصّش
KMEANS_ITERS = 15
KMEANS_SEED = 42


def rgb_to_lab(rgb: np.ndarray) -> np.ndarray:
    srgb = rgb.astype(np.float64) / 255.0
    linear = np.where(srgb > 0.04045, ((srgb + 0.055) / 1.055) ** 2.4, srgb / 12.92)
    m = np.array(
        [
            [0.4124564, 0.3575761, 0.1804375],
            [0.2126729, 0.7151522, 0.0721750],
            [0.0193339, 0.1191920, 0.9503041],
        ]
    )
    xyz = linear @ m.T
    xn, yn, zn = 0.95047, 1.00000, 1.08883
    xyz = xyz / np.array([xn, yn, zn])
    eps = 216.0 / 24389.0
    kappa = 24389.0 / 27.0
    f = np.where(xyz > eps, np.cbrt(xyz), (kappa * xyz + 16.0) / 116.0)
    L = 116.0 * f[:, 1] - 16.0
    a = 500.0 * (f[:, 0] - f[:, 1])
    b = 200.0 * (f[:, 1] - f[:, 2])
    return np.stack([L, a, b], axis=1)


def _kmeans_lab(data: np.ndarray, k: int, iters: int = KMEANS_ITERS, seed: int = KMEANS_SEED) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = data.shape[0]
    if n <= k:
        idx = rng.choice(n, size=k, replace=True)
        return data[idx]

    centers = np.empty((k, data.shape[1]))
    centers[0] = data[rng.integers(n)]
    closest_sq = np.sum((data - centers[0]) ** 2, axis=1)
    for i in range(1, k):
        total = closest_sq.sum()
        if total <= 1e-12:
            centers[i] = data[rng.integers(n)]
        else:
            probs = closest_sq / total
            centers[i] = data[rng.choice(n, p=probs)]
        new_sq = np.sum((data - centers[i]) ** 2, axis=1)
        closest_sq = np.minimum(closest_sq, new_sq)

    for _ in range(iters):
        dists = np.linalg.norm(data[:, None, :] - centers[None, :, :], axis=2)
        labels = np.argmin(dists, axis=1)
        new_centers = centers.copy()
        for c in range(k):
            pts = data[labels == c]
            if len(pts) > 0:
                new_centers[c] = pts.mean(axis=0)
        if np.allclose(new_centers, centers, atol=1e-3):
            centers = new_centers
            break
        centers = new_centers
    return centers


def extract_palette(image_bytes: bytes, k: int = DEFAULT_K):
    """
    ملحوظة مهمة: الدالة دي في الملف ده بتتنادى بس على صورة المستخدم
    (query image) وقت البحث — لوحات ألوان المنتجات في الكتالوج
    بتتحسب أوفلاين مسبقًا (zeno_color_indexer.py) وبتتجاب جاهزة من
    قاعدة البيانات (fetch_palettes)، مش بتتحسب هنا خالص.

    عشان كده، ومن غير ما نلمس منطق الكتالوج في zeno_colorlib.py،
    بنضيف هنا heuristic إضافي مخصوص لصور المستخدم: صور المستخدم
    (تليفون، خلفية حقيقية) مختلفة تمامًا عن صور الكتالوج (استوديو
    نضيف)، فمحتاجة معاملة مختلفة لاكتشاف الخلفية.
    """
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img.thumbnail((MAX_THUMBNAIL_DIM, MAX_THUMBNAIL_DIM))
    arr2d = np.asarray(img)
    h, w, _ = arr2d.shape
    arr = arr2d.reshape(-1, 3).astype(np.float64)

    lab_all = rgb_to_lab(arr)
    chroma_all = np.hypot(lab_all[:, 1], lab_all[:, 2])

    # heuristic 1: خلفية بيضاء/فاتحة (زي الأصلي)
    white_bg_mask = (lab_all[:, 0] > BG_L_THRESHOLD) & (chroma_all < BG_CHROMA_THRESHOLD)

    # heuristic 2 (جديد، لصور المستخدم بس): خلفية بأي لون، من عينة
    # إطار الصورة. المستخدم عادةً بيحط المنتج في نص الكادر والخلفية
    # (سرير/أرضية/إيد) بتبان في الأطراف.
    border_ratio = 0.06
    bh, bw = max(1, int(h * border_ratio)), max(1, int(w * border_ratio))
    border_mask_2d = np.zeros((h, w), dtype=bool)
    border_mask_2d[:bh, :] = True
    border_mask_2d[-bh:, :] = True
    border_mask_2d[:, :bw] = True
    border_mask_2d[:, -bw:] = True
    border_idx = border_mask_2d.reshape(-1)

    if border_idx.sum() > 0:
        border_lab = lab_all[border_idx]
        bg_ref = np.median(border_lab, axis=0)
        dist_to_bg = np.linalg.norm(lab_all - bg_ref, axis=1)
        border_dist = np.linalg.norm(border_lab - bg_ref, axis=1)
        adaptive_thresh = max(6.0, float(border_dist.std()) * 2.5 + 3.0)
        color_bg_mask = dist_to_bg < adaptive_thresh
    else:
        color_bg_mask = np.zeros(lab_all.shape[0], dtype=bool)

    bg_mask = white_bg_mask | color_bg_mask
    lab_fg = lab_all[~bg_mask]
    chroma_fg = chroma_all[~bg_mask]

    if lab_fg.shape[0] < 10:
        lab_fg = lab_all
        chroma_fg = chroma_all

    # المرحلة 2 (دايمًا بتتفحص، مش بس كطوارئ): حتى بعد استبعاد الخلفية،
    # جزء كبير من سطح منتجات لامعة (جلد/جينز داكن) بيفضل شبه محايد
    # وفاتح بسبب انعكاس ضوء — مش خلفية. بنستبعده هنا برضه.
    #
    # BUG FIX (يوليو 2026): كان القص بيتطبّق من غير شرط، فكان بيشيل
    # معظم بكسلات أي قطعة *فعلاً بيضا/فاتحة* باعتبارها "لمعان" غلط.
    # لصورة فيها قطعة بيضا + بشرة ظاهرة، كان بيتشال معظم لون القطعة
    # وتفضل البشرة (chroma أعلى، بتتحفظ كاملة) هي اللون المهيمن
    # المستخرَج فعليًا. الحل: منقصّش إلا لو أغلب البكسلات شبه المحايدة
    # غامقة أصلًا (median L واطي — لمعان أقلية على قاعدة غامقة فعلاً).
    near_neutral_fg = chroma_fg < BG_CHROMA_THRESHOLD
    colorful_fg = ~near_neutral_fg
    neutral_L_fg = lab_fg[near_neutral_fg, 0]

    if neutral_L_fg.size > 0 and np.median(neutral_L_fg) < WHITE_GARMENT_MEDIAN_L_THRESHOLD:
        cutoff = np.percentile(neutral_L_fg, HIGHLIGHT_CLIP_KEEP_PERCENT)
        keep_neutral_fg = neutral_L_fg <= cutoff
    else:
        keep_neutral_fg = np.ones_like(neutral_L_fg, dtype=bool)

    keep_fg = colorful_fg.copy()
    keep_fg[near_neutral_fg] = keep_neutral_fg
    lab = lab_fg[keep_fg]

    if lab.shape[0] < 10:
        lab = lab_fg
        if lab.shape[0] < 10:
            lab = lab_all

    centers = _kmeans_lab(lab, k=k)
    dists = np.linalg.norm(lab[:, None, :] - centers[None, :, :], axis=2)
    labels = np.argmin(dists, axis=1)
    counts = np.bincount(labels, minlength=k)
    total = counts.sum()
    weights = counts / total if total > 0 else np.zeros(k)

    order = np.argsort(-weights)
    palette = []
    for idx in order:
        if counts[idx] == 0:
            continue
        l, a, b = centers[idx]
        palette.append(
            {
                "l": round(float(l), 2),
                "a": round(float(a), 2),
                "b": round(float(b), 2),
                "weight": round(float(weights[idx]), 4),
            }
        )
    return palette


def ciede2000(lab1, lab2) -> float:
    L1, a1, b1 = lab1
    L2, a2, b2 = lab2
    C1 = math.hypot(a1, b1)
    C2 = math.hypot(a2, b2)
    Cbar = (C1 + C2) / 2.0
    G = 0.5 * (1 - math.sqrt((Cbar**7) / (Cbar**7 + 25**7))) if Cbar > 0 else 0.0

    a1p = (1 + G) * a1
    a2p = (1 + G) * a2
    C1p = math.hypot(a1p, b1)
    C2p = math.hypot(a2p, b2)

    h1p = math.degrees(math.atan2(b1, a1p)) % 360 if (a1p != 0 or b1 != 0) else 0.0
    h2p = math.degrees(math.atan2(b2, a2p)) % 360 if (a2p != 0 or b2 != 0) else 0.0

    dLp = L2 - L1
    dCp = C2p - C1p

    if C1p * C2p == 0:
        dhp = 0.0
    else:
        dh = h2p - h1p
        if dh > 180:
            dh -= 360
        elif dh < -180:
            dh += 360
        dhp = dh
    dHp = 2 * math.sqrt(C1p * C2p) * math.sin(math.radians(dhp) / 2)

    Lbarp = (L1 + L2) / 2.0
    Cbarp = (C1p + C2p) / 2.0

    if C1p * C2p == 0:
        hbarp = h1p + h2p
    elif abs(h1p - h2p) > 180:
        hbarp = (h1p + h2p + 360) / 2 if (h1p + h2p) < 360 else (h1p + h2p - 360) / 2
    else:
        hbarp = (h1p + h2p) / 2

    T = (
        1
        - 0.17 * math.cos(math.radians(hbarp - 30))
        + 0.24 * math.cos(math.radians(2 * hbarp))
        + 0.32 * math.cos(math.radians(3 * hbarp + 6))
        - 0.20 * math.cos(math.radians(4 * hbarp - 63))
    )

    d_theta = 30 * math.exp(-(((hbarp - 275) / 25) ** 2))
    Rc = 2 * math.sqrt((Cbarp**7) / (Cbarp**7 + 25**7)) if Cbarp > 0 else 0.0
    Sl = 1 + (0.015 * (Lbarp - 50) ** 2) / math.sqrt(20 + (Lbarp - 50) ** 2)
    Sc = 1 + 0.045 * Cbarp
    Sh = 1 + 0.015 * Cbarp * T
    Rt = -math.sin(math.radians(2 * d_theta)) * Rc

    kL = kC = kH = 1.0
    return math.sqrt(
        (dLp / (kL * Sl)) ** 2
        + (dCp / (kC * Sc)) ** 2
        + (dHp / (kH * Sh)) ** 2
        + Rt * (dCp / (kC * Sc)) * (dHp / (kH * Sh))
    )


def palette_distance(palette_a, palette_b) -> float:
    if not palette_a or not palette_b:
        return 100.0
    n = min(len(palette_a), len(palette_b))
    best_cost = None
    for perm in itertools.permutations(range(len(palette_b)), n):
        cost = 0.0
        weight_sum = 0.0
        for i in range(n):
            ca = palette_a[i]
            cb = palette_b[perm[i]]
            d = ciede2000((ca["l"], ca["a"], ca["b"]), (cb["l"], cb["a"], cb["b"]))
            w = ca["weight"]
            cost += w * d
            weight_sum += w
        cost = cost / weight_sum if weight_sum > 0 else cost
        if best_cost is None or cost < best_cost:
            best_cost = cost
    return best_cost if best_cost is not None else 100.0


def palette_similarity(palette_a, palette_b, tau: float = 11.0) -> float:  # كانت 18 — نزّلناها عشان فروق اللون الحقيقية تبان بوضوح أكتر
    d = palette_distance(palette_a, palette_b)
    return math.exp(-d / tau)


# ── Supabase REST helpers ──────────────────────────────────────────
def supabase_headers():
    return {
        "apikey": SUPABASE_SERVICE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
        "Content-Type": "application/json",
    }


VALID_GENDER_FILTERS = {"men", "women", "kids", "unisex"}


def call_search_products(query_embedding, match_count, min_score, filter_gender=None, filter_category=None):
    url = f"{SUPABASE_URL}/rest/v1/rpc/search_products"
    payload = {
        "query_embedding": query_embedding,
        "match_count": match_count,
        "min_score": min_score,
        "filter_store": None,
        "filter_category": filter_category,
        "filter_gender": filter_gender,
        "price_min": None,
        "price_max": None,
    }
    r = _session.post(url, headers=supabase_headers(), json=payload, timeout=SUPABASE_TIMEOUT_S)
    r.raise_for_status()
    return r.json()


# لما مفيش فلتر جنس محدد (يعني المستخدم مختار "الجنسين")، استعلام واحد
# من غير فلتر ممكن يرجع نوع واحد بس — لو صورة البحث قريبة بصريًا (embedding)
# لمنتجات جنس معين أكتر من التاني، ده بيسيطر على كل الـ match_count
# نتيجة، والجنس التاني ميظهرش خالص حتى لو عنده منتجات قريبة معقولة.
# الحل: نجيب أفضل match_count منتج من كل جنس على حدة، ونضمّهم مع بعض —
# فالاتنين بقوا متمثلين في مجموعة المرشحين قبل ما اللون/الشكل يحكموا
# الترتيب النهائي (يوليو 2026).
def call_search_products_balanced(query_embedding, match_count, min_score, filter_category=None):
    # كانت الـ 4 استعلامات دي بتتبعت واحد ورا التاني (for loop عادي)،
    # يعني وقت الانتظار الكلي = مجموع الأربعة (مثلاً 4×400ms = 1.6s)
    # رغم إنهم مستقلين تمامًا عن بعض ومفيش سبب يمنعهم يتبعتوا مع بعض.
    # بقينا نبعتهم متوازيين على 4 threads، فوقت الانتظار الكلي بقى
    # أطول واحد منهم بس (~400ms) مش مجموعهم — ده أكبر تسريع فردي في
    # مسار البحث كله لأنه بيتنفذ في كل عملية بحث من غير فلتر جنس (الحالة
    # الافتراضية "الجنسين").
    seen = {}
    genders = ("men", "women", "unisex", "kids")
    with ThreadPoolExecutor(max_workers=len(genders)) as pool:
        futures = {
            pool.submit(
                call_search_products,
                query_embedding, match_count, min_score,
                filter_gender=gender, filter_category=filter_category,
            ): gender
            for gender in genders
        }
        for future in as_completed(futures):
            try:
                results = future.result()
            except Exception:
                continue  # جنس واحد فشل مش لازم يوقف الباقي
            for r in results:
                rid = r.get("id")
                if rid is not None and (rid not in seen or float(r.get("score", 0.0)) > float(seen[rid].get("score", 0.0))):
                    seen[rid] = r
    return list(seen.values())


def fetch_palettes(product_ids):
    if not product_ids:
        return {}
    ids_param = ",".join(str(pid) for pid in product_ids)
    url = f"{SUPABASE_URL}/rest/v1/product_colors"
    params = {"select": "product_id,palette", "product_id": f"in.({ids_param})"}
    r = _session.get(url, headers=supabase_headers(), params=params, timeout=SUPABASE_TIMEOUT_S)
    r.raise_for_status()
    return {row["product_id"]: row["palette"] for row in r.json()}


# ── Category gating عبر centroids ───────────────────────────────────
# بنستخدم centroid كل كاتيجوري (متوسط embeddings منتجاته) عشان "نخمّن"
# نوع المنتج من صورة المستخدم من غير موديل تصنيف إضافي، ونديله وزن
# في الترتيب النهائي. الـ centroids بتتحسب من 05_migration_category_
# centroids.sql وبتتخزن في جدول category_centroids.
_centroid_cache: dict = {"data": None, "counts": None, "fetched_at": 0.0}
CENTROID_CACHE_TTL_S = 300  # 5 دقايق — كفاية لأداء كويس من غير بيانات قديمة كتير

# نظام تدريجي بدل قرار واحد خشن:
#   < HIDE_BELOW              → حجب كامل (النتيجة شبه مؤكد غلط، مفيش داتا حقيقية)
#   HIDE_BELOW..CONFIDENT_ABOVE → تظهر بس بعتبة تشابه أعلى وعدد نتايج أقل
#   >= CONFIDENT_ABOVE        → طبيعي زي أي كاتيجوري تانية
HIDE_BELOW = 5
CONFIDENT_ABOVE = 20
LIMITED_MIN_EMBED_SCORE = MIN_EMBED_SCORE + 0.15  # عتبة أعلى للكاتيجوريز محدودة الداتا
LIMITED_MAX_RESULTS = 3  # أقصى عدد نتايج نوريه من كاتيجوري محدودة الداتا
MAX_PER_STORE_IN_RESULTS = 4  # حتى لو متجر واحد (زي Andora) عنده أعلى score لمعظم النتايج، منوريش منه أكتر من كذا في نفس الـ top_k

def fetch_category_centroids():
    import time as _time
    now = _time.time()
    if _centroid_cache["data"] is not None and (now - _centroid_cache["fetched_at"]) < CENTROID_CACHE_TTL_S:
        return _centroid_cache["data"]

    url = f"{SUPABASE_URL}/rest/v1/category_centroids"
    params = {"select": "category_id,centroid,product_count"}
    try:
        r = _session.get(url, headers=supabase_headers(), params=params, timeout=SUPABASE_TIMEOUT_S)
        r.raise_for_status()
        rows = r.json()
    except Exception:
        return _centroid_cache["data"] or {}

    parsed = {}
    counts = {}
    for row in rows:
        raw = row.get("centroid")
        if isinstance(raw, str):
            vec = [float(x) for x in raw.strip("[]").split(",") if x]
        elif isinstance(raw, list):
            vec = [float(x) for x in raw]
        else:
            continue
        parsed[row["category_id"]] = np.array(vec, dtype=np.float64)
        counts[row["category_id"]] = row.get("product_count", 0)

    _centroid_cache["data"] = parsed
    _centroid_cache["counts"] = counts
    _centroid_cache["fetched_at"] = now
    return parsed


def get_category_data_tiers() -> tuple[set, set]:
    """يرجّع (hidden_categories, limited_categories):
    - hidden_categories: عدد منتجاتها أقل من HIDE_BELOW → تتشال خالص
    - limited_categories: بين HIDE_BELOW و CONFIDENT_ABOVE → تظهر
      لكن بشروط أشد (عتبة أعلى + عدد نتايج محدود)"""
    fetch_category_centroids()
    counts = _centroid_cache.get("counts") or {}
    hidden = {cid for cid, n in counts.items() if n < HIDE_BELOW}
    limited = {cid for cid, n in counts.items() if HIDE_BELOW <= n < CONFIDENT_ABOVE}
    return hidden, limited


def cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    denom = (np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0:
        return 0.0
    return float(np.dot(a, b) / denom)


def predict_top_categories(query_embedding, top_n: int = 3, gender_filter: str | None = None):
    """يرجّع أفضل top_n كاتيجوري أقرب لصورة المستخدم، مرتبين تنازليًا.

    FIX (يوليو 2026): قبل كده كانت الدالة دي بتقارن صورة البحث بمتوسطات
    (centroids) كل الفئات مع بعض — رجالي ونسائي سوا — من غير أي علاقة
    بفلتر الجنس اللي المستخدم مختاره فعليًا في الواجهة. النتيجة: لو
    المستخدم فلتر "Women" لكن أقرب 3 فئات جات كلها رجالي (لأن الصورة
    بصريًا أقرب لكتالوج الرجالي عندنا)، كان مفيش ولا فئة نسائية واحدة
    بتدخل category_rank، فكل مرشحي النساء ياخدوا category_score = 0.0
    بالتساوي — يعني آلية تصحيح الشكل/الفئة (اللي أساسها إنها تمنع
    الـ pose bias) كانت بتتعطّل بالكامل، والترتيب يرجع يعتمد على
    embedding خام (فيه تحيز بوز/زاوية) + لون fallback بس. عشان كده
    كانت نتائج "Women" بتيجي بألوان غلط ونسب match% واطية وغير متسقة
    مقارنة بـ"Men" لنفس صورة البحث بالظبط.

    الحل: لو فيه gender_filter محدد، نقصر المقارنة على centroids الفئات
    اللي جنسها بيطابق الفلتر (+ الفئات unisex دايمًا مسموحة)، فالتخمين
    نفسه بيفضل داخل نفس عالم النتائج اللي هترجع للمستخدم فعلاً.
    """
    centroids = fetch_category_centroids()
    if not centroids:
        return []

    if gender_filter:
        filtered = {
            cid: c for cid, c in centroids.items()
            if CATEGORY_GENDER.get(cid) in (gender_filter, "unisex")
        }
        # لو الفلترة فضّت الدنيا (مثلاً لسه مفيش centroids كفاية لجنس
        # معين)، نرجع للسلوك القديم (كل الفئات) بدل ما نرجع نتيجة فاضية.
        if filtered:
            centroids = filtered

    q = np.array(query_embedding, dtype=np.float64)
    sims = [(cid, cosine_sim(q, c)) for cid, c in centroids.items()]
    sims.sort(key=lambda x: x[1], reverse=True)
    return sims[:top_n]


# ── Dedup: نسخ لونية مكررة من نفس المنتج ────────────────────────────
_COLOR_WORDS = {
    "black", "white", "red", "blue", "green", "yellow", "beige", "brown",
    "grey", "gray", "navy", "pink", "purple", "orange", "khaki", "cream",
    "olive", "maroon", "teal", "gold", "silver", "multicolor", "multi",
}

def normalize_name_for_dedup(name: str) -> str:
    if not name:
        return ""
    words = [w for w in name.lower().replace("-", " ").split() if w not in _COLOR_WORDS]
    return " ".join(words)


def dedup_by_variant(results: list[dict]) -> list[dict]:
    """لو أكتر من نتيجة من نفس المتجر ونفس الاسم (غير اختلاف اللون)،
    نسيب بس الأعلى score ونشيل الباقي — عشان النتايج تبقى متنوعة
    بدل ما تتكرر بـ5 ألوان لنفس المنتج."""
    seen: dict[tuple, dict] = {}
    for r in results:
        key = (r.get("store_name_en"), normalize_name_for_dedup(r.get("name_en", "")))
        existing = seen.get(key)
        if existing is None or r["final_score"] > existing["final_score"]:
            seen[key] = r
    # نحافظ على الترتيب الأصلي (final_score تنازلي)
    return sorted(seen.values(), key=lambda r: r["final_score"], reverse=True)


# ── Route ───────────────────────────────────────────────────────────
@app.route("/", methods=["GET", "POST", "OPTIONS"])
@app.route("/api/search", methods=["GET", "POST", "OPTIONS"])
def main():
    if request.method == "GET":
        return jsonify({"status": "ok", "service": "zeno-search"})

    if request.method == "OPTIONS":
        return jsonify({}), 204

    missing = [
        name
        for name, val in [
            ("HF_ENDPOINT_URL", HF_ENDPOINT_URL),
            ("HF_API_TOKEN", HF_API_TOKEN),
            ("ZENO_API_SECRET", ZENO_API_SECRET),
            ("SUPABASE_URL", SUPABASE_URL),
            ("SUPABASE_SERVICE_KEY", SUPABASE_SERVICE_KEY),
        ]
        if not val
    ]
    if missing:
        return jsonify({"error": f"Server misconfigured — missing env vars: {', '.join(missing)}"}), 500

    if "image" not in request.files:
        return jsonify({"error": "لازم ترفع صورة"}), 400

    raw_bytes = request.files["image"].read()
    if not raw_bytes:
        return jsonify({"error": "الصورة فاضية"}), 400

    try:
        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        img = crop_to_foreground(img)
        img.thumbnail((1024, 1024))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=88)
        image_bytes = buf.getvalue()
    except Exception as exc:
        return jsonify({"error": f"مقدرناش نقرا الصورة دي: {exc}"}), 400

    try:
        query_embedding = get_embedding(image_bytes)
    except Exception as exc:
        return jsonify({"error": f"سيرفس التعرّف على الصورة فشل: {exc}"}), 502

    try:
        top_k = int(request.form.get("top_k", DEFAULT_TOP_K))
    except (TypeError, ValueError):
        top_k = DEFAULT_TOP_K

    gender_raw = (request.form.get("gender") or "").strip().lower()
    filter_gender = gender_raw if gender_raw in VALID_GENDER_FILTERS else None

    try:
        if filter_gender:
            candidates = call_search_products(
                query_embedding,
                CANDIDATE_POOL_SIZE,
                MIN_EMBED_SCORE,
                filter_gender=filter_gender,
            )
        else:
            # "الجنسين" — نجيب أفضل مرشحين من كل جنس على حدة ونضمّهم
            # (شوف call_search_products_balanced) بدل استعلام واحد ممكن
            # يسيطر عليه جنس واحد بصريًا.
            candidates = call_search_products_balanced(
                query_embedding,
                CANDIDATE_POOL_SIZE,
                MIN_EMBED_SCORE,
            )
    except Exception as exc:
        return jsonify({"error": f"البحث في قاعدة البيانات فشل: {exc}"}), 502

    if not candidates:
        return jsonify({"results": []})

    try:
        hidden_categories, limited_categories = get_category_data_tiers()
        if hidden_categories:
            candidates = [c for c in candidates if c.get("category_id") not in hidden_categories]
        if limited_categories:
            # كاتيجوريز محدودة الداتا: نسيب بس النتايج اللي score عالي فعلاً
            candidates = [
                c for c in candidates
                if c.get("category_id") not in limited_categories
                or float(c.get("score", 0.0)) >= LIMITED_MIN_EMBED_SCORE
            ]
    except Exception:
        limited_categories = set()  # فشل جلب الكاتيجوريز منوقفش البحث، بس نكمل من غيره

    if not candidates:
        return jsonify({"results": []})

    # نخمّن أقرب 3 كاتيجوريز لصورة المستخدم من الـ centroids قبل ما
    # نستخرج اللون — عشان نستخدم أفضل تخمين (predicted_category) في
    # تحديد نستخرج اللون من نص الصورة العلوي (تيشرت) ولا السفلي
    # (بنطلون)، بدل ما يتلوّث لون القطعة المطلوبة بلون قطعة تانية
    # ظاهرة في نفس الصورة (نفس مشكلة "التيشرت + البنطلون" اللي
    # اتكشفت في صور البحث اللي فيها موديل بيلبس الاتنين مع بعض).
    top_categories = predict_top_categories(query_embedding, top_n=3, gender_filter=filter_gender)
    predicted_category = top_categories[0][0] if top_categories else None
    query_region = region_for_category(predicted_category)

    # قبل كده كان استدعاء HF (/palette لصورة المستخدم) واستعلام Supabase
    # (ألوان منتجات المرشحين) بيتنفذوا واحد ورا التاني بالتتابع، رغم إن
    # مفيش أي اعتماد بين نتيجة الأول ومدخلات التاني — كل واحد بياخد وقته
    # الكامل فوق التاني (مثلاً 600ms + 300ms = 900ms). بقينا نطلقهم مع
    # بعض على thread منفصل ونستنى الاتنين، فوقت الانتظار الكلي بقى أطول
    # واحد منهم بس (~600ms) مش مجموعهم.
    candidate_ids = [c["id"] for c in candidates]
    query_palette = None
    palette_by_id: dict = {}
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            palette_future = pool.submit(get_palette_from_hf, image_bytes, query_region)
            products_future = pool.submit(fetch_palettes, candidate_ids)

            try:
                query_palette = palette_future.result()
            except Exception:
                # لو الـ HF مش متاح لأي سبب (مشكلة شبكة، Space نايم، إلخ)،
                # نرجع للـ heuristic المحلي القديم بدل ما نخسر ترتيب اللون
                # كله. النتيجة النهائية (query_palette=None) بتتحط بس لو
                # الاتنين فشلوا مع بعض.
                try:
                    query_palette = extract_palette(image_bytes)
                except Exception:
                    query_palette = None

            try:
                palette_by_id = products_future.result()
            except Exception:
                palette_by_id = {}
    except Exception:
        query_palette = None
        palette_by_id = {}

    category_rank = {cid: i for i, (cid, _sim) in enumerate(top_categories)}

    # ── ترتيب موحّد بمقياس واحد (بدل نظام المجموعتين القديم) ──────────
    # BUG FIX (يوليو 2026): كان فيه نظام قديم بيقسّم المرشحين لمجموعتين
    # — "الشكل صح" (shape_qualified) و"الشكل التاني" (shape_others) —
    # وكانت مجموعة "الشكل صح" بتتحط فوق دايمًا في الترتيب النهائي، *حتى
    # لو final_score بتاعها أوطى فعليًا من منتجات في المجموعة التانية*.
    # النتيجة اللي المستخدم شافها فعليًا: منتج بنسبة "49% match" ظاهر
    # فوق منتج تاني بنسبة "75% match" — رقم الـ match% نازل لفوق وطالع
    # لتحت في نفس القايمة، وده مش منطقي لأي حد بيشوف الشاشة بغض النظر
    # عن السبب الداخلي. تحديد "مين يدخل مجموعة الشكل الصح" كان بيعتمد
    # على تخمين category (predict_top_categories)، ولو التخمين ده غلط
    # (زي ما حصل مع صورة تيشرت اتلخبطت بكارديجان/سويتر بصريًا قريبين)،
    # كانت منتجات شكلها صح فعليًا بتقع في المجموعة التانية وتترتب تحت
    # منتجات نسبتها أقل بكتير — بس المستخدم مش شايف الفرق ده، شايف بس
    # رقم أصغر فوق رقم أكبر.
    #
    # الحل: نشيل الفصل الصلب بين مجموعتين، ونرتب كل المرشحين مع بعض
    # بمقياس final_score واحد فقط. category_score لسه بيأثر في الترتيب
    # (عن طريق وزنه W_CATEGORY في المعادلة)، بس كتأثير تدريجي مش كبوابة
    # قاطعة — يعني منتج category غلط بينزل لتحت طبيعي بسبب الوزن، مش
    # بيتحبس في "مجموعة تانية" بتيجي بعد الأولى مهما كان رقمها أعلى.
    # الفايدة: رقم الـ match% المعروض بيبقى دايمًا نازل بالترتيب من فوق
    # لتحت — لو ظهر 75% فوق، مستحيل يظهر 49% قبله.
    W_EMBED_UNIFIED, W_COLOR_UNIFIED = 0.30, 0.50  # اللون بيحسم بمجرد ما نتأكد إن اللون مش بعيد جدًا (فلتر MAX_COLOR_DISTANCE فوق)

    # فلتر لون صلب (بطلب المستخدم — يوليو 2026): قبل كده اللون كان
    # عامل مؤثر بس مش قاطع، فمنتج بشكل/فئة قريبة جدًا كان يقدر "يعوّض"
    # عن لون بعيد تمامًا ويطلع في النتائج برقم match% معقول رغم إن
    # لونه غلط فعليًا. دلوقتي: أي منتج مسافة لونه (CIEDE2000) أكبر من
    # الحد ده بيتشال بالكامل من النتائج — بغض النظر عن قوة تطابق
    # الشكل/الفئة. الفلتر ده بيتطبق بس لو عندنا palette حقيقي للاتنين
    # (صورة البحث والمنتج).
    MAX_COLOR_DISTANCE = 22

    # BUG FIX v2 (يوليو 2026): أول محاولة إصلاح كانت بتدّي المنتج الناقص
    # لونه قيمة محايدة ثابتة (0.30) بدل embed_score كامل — ده منع "الثقة
    # الزايفة"، لكن مانفعش يمنع ظهور المنتج أصلاً: لسه بيدخل ضمن الـ12
    # نتيجة كـ"حشو" (padding) لما مايكفيش عدد مرشحين صح الفئة، لأن
    # الكود مصمم يملى العدد المطلوب دايمًا مهما كان.
    #
    # مثال حقيقي (تيشرت أسود ضهر في بحث عن تيشرت أصفر): بعد التعديل
    # الأول قل سكوره من 0.58 لـ 0.41، لكنه فضل ظاهر في النتائج لأنه
    # كان من ضمن آخر 5 "حشو" متاحين وملهمش بديل تاني يحل مكانهم.
    #
    # الحل الصح: تطبيق زينو أساسه "ابحث باللون" — منتج معندناش لونه
    # الحقيقي منقدرش نضمن إنه مطابق، فمنعرضهوش خالص لحد ما يتفهرس،
    # حتى لو معنى كده إننا نرجع أقل من top_k نتيجة. أصدق نتيجة صح
    # عددها أقل من نتيجة كاملة عددها لكن فيها منتج لونه مش معروف.
    #
    # استثناء واحد بس: لو صورة البحث نفسها فشل استخراج لونها بالكامل
    # (query_palette=None — نادر جدًا، فشل الـ HF والـ heuristic المحلي
    # مع بعض)، ده مش نقص بيانات منتج، ده تعطّل ميزة اللون للطلب كله —
    # وقتها مفيش داعي نستبعد كل الكتالوج، نرجع للترتيب بالـ embedding
    # بس لكل المرشحين بالتساوي.
    scored = []
    excluded_missing_color = 0
    for c in candidates:
        embed_score = float(c.get("score", 0.0))
        product_palette = palette_by_id.get(c["id"])

        if not query_palette:
            color_score = embed_score
            color_data_missing = True
        elif not product_palette:
            excluded_missing_color += 1
            continue  # استبعاد كامل — منتج لسه مالوش لون مفهرس
        else:
            color_distance = palette_distance(query_palette, product_palette)
            if color_distance > MAX_COLOR_DISTANCE:
                continue  # فلتر صلب: اللون بعيد جدًا، استبعاد كامل
            color_score = palette_similarity(query_palette, product_palette)
            color_data_missing = False


        cand_category = c.get("category_id")
        if cand_category in category_rank:
            category_score = [1.0, 0.6, 0.3][category_rank[cand_category]]
        elif top_categories:
            category_score = 0.0
        else:
            category_score = embed_score

        scored.append({
            "c": c, "embed_score": embed_score, "color_score": color_score,
            "category_score": category_score,
            "color_data_missing": color_data_missing,
        })

    # ── Normalize embed_score / color_score before weighting (جديد) ──
    # اكتشفنا إن الأوزان (W_COLOR=0.50 مثلاً) مش كانت بتشتغل فعليًا:
    # لو المرشحين كلهم نفس اللون تقريبًا (كلهم "أبيض" مثلاً)، الفروق
    # الحقيقية بين color_score بتاعهم بتبقى صغيرة جدًا (زي 0.85 مقابل
    # 0.93)، بينما embed_score (اللي فيه أثر البوز) بيتفاوت على مدى
    # أوسع بكتير بين نفس المرشحين. النتيجة: حتى مع وزن أعلى لللون،
    # الفرق الفعلي في الأرقام كان بيسمح لتفاوت البوز إنه يسيطر على
    # الترتيب النهائي — الوزن مكنش كافي لوحده لأن المقياسين مش على
    # نفس المدى. الحل: نطبّع (min-max) كل قيمة لمدى 0..1 نسبةً لأقل/
    # أعلى قيمة موجودة فعليًا في نفس مجموعة المرشحين، قبل ما نجمعهم
    # بالأوزان — كده الفرق بين "أقرب لون" و"أبعد لون" في المجموعة
    # بيتحول لفرق حقيقي واضح (من 0 لـ 1)، مش كسور متقاربة، والوزن
    # يبقى له تأثير فعلي على الترتيب.
    def _normalize(values: list[float]) -> list[float]:
        lo, hi = min(values), max(values)
        spread = hi - lo
        if spread < 1e-9:
            return [1.0 for _ in values]  # كل القيم متطابقة تقريبًا — منديش وزن مصطنع لأي حد
        return [(v - lo) / spread for v in values]

    all_embed = [s["embed_score"] for s in scored]
    all_color = [s["color_score"] for s in scored]
    embed_norms = _normalize(all_embed)
    color_norms = _normalize(all_color)
    for s, en, cn in zip(scored, embed_norms, color_norms):
        s["embed_norm"] = en
        s["color_norm"] = cn

    def build_result(s):
        c = s["c"]
        embed_norm, color_norm, category_score = s["embed_norm"], s["color_norm"], s["category_score"]
        final_score = W_EMBED_UNIFIED * embed_norm + W_COLOR_UNIFIED * color_norm + W_CATEGORY * category_score
        return {
            "id": c.get("id"),
            "name_en": c.get("name_en"),
            "price": c.get("price"),
            "original_price": c.get("original_price"),
            "discount_pct": c.get("discount_pct"),
            "currency": c.get("currency"),
            "image_url": c.get("image_url"),
            "product_url": c.get("product_url"),
            "store_name_ar": c.get("store_name_ar"),
            "store_name_en": c.get("store_name_en"),
            "embed_score": round(s["embed_score"], 4),
            "color_score": round(s["color_score"], 4),
            "category_score": round(category_score, 4),
            "final_score": round(final_score, 4),
            "color_data_missing": s.get("color_data_missing", False),
            "_category_id": c.get("category_id"),
        }

    all_results = sorted(
        (build_result(s) for s in scored),
        key=lambda r: r["final_score"], reverse=True,
    )
    all_deduped = dedup_by_variant(all_results)

    def apply_caps(items: list[dict], limited_seen: dict, store_seen: dict):
        """يرجّع (accepted, skipped_for_store_cap) — بتطبّق سقف
        الكاتيجوري المحدودة وسقف تنويع المتاجر على قايمة واحدة."""
        accepted, skipped = [], []
        for r in items:
            cid = r["_category_id"]
            if cid in limited_categories:
                n = limited_seen.get(cid, 0)
                if n >= LIMITED_MAX_RESULTS:
                    continue
                limited_seen[cid] = n + 1

            store_key = r.get("store_name_en") or r.get("store_name_ar")
            store_n = store_seen.get(store_key, 0)
            if store_n >= MAX_PER_STORE_IN_RESULTS:
                skipped.append(r)
                continue
            store_seen[store_key] = store_n + 1
            accepted.append(r)
        return accepted, skipped

    # نطبّق سقف الكاتيجوريز المحدودة وسقف تنويع المتاجر على القايمة
    # الموحّدة كلها مرة واحدة (بعد ما هي أصلاً مرتبة تنازليًا بـ
    # final_score). لو بعد الفلترة عددنا لسه أقل من top_k، نضيف اللي
    # اتشالوا بسبب سقف المتجر بس (skipped) — برضه بترتيبهم الأصلي
    # النازل — بدل ما نرجّع نتيجة أقل من المطلوب من غير داعي.
    limited_seen: dict = {}
    store_seen: dict = {}
    accepted, skipped_for_store_cap = apply_caps(all_deduped, limited_seen, store_seen)

    final_results = list(accepted)
    if len(final_results) < top_k:
        for r in skipped_for_store_cap:
            final_results.append(r)
            if len(final_results) >= top_k:
                break

    # ترتيب نهائي: بـ final_score تنازليًا بس — مفيش تقسيم لمجموعات
    # بتتحط فوق بعض بالأولوية. كده رقم الـ match% المعروض للمستخدم
    # بيبقى دايمًا نازل من فوق لتحت، مطابق تمامًا لترتيب الكروت في
    # الشاشة (المشكلة اللي اتصلحت هنا: كان ممكن يظهر 49% فوق 75%).
    final_results.sort(key=lambda r: -r["final_score"])

    final_results = final_results[:top_k]

    for r in final_results:
        r.pop("_category_id", None)

    return jsonify({"results": final_results})