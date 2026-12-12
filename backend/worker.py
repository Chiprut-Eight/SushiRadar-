import asyncio
import json
import os
import sys
import time
from datetime import datetime, timezone
from typing import Any, Optional
import httpx
from dotenv import load_dotenv
from sqlalchemy.orm import Session

# Load .env from both backend/ and workspace root
_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(_BACKEND_DIR, ".env"))
load_dotenv(os.path.join(os.path.dirname(_BACKEND_DIR), ".env"))

getattr(sys.stdout, "reconfigure", lambda **_: None)(encoding="utf-8")

from scrapers.google import GoogleBusinessScraper, is_authentic_sushi_place
from scrapers.wolt import WoltTracker, TenBisTracker, CITY_COORDINATES
from nlp import RankingEngine
from database import engine, SessionLocal
import models
from regions import get_region_by_city
from export_json import update_master_history, format_hebrew_duration

# Dual-SKU ₪0 budget (12 Atmosphere + 12 Enterprise per radar = 48/day total <= 55/day Cloud Quota;
# <= 425/month per SKU per radar = 850 combined < 1,000 free monthly cap per SKU -> ₪0.00 guaranteed)
DAILY_GOOGLE_ATMOSPHERE_LIMIT = 12
DAILY_GOOGLE_ENTERPRISE_LIMIT = 12
DAILY_GOOGLE_REFRESH_LIMIT = DAILY_GOOGLE_ATMOSPHERE_LIMIT

BLACKLISTED_TERMS = [
    "פוקי", "פוקה", "poke", "poké",
    "פירות", "סושי פירות", "מגשי פירות", "פרוטי",
    "סופר המזרח", "ווק טו ווק", "ווק אווי", "מוקפצין", "קאסה איטליאנו", "pizza", "אוניגירי",
    "שווארמה", "פלאפל", "פיצה", "המבורגר", "בורגר", "גלידה",
    "סמבוסק", "שניצליה", "סביח", "קוסקוס", "חומוס",
    "סופרמרקט", "שופרסל", "רמי לוי", "טיב טעם", "מאפייה", "קונדיטוריה",
]


def send_telegram_alert(message: str) -> None:
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN")
    chat_id = os.getenv("TELEGRAM_CHAT_ID")
    if not bot_token or not chat_id:
        return
    try:
        url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
        httpx.post(
            url,
            json={"chat_id": chat_id, "text": message, "parse_mode": "Markdown"},
            timeout=8.0,
        )
    except Exception as e:
        print(f"Failed to send Telegram alert: {e}")


def sync_auto_seeds_file(db: Session, seeds_path: str) -> None:
    all_rests = db.query(models.Restaurant).order_by(models.Restaurant.id.asc()).all()
    seeds_out: list[dict[str, Any]] = []
    for r in all_rests:
        seeds_out.append({
            "id": r.id,
            "name": r.name,
            "query": f"{r.name} {r.city}",
            "city": r.city,
            "address": r.address or "",
            "lat": r.lat,
            "lng": r.lng,
            "google_place_id": r.google_place_id,
            "wolt_slug": r.wolt_slug,
            "tenbis_id": r.tenbis_id,
        })
    with open(seeds_path, "w", encoding="utf-8") as f:
        json.dump(seeds_out, f, ensure_ascii=False, indent=2)


def upsert_reviews_for_restaurant(
    db: Session,
    ai: RankingEngine,
    restaurant_id: int,
    reviews_payload: list[dict[str, Any]],
) -> None:
    for rev_data in reviews_payload:
        content = str(rev_data.get("text") or "").strip()
        if not content:
            continue
        existing = (
            db.query(models.Review)
            .filter(
                models.Review.restaurant_id == restaurant_id,
                models.Review.content == content,
            )
            .first()
        )
        star_val = rev_data.get("rating") if rev_data.get("rating") is not None else rev_data.get("rank")
        star_float: Optional[float] = float(star_val) if star_val is not None else None
        sentiment = ai.analyze_sentiment(content, star_rating=star_float)

        pub_dt = rev_data.get("published_at")
        if not isinstance(pub_dt, datetime):
            pub_dt = None
        weight = ai.calculate_recency_weight(pub_dt) if pub_dt else 1.0

        if existing:
            existing.sentiment_score = sentiment
            existing.weight = weight
            existing.published_at = pub_dt
        else:
            db.add(
                models.Review(
                    restaurant_id=restaurant_id,
                    source=str(rev_data.get("source") or "google"),
                    content=content,
                    sentiment_score=sentiment,
                    weight=weight,
                    published_at=pub_dt,
                )
            )


def _describe_score_change_reasons(old_m: Optional[dict[str, Any]], r: models.Restaurant) -> str:
    """Returns a concise Hebrew explanation of what actually drove a sushi bar's score change."""
    if not old_m:
        return "כניסה חדשה"

    reasons: list[str] = []
    old_g = old_m.get("google_rating")
    new_g = r.google_rating
    old_g_cnt = int(old_m.get("google_ratings_total") or 0)
    new_g_cnt = r.google_ratings_total or 0
    if old_g != new_g and new_g is not None:
        reasons.append(f"גוגל {old_g}⬅️{new_g}" if old_g is not None else f"גוגל {new_g}")
    elif old_g_cnt != new_g_cnt:
        delta = new_g_cnt - old_g_cnt
        reasons.append(f"גוגל ({'+' if delta > 0 else ''}{delta} ביקורות)")

    old_w = old_m.get("wolt_rating")
    new_w = r.wolt_rating
    if old_w != new_w and new_w is not None:
        reasons.append(f"Wolt {old_w}⬅️{new_w}" if old_w is not None else f"Wolt חדש {new_w}")

    old_tb = old_m.get("tenbis_rating")
    new_tb = r.tenbis_rating
    if old_tb != new_tb and new_tb is not None:
        reasons.append(f"תן ביס {old_tb}⬅️{new_tb}" if old_tb is not None else f"תן ביס חדש {new_tb}")

    old_revs = int(old_m.get("total_reviews") or 0)
    new_revs = r.total_reviews or 0
    if new_revs > old_revs:
        reasons.append(f"+{new_revs - old_revs} ביקורות טקסט")

    if not reasons:
        return "דעיכת טריות ביקורות"
    return ", ".join(reasons)


def _oldest_google_sync_key(rest: Any) -> tuple[int, int, float, int]:
    return (
        0 if not rest.google_place_id else 1,
        0 if rest.google_synced_at is None else 1,
        rest.google_synced_at.timestamp() if rest.google_synced_at else 0.0,
        rest.id,
    )


def _pick_unique(candidates: list[Any], count: int, used_ids: set[int]) -> set[int]:
    picked: set[int] = set()
    for item in candidates:
        if len(picked) >= count:
            break
        if item.id not in used_ids:
            used_ids.add(item.id)
            picked.add(item.id)
    return picked


def select_tiered_google_refresh_batches(
    all_restaurants: list[Any],
    atmosphere_limit: int = DAILY_GOOGLE_ATMOSPHERE_LIMIT,
    enterprise_limit: int = DAILY_GOOGLE_ENTERPRISE_LIMIT,
) -> tuple[set[int], set[int], str]:
    """
    Dynamically allocates Atmosphere and Enterprise Google refresh slots across all ranked venues
    (no fixed total-venue cap):
    - Transition Mode (while any venue has opening_hours_json is None):
      Atmosphere: 4 Top-12 + 8 missing-hours backfill (rollover to older tiers if needed).
      Enterprise: up to 8 remaining missing-hours + Top-50/rest.
    - Automatic Steady-State 5/3/4 Mode (once all venues have opening_hours_json synced):
      Atmosphere: 5 Top-15 + 3 (#16-#50 + regional #1s) + 4 rest of table.
      Enterprise: 4 Top-15 + 4 (#16-#50 + regional #1s) + 4 rest of table (disjoint IDs).
    """
    if not all_restaurants:
        return set(), set(), "ללא נתונים"

    ranked = sorted(
        all_restaurants,
        key=lambda r: (-(float(r.bayesian_average or 0.0)), r.id),
    )

    regional_leader_ids: set[int] = set()
    seen_regions: set[str] = set()
    for r in ranked:
        reg = getattr(r, "region", None)
        if reg and reg not in seen_regions:
            seen_regions.add(reg)
            regional_leader_ids.add(r.id)

    tier1_top12 = ranked[:12]
    tier1_top15 = ranked[:15]
    tier2_pool = list(ranked[15:50]) + [r for r in ranked[50:] if r.id in regional_leader_ids]
    tier3_pool = [r for r in ranked[50:] if r.id not in regional_leader_ids]
    missing_hours = [r for r in ranked if getattr(r, "opening_hours_json", None) is None]

    used_atmo: set[int] = set()
    if missing_hours:
        tier_mode_label = "מעבר (4 טופ-12 + 8 השלמת שעות)"
        used_atmo |= _pick_unique(sorted(tier1_top12, key=_oldest_google_sync_key), min(4, atmosphere_limit), used_atmo)
        used_atmo |= _pick_unique(missing_hours, atmosphere_limit - len(used_atmo), used_atmo)
    else:
        tier_mode_label = "שגרה אוטומטית (5 טופ-15 / 3 טופ-16–50 / 4 שאר הטבלה)"
        used_atmo |= _pick_unique(sorted(tier1_top15, key=_oldest_google_sync_key), min(5, atmosphere_limit), used_atmo)
        used_atmo |= _pick_unique(sorted(tier2_pool, key=_oldest_google_sync_key), min(3, atmosphere_limit - len(used_atmo)), used_atmo)
        used_atmo |= _pick_unique(sorted(tier3_pool, key=_oldest_google_sync_key), min(4, atmosphere_limit - len(used_atmo)), used_atmo)

    if len(used_atmo) < atmosphere_limit:
        for pool in (tier2_pool, tier3_pool, ranked):
            if len(used_atmo) >= atmosphere_limit:
                break
            used_atmo |= _pick_unique(sorted(pool, key=_oldest_google_sync_key), atmosphere_limit - len(used_atmo), used_atmo)

    used_all = set(used_atmo)
    enterprise_ids: set[int] = set()
    ent_missing = [r for r in missing_hours if r.id not in used_all and getattr(r, "google_place_id", None)]

    if ent_missing:
        ent_picked = _pick_unique(ent_missing, min(8, enterprise_limit), used_all)
        enterprise_ids |= ent_picked
    else:
        for pool, quota in ((tier1_top15, 4), (tier2_pool, 4), (tier3_pool, 4)):
            eligible = [r for r in sorted(pool, key=_oldest_google_sync_key) if getattr(r, "google_place_id", None)]
            enterprise_ids |= _pick_unique(eligible, min(quota, enterprise_limit - len(enterprise_ids)), used_all)

    if len(enterprise_ids) < enterprise_limit:
        top50_ent = [r for r in sorted(ranked[:50], key=_oldest_google_sync_key) if getattr(r, "google_place_id", None)]
        rest_ent = [r for r in sorted(ranked[50:], key=_oldest_google_sync_key) if getattr(r, "google_place_id", None)]
        for pool in (top50_ent, rest_ent):
            if len(enterprise_ids) >= enterprise_limit:
                break
            enterprise_ids |= _pick_unique(pool, enterprise_limit - len(enterprise_ids), used_all)

    return used_atmo, enterprise_ids, tier_mode_label


def _merge_google_meta_json(existing_raw: Optional[str], incoming_meta: Optional[dict[str, Any]], overwrite_all: bool) -> str:
    if overwrite_all or not existing_raw:
        return json.dumps(incoming_meta or {}, ensure_ascii=False)
    try:
        merged = json.loads(existing_raw)
        if not isinstance(merged, dict):
            merged = {}
    except (TypeError, json.JSONDecodeError):
        merged = {}
    if incoming_meta:
        merged.update(incoming_meta)
    return json.dumps(merged, ensure_ascii=False)


def run_daily_scan_sync() -> None:
    """
    Deterministic Daily Scan for SushiRadar:
    1. Ensures all seeds exist in DB (filtering out Poke & non-sushi venues).
    2. Refreshes up to DAILY_GOOGLE_REFRESH_LIMIT (12) oldest-synced sushi businesses from Google Places API (New).
    3. Refreshes Wolt & 10Bis ratings + customer reviews for ALL businesses by locked identifiers.
    4. Recalculates scores, updates `auto_seeds.json`, and sends the daily Telegram report.
    """
    print("==================================================")
    print("[SushiRadar] Starting Deterministic Daily Scan...")
    print("==================================================")

    models.ensure_schema_columns(engine)
    db: Session = SessionLocal()
    google_client = GoogleBusinessScraper()
    today_ymd = int(datetime.now(timezone.utc).strftime("%Y%m%d"))
    if os.getenv("GITHUB_EVENT_NAME") == "schedule" and google_client.has_scanned_today(today_ymd):
        print(f"[ScheduleGuard] Daily scan already completed for {today_ymd}. Skipping delayed duplicate cron.")
        db.close()
        return

    wolt = WoltTracker()
    tenbis = TenBisTracker()
    ai = RankingEngine()

    seeds_path = os.path.join(_BACKEND_DIR, "auto_seeds.json")
    seed_targets: list[dict[str, Any]] = []
    if os.path.exists(seeds_path):
        try:
            with open(seeds_path, "r", encoding="utf-8") as f:
                seed_targets = json.load(f)
            print(f"Loaded {len(seed_targets)} targets from {seeds_path}")
        except Exception as e:
            print(f"Error loading seeds: {e}")

    start_time = time.time()

    prev_ordered = (
        db.query(models.Restaurant)
        .order_by(models.Restaurant.bayesian_average.desc(), models.Restaurant.id.asc())
        .all()
    )
    prev_ranks: dict[int, int] = {r.id: idx for idx, r in enumerate(prev_ordered, 1)}
    prev_scores: dict[int, float] = {r.id: float(r.bayesian_average or 0.0) for r in prev_ordered}
    prev_metrics: dict[int, dict[str, Any]] = {
        r.id: {
            "google_rating": r.google_rating,
            "google_ratings_total": r.google_ratings_total or 0,
            "wolt_rating": r.wolt_rating,
            "tenbis_rating": r.tenbis_rating,
            "total_reviews": r.total_reviews or 0,
        }
        for r in prev_ordered
    }

    # 1. Ensure any newly added seed in auto_seeds.json exists in DB
    for target in seed_targets:
        s_name = str(target.get("name") or "").strip()
        s_city = str(target.get("city") or "").strip()
        if not s_name or not s_city:
            continue
        if any(term in s_name.lower() for term in BLACKLISTED_TERMS):
            continue

        target_pid = target.get("google_place_id")
        platform_key = f"{s_name}_{s_city}".replace(" ", "_")

        rest: Optional[models.Restaurant] = None
        if target_pid:
            rest = db.query(models.Restaurant).filter(models.Restaurant.google_place_id == str(target_pid)).first()
        if not rest:
            rest = (
                db.query(models.Restaurant)
                .filter(
                    (models.Restaurant.platform_id == platform_key)
                    | ((models.Restaurant.name == s_name) & (models.Restaurant.city == s_city))
                )
                .first()
            )

        if not rest:
            city_coords = CITY_COORDINATES.get(s_city, (32.0853, 34.7818))
            rest = models.Restaurant(
                name=s_name,
                city=s_city,
                region=get_region_by_city(s_city) or "center",
                platform_id=platform_key,
                address=str(target.get("address") or ""),
                lat=float(target["lat"]) if isinstance(target.get("lat"), (int, float)) else city_coords[0],
                lng=float(target["lng"]) if isinstance(target.get("lng"), (int, float)) else city_coords[1],
                google_place_id=str(target_pid) if target_pid else None,
                wolt_slug=str(target["wolt_slug"]) if target.get("wolt_slug") else None,
                tenbis_id=int(target["tenbis_id"]) if target.get("tenbis_id") else None,
            )
            db.add(rest)
        else:
            if not rest.google_place_id and target_pid:
                rest.google_place_id = str(target_pid)
            if not rest.wolt_slug and target.get("wolt_slug"):
                rest.wolt_slug = str(target["wolt_slug"])
            if not rest.tenbis_id and target.get("tenbis_id"):
                rest.tenbis_id = int(target["tenbis_id"])
    db.commit()

    # 2. Dynamically select tiered Google refresh batches across Atmosphere + Enterprise SKUs
    all_restaurants = db.query(models.Restaurant).all()
    atmosphere_ids, enterprise_ids, tier_mode_label = select_tiered_google_refresh_batches(
        all_restaurants,
        atmosphere_limit=DAILY_GOOGLE_ATMOSPHERE_LIMIT,
        enterprise_limit=DAILY_GOOGLE_ENTERPRISE_LIMIT,
    )

    atmosphere_refreshed_count = 0
    enterprise_refreshed_count = 0
    closed_warnings: list[str] = []
    address_warnings: list[str] = []
    success_count = 0
    failure_count = 0

    for rest in all_restaurants:
        try:
            is_atmo = rest.id in atmosphere_ids
            is_ent = rest.id in enterprise_ids and bool(rest.google_place_id)
            if (is_atmo or is_ent) and google_client.api_key:
                g_data: Optional[dict[str, Any]] = None
                if is_atmo:
                    if rest.google_place_id:
                        g_data = google_client.get_place_by_id(rest.google_place_id, city=rest.city)
                    else:
                        g_data = google_client.search_place(
                            f"{rest.name} {rest.address or ''} {rest.city}".strip(),
                            city=rest.city,
                            target_lat=rest.lat,
                            target_lng=rest.lng,
                        )
                elif rest.google_place_id:
                    g_data = google_client.get_place_enterprise_by_id(rest.google_place_id, city=rest.city)

                if g_data:
                    if g_data.get("business_status") == "CLOSED_PERMANENTLY":
                        closed_warnings.append(f"{rest.name} ({rest.city}) דווח כסגור לצמיתות בגוגל")
                    elif g_data.get("business_status") == "CLOSED_TEMPORARILY":
                        closed_warnings.append(f"{rest.name} ({rest.city}) דווח כסגור זמנית בגוגל — נא לבדוק")
                    elif not is_authentic_sushi_place(g_data):
                        closed_warnings.append(f"{rest.name} ({rest.city}) אינו עומד בחוק הסושי האמיתי — נא לבדוק")
                    else:
                        if g_data.get("place_id"):
                            rest.google_place_id = str(g_data["place_id"])
                        if g_data.get("rating") is not None:
                            rest.google_rating = float(g_data["rating"])
                        if g_data.get("user_ratings_total"):
                            rest.google_ratings_total = int(g_data["user_ratings_total"])
                        if g_data.get("lat") and g_data.get("lng"):
                            rest.lat = float(g_data["lat"])
                            rest.lng = float(g_data["lng"])
                        if not rest.address and g_data.get("address"):
                            rest.address = str(g_data["address"])
                        if is_atmo:
                            upsert_reviews_for_restaurant(db, ai, rest.id, g_data.get("reviews") or [])
                        rest.opening_hours_json = json.dumps(
                            g_data.get("opening_hours") or {}, ensure_ascii=False
                        )
                        rest.google_meta_json = _merge_google_meta_json(
                            rest.google_meta_json, g_data.get("google_meta"), overwrite_all=is_atmo
                        )
                        rest.google_synced_at = datetime.now(timezone.utc)
                        if is_atmo:
                            atmosphere_refreshed_count += 1
                        else:
                            enterprise_refreshed_count += 1

            w_data: Optional[dict[str, Any]] = None
            if rest.wolt_slug:
                w_data = wolt.get_venue_by_slug(
                    rest.wolt_slug, rest.city, target_lat=rest.lat, target_lng=rest.lng
                )
            else:
                w_data = wolt.search_venue(
                    rest.name,
                    rest.city,
                    target_lat=rest.lat,
                    target_lng=rest.lng,
                    target_address=rest.address or "",
                )
                if w_data and w_data.get("slug"):
                    rest.wolt_slug = str(w_data["slug"])

            if w_data and w_data.get("rating") is not None:
                rest.wolt_rating = float(w_data["rating"])

            tb_data: Optional[dict[str, Any]] = None
            if rest.tenbis_id:
                tb_data = tenbis.get_restaurant_by_id(
                    rest.tenbis_id, rest.city, target_lat=rest.lat, target_lng=rest.lng
                )
            else:
                tb_data = tenbis.search_restaurant(
                    rest.name,
                    rest.city,
                    target_lat=rest.lat,
                    target_lng=rest.lng,
                    target_address=rest.address or "",
                )
                if tb_data and tb_data.get("restaurantId"):
                    rest.tenbis_id = int(tb_data["restaurantId"])

            if tb_data:
                if tb_data.get("rating"):
                    rest.tenbis_rating = float(tb_data["rating"])
                tb_id = int(tb_data.get("restaurantId") or 0)
                if tb_id > 0:
                    tb_revs = tenbis.fetch_reviews(tb_id)
                    upsert_reviews_for_restaurant(db, ai, rest.id, tb_revs)

            if not rest.address:
                address_warnings.append(f"חסרה כתובת עבור '{rest.name}' ({rest.city})")

            db.flush()

            all_revs = db.query(models.Review).filter(models.Review.restaurant_id == rest.id).all()
            eff_g_rating = float(rest.google_rating) if rest.google_rating is not None else 3.5
            eff_g_total = rest.google_ratings_total or 0
            eff_wolt = float(rest.wolt_rating or 0.0)
            eff_tenbis = float(rest.tenbis_rating or 0.0)

            rest.last_score = ai.calculate_net_sentiment_score(all_revs)
            rest.total_reviews = len(all_revs)
            rest.bayesian_average = ai.calculate_final_radar_score(
                google_rating=eff_g_rating,
                google_ratings_total=eff_g_total,
                recent_reviews=all_revs,
                wolt_rating=eff_wolt,
                tenbis_rating=eff_tenbis,
                social_volume=len(all_revs),
            )
            rest.updated_at = datetime.now(timezone.utc)
            success_count += 1
        except Exception as e:
            failure_count += 1
            print(f"Error processing {rest.name} ({rest.city}): {e}")

    db.commit()
    google_client.mark_scanned_today(today_ymd)
    sync_auto_seeds_file(db, seeds_path)

    google_refreshed_count = atmosphere_refreshed_count + enterprise_refreshed_count
    duration_mins = (time.time() - start_time) / 60.0
    print(f"Daily Scan Completed in {duration_mins:.1f} minutes (Google Places refreshed: {google_refreshed_count}).")

    top_master = (
        db.query(models.Restaurant)
        .order_by(models.Restaurant.bayesian_average.desc(), models.Restaurant.id.asc())
        .first()
    )
    regions = ["north", "center", "south", "sharon", "shfela"]
    region_labels = {
        "north": "צפון",
        "center": "מרכז",
        "south": "דרום",
        "sharon": "שרון",
        "shfela": "שפלה",
    }

    regional_masters_text = ""
    for r in regions:
        r_master = (
            db.query(models.Restaurant)
            .filter(models.Restaurant.region == r)
            .order_by(models.Restaurant.bayesian_average.desc(), models.Restaurant.id.asc())
            .first()
        )
        if r_master:
            regional_masters_text += f"• *{region_labels[r]}*: {r_master.name} ({r_master.city}) — `{r_master.bayesian_average}%`\n"

    master_info = f"{top_master.name} ({top_master.city}) — `{top_master.bayesian_average}%`" if top_master else "אין נתונים"

    reign_summary_text = ""
    if top_master:
        try:
            history_path = os.path.join(_BACKEND_DIR, "..", "frontend", "src", "data", "master_history.json")
            top_master_dict = {
                "platform_id": top_master.platform_id,
                "name": top_master.name,
                "city": top_master.city,
                "address": top_master.address or "",
                "bayesian_average": top_master.bayesian_average,
            }
            history_data = update_master_history(top_master_dict, history_path)
            reigns = history_data.get("reigns", [])
            if reigns:
                current_reign = reigns[-1]
                cur_dur_str = format_hebrew_duration(current_reign.get("duration_seconds", 0))
                past_reigns = [
                    r for r in reigns[:-1]
                    if r.get("platform_id") == top_master.platform_id
                    or (r.get("name") == top_master.name and r.get("city") == top_master.city)
                ]
                reign_summary_text = f"⏱️ *רצף נוכחי בפסגה:* {cur_dur_str}\n"
                if past_reigns:
                    past_secs = sum(r.get("duration_seconds", 0) for r in past_reigns)
                    past_dur_str = format_hebrew_duration(past_secs)
                    reign_summary_text += f"📜 *היסטוריה קודמת בפסגה:* {past_dur_str} ({len(past_reigns)} קדנציות בעבר)\n"
                if len(reigns) > 1:
                    prev_master = reigns[-2]
                    prev_dur_str = format_hebrew_duration(prev_master.get("duration_seconds", 0))
                    reign_summary_text += f"🥋 *הסושי מאסטר הקודם:* {prev_master.get('name')} ({prev_master.get('city')}) — שמר על התואר {prev_dur_str}\n"
        except Exception as e:
            print(f"Error building reign summary: {e}")

    warnings_text = ""
    combined_warnings = closed_warnings + address_warnings
    if combined_warnings:
        warnings_text = f"\n⚠️ *התראות ({len(combined_warnings)}):*\n"
        for w in combined_warnings[:10]:
            warnings_text += f"- {w}\n"

    new_ordered = (
        db.query(models.Restaurant)
        .order_by(models.Restaurant.bayesian_average.desc(), models.Restaurant.id.asc())
        .all()
    )
    real_movements: list[tuple[float, int, str]] = []
    domino_count = 0
    for new_rank, r in enumerate(new_ordered, 1):
        old_rank = prev_ranks.get(r.id)
        old_score = round(prev_scores.get(r.id, float(r.bayesian_average or 0.0)), 1)
        new_score = round(float(r.bayesian_average or 0.0), 1)
        score_diff = round(new_score - old_score, 1)
        score_changed = abs(score_diff) >= 0.05

        if old_rank is None:
            real_movements.append(
                (999.0, 999, f"🆕 *{r.name}* ({r.city}): נכנסה למקום #{new_rank} (`{new_score}%`)")
            )
        elif score_changed:
            reason_str = _describe_score_change_reasons(prev_metrics.get(r.id), r)
            if old_rank != new_rank:
                rank_diff = old_rank - new_rank
                if rank_diff > 0:
                    line = (
                        f"🟢 *{r.name}* ({r.city}): #{old_rank} ⬅️ #{new_rank} "
                        f"(+{rank_diff} | `{old_score}%` ⬅️ `{new_score}%` | {reason_str})"
                    )
                else:
                    line = (
                        f"🔴 *{r.name}* ({r.city}): #{old_rank} ⬅️ #{new_rank} "
                        f"({rank_diff} | `{old_score}%` ⬅️ `{new_score}%` | {reason_str})"
                    )
                real_movements.append((abs(score_diff), abs(rank_diff), line))
            else:
                dot = "🟢" if score_diff > 0 else "🔴"
                line = (
                    f"{dot} *{r.name}* ({r.city}): נשארה במקום #{new_rank} "
                    f"(`{old_score}%` ⬅️ `{new_score}%` | {reason_str})"
                )
                real_movements.append((abs(score_diff), 0, line))
        elif old_rank != new_rank:
            domino_count += 1

    real_movements.sort(key=lambda x: (x[0], x[1]), reverse=True)
    if real_movements:
        shown_moves = [m[2] for m in real_movements[:15]]
        extra_moves = (
            f"\n...ועוד {len(real_movements) - 15} שינויי ציון נוספים."
            if len(real_movements) > 15
            else ""
        )
        domino_line = (
            f"\n🁢 *אפקט הדומינו:* עוד `{domino_count}` סושיות זזו במיקום בטבלה (ללא שינוי בציון שלהן)."
        )
        movements_text = (
            f"📈 *שינויים אמיתיים הבוקר ({len(real_movements)} סושיות שהציון שלהן השתנה):*\n"
            + "\n".join(shown_moves)
            + f"{extra_moves}{domino_line}\n"
        )
    elif domino_count > 0:
        movements_text = (
            f"📈 *שינויים אמיתיים הבוקר:*\n"
            f"➖ לא היו שינויי ציון הבוקר.\n"
            f"🁢 *אפקט הדומינו:* `{domino_count}` סושיות זזו במיקום בטבלה.\n"
        )
    else:
        movements_text = (
            "📈 *שינויים אמיתיים הבוקר:*\n"
            "➖ לא הייתה שום תנועה בדירוגים הבוקר (הטבלה יציבה ללא שינויי ציון או מיקום).\n"
        )

    usage = google_client.get_monthly_usage()
    hours_synced_count = sum(1 for r in new_ordered if r.opening_hours_json is not None)
    hours_real_count = sum(
        1 for r in new_ordered if r.opening_hours_json and r.opening_hours_json != "{}"
    )
    quota_line = (
        f"• שכבות סריקה: {tier_mode_label}\n"
        f"• שעות פעילות מגוגל: `{hours_real_count}/{len(new_ordered)}` עסקים (נסרקו `{hours_synced_count}/{len(new_ordered)}`)\n"
        f"• רענוני גוגל הלילה: {atmosphere_refreshed_count} מלאים (Atmosphere) + {enterprise_refreshed_count} דירוג/שעות (Enterprise)\n"
        f"• מכסות סושי רדאר החודש (`₪0`): Atmosphere `{usage.get('atmosphere', 0)}/425` | Enterprise `{usage.get('enterprise', 0)}/425`\n"
    )

    telegram_report = (
        f"🍣 *SushiRadar — דו\"ח סריקה יומי רשמי*\n\n"
        f"📊 *סיכום סריקה:*\n"
        f"• עודכנו בהצלחה: {success_count} סושיות (סה\"כ {google_refreshed_count} רועננו מגוגל הלילה)\n"
        f"{quota_line}"
        f"• שגיאות: {failure_count} | משך: {duration_mins:.1f} דק'\n"
        f"{warnings_text}\n"
        f"🏆 *הסושי מאסטר הארצי להיום:*\n"
        f"👉 *{master_info}*\n"
        f"{reign_summary_text}\n"
        f"📍 *הסושי מאסטרים באזורים:*\n"
        f"{regional_masters_text}\n"
        f"{movements_text}\n"
        f"🌐 האתר מעודכן: [SushiRadar Live](https://sushiradar-app.web.app)"
    )

    send_telegram_alert(telegram_report)
    print("Telegram report dispatched.")
    db.close()


async def run_daily_scan() -> None:
    await asyncio.to_thread(run_daily_scan_sync)


if __name__ == "__main__":
    run_daily_scan_sync()
