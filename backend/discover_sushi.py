import os
import re
import sys
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Optional
from dotenv import load_dotenv

_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(_BACKEND_DIR, ".env"))
load_dotenv(os.path.join(os.path.dirname(_BACKEND_DIR), ".env"))

getattr(sys.stdout, "reconfigure", lambda **_: None)(encoding="utf-8")

from database import Base, engine, SessionLocal
import models
from regions import get_region_by_city
from scrapers.google import (
    GoogleBusinessScraper,
    clean_sushi_display_name,
    is_authentic_sushi_place,
    is_vegan_only_sushi,
)
from scrapers.wolt import WoltTracker, TenBisTracker, CITY_COORDINATES
from nlp import RankingEngine
from worker import sync_auto_seeds_file, upsert_reviews_for_restaurant
from export_json import export_all

# Major Israeli cities & sushi hubs (~42 batch SearchText calls -> ~250-350 verified venues in 1 run!)
DISCOVERY_CITIES: list[str] = [
    "תל אביב", "ירושלים", "חיפה", "ראשון לציון", "פתח תקווה",
    "אשדוד", "נתניה", "באר שבע", "חולון", "בת ים",
    "רמת גן", "גבעתיים", "הרצליה", "כפר סבא", "רעננה",
    "הוד השרון", "רמת השרון", "מודיעין", "רחובות", "נס ציונה",
    "אשקלון", "חדרה", "קרית ביאליק", "קרית מוצקין", "קרית אתא",
    "נהריה", "עכו", "כרמיאל", "טבריה", "עפולה",
    "קרית אונו", "יהוד-מונוסון", "אור יהודה", "ראש העין", "יבנה",
    "קרית גת", "אילת", "זכרון יעקב", "יקנעם", "לוד",
    "רמלה", "שוהם",
]

# Extra focused queries for high-density cities to maximize top-venue coverage
EXTRA_DISCOVERY_QUERIES: list[tuple[str, str]] = [
    ("סושי בצפון תל אביב", "תל אביב"),
    ("סושי ביפו ובפלורנטין תל אביב", "תל אביב"),
    ("סושי בהרצליה פיתוח", "הרצליה"),
    ("סושי ברמת החייל תל אביב", "תל אביב"),
    ("סושי בקריות", "קרית ביאליק"),
    ("סושי בקיסריה ובבנימינה", "קיסריה"),
    ("סושי ברמת ישי ובטבעון", "רמת ישי"),
    ("סושי במרכז ירושלים", "ירושלים"),
    ("מסעדה יפנית בתל אביב", "תל אביב"),
    ("סושי בר תל אביב", "תל אביב"),
    ("אומקאסה תל אביב", "תל אביב"),
    ("מסעדה יפנית בהרצליה", "הרצליה"),
    ("מסעדה יפנית בירושלים", "ירושלים"),
    ("מסעדה יפנית בחיפה", "חיפה"),
]

CANONICAL_CITY_ALIASES: dict[str, str] = {
    "תל אביב-יפו": "תל אביב",
    "תל אביב יפו": "תל אביב",
    "יפו": "תל אביב",
    "פתח תקוה": "פתח תקווה",
    "קריית אונו": "קרית אונו",
    "קריית אתא": "קרית אתא",
    "קריית ביאליק": "קרית ביאליק",
    "קריית מוצקין": "קרית מוצקין",
    "קריית ים": "קרית ים",
    "קריית גת": "קרית גת",
    "קריית מלאכי": "קרית מלאכי",
    "קריית שמונה": "קרית שמונה",
    "קריית טבעון": "קרית טבעון",
    "יהוד מונוסון": "יהוד-מונוסון",
    "יהוד": "יהוד-מונוסון",
    "מודיעין-מכבים-רעות": "מודיעין",
    "פרדס חנה כרכור": "פרדס חנה-כרכור",
    "זיכרון יעקב": "זכרון יעקב",
    "קדימה": "קדימה צורן",
    "בנימינה-גבעת עדה": "בנימינה",
    "מעלות-תרשיחא": "מעלות תרשיחא",
    "יקנעם עילית": "יקנעם",
    "דלית אל כרמל": "דאלית אל-כרמל",
}


def extract_city_from_formatted_address(formatted: str, fallback_city: str) -> str:
    """Extracts the canonical Israeli city name from Google's formattedAddress."""
    parts = [p.strip() for p in formatted.split(",") if p.strip()]
    for part in reversed(parts):
        clean = re.sub(r"\s+\d{5,7}$", "", part).strip()
        if not clean or any(skip in clean for skip in ("ישראל", "Israel", "מחוז", "נפת")):
            continue
        if re.match(r"^\d{5,7}$", clean):
            continue
        canonical = CANONICAL_CITY_ALIASES.get(clean, clean)
        if get_region_by_city(canonical):
            return canonical
    return CANONICAL_CITY_ALIASES.get(fallback_city, fallback_city)


def build_unique_display_name(raw_name: str, street_addr: str, used_keys: set[str], city: str) -> str:
    """Keeps clean name normally; appends street/branch tag only if name+city already exists."""
    candidate = raw_name.strip()
    if f"{candidate}_{city}" not in used_keys:
        return candidate
    if street_addr:
        short_street = street_addr.split(",")[0].strip()
        if short_street and short_street not in candidate:
            branched = f"{candidate} - {short_street}"
            if f"{branched}_{city}" not in used_keys:
                return branched
    return candidate


def discover_and_build_sushi_db(min_google_reviews: int = 15) -> None:
    print("==================================================")
    print("[SushiRadar] Starting Verified Sushi Discovery...")
    print("==================================================")

    Base.metadata.create_all(bind=engine)
    models.ensure_schema_columns(engine)
    db = SessionLocal()
    google_client = GoogleBusinessScraper()
    wolt = WoltTracker()
    tenbis = TenBisTracker()
    ai = RankingEngine()

    if not google_client.api_key:
        print("ABORTED: GOOGLE_PLACES_API_KEY is missing from environment/.env.")
        db.close()
        return

    discovered_by_pid: dict[str, dict[str, Any]] = {}
    rejected_poke_or_invalid = 0
    rejected_low_reviews = 0

    query_plan: list[tuple[str, str]] = [(f"סושי ב{city}", city) for city in DISCOVERY_CITIES]
    query_plan.extend(EXTRA_DISCOVERY_QUERIES)

    for q_text, fallback_city in query_plan:
        batch = google_client.search_places_batch(q_text, max_results=20)
        print(f"Query '{q_text}' -> returned {len(batch)} places")
        for p in batch:
            pid = str(p.get("place_id") or "")
            if not pid:
                continue
            if not is_authentic_sushi_place(p):
                rejected_poke_or_invalid += 1
                continue
            if int(p.get("user_ratings_total") or 0) < min_google_reviews:
                rejected_low_reviews += 1
                continue
            resolved_city = extract_city_from_formatted_address(p.get("formatted_address") or "", fallback_city)
            if not get_region_by_city(resolved_city):
                continue
            p["resolved_city"] = resolved_city
            if pid not in discovered_by_pid:
                discovered_by_pid[pid] = p

    print(
        f"\nDiscovery Summary: {len(discovered_by_pid)} unique verified sushi venues "
        f"(filtered out: {rejected_poke_or_invalid} non-sushi/poke/closed, {rejected_low_reviews} <{min_google_reviews} reviews)."
    )

    used_name_city_keys: set[str] = set()
    for r in db.query(models.Restaurant).all():
        used_name_city_keys.add(f"{r.name}_{r.city}")

    added_count = 0
    updated_count = 0
    now_utc = datetime.now(timezone.utc)

    for pid, g_data in discovered_by_pid.items():
        city = str(g_data["resolved_city"])
        region = get_region_by_city(city) or "center"
        street_addr = str(g_data.get("address") or "")
        official_name = str(g_data.get("official_name") or "").strip()
        vegan_flag = 1 if is_vegan_only_sushi(official_name) else 0
        cleaned_name = clean_sushi_display_name(official_name, city)

        existing: Optional[models.Restaurant] = (
            db.query(models.Restaurant).filter(models.Restaurant.google_place_id == pid).first()
        )
        if not existing:
            display_name = build_unique_display_name(cleaned_name, street_addr, used_name_city_keys, city)
            platform_key = f"{display_name}_{city}".replace(" ", "_")
            if db.query(models.Restaurant).filter(models.Restaurant.platform_id == platform_key).first():
                platform_key = f"{display_name}_{city}_{pid[-6:]}".replace(" ", "_")
            used_name_city_keys.add(f"{display_name}_{city}")

            default_coords = CITY_COORDINATES.get(city, (32.0853, 34.7818))
            lat = float(g_data["lat"]) if g_data.get("lat") else default_coords[0]
            lng = float(g_data["lng"]) if g_data.get("lng") else default_coords[1]

            existing = models.Restaurant(
                name=display_name,
                city=city,
                region=region,
                platform_id=platform_key,
                address=street_addr,
                lat=lat,
                lng=lng,
                google_place_id=pid,
                google_rating=float(g_data["rating"]) if g_data.get("rating") is not None else 4.2,
                google_ratings_total=int(g_data.get("user_ratings_total") or 0),
                is_vegan_only=vegan_flag,
                google_synced_at=now_utc,
                updated_at=now_utc,
            )
            db.add(existing)
            db.flush()
            added_count += 1
        else:
            existing.region = region
            if street_addr and not existing.address:
                existing.address = street_addr
            if g_data.get("rating") is not None:
                existing.google_rating = float(g_data["rating"])
            if g_data.get("user_ratings_total"):
                existing.google_ratings_total = int(g_data["user_ratings_total"])
            existing.google_synced_at = now_utc
            existing.updated_at = now_utc
            updated_count += 1

        # Enrich with Wolt & 10Bis (free, unlimited)
        w_data = wolt.search_venue(
            existing.name,
            existing.city,
            target_lat=existing.lat,
            target_lng=existing.lng,
            target_address=existing.address or "",
        )
        if w_data:
            if w_data.get("slug"):
                existing.wolt_slug = str(w_data["slug"])
            if w_data.get("rating") is not None:
                existing.wolt_rating = float(w_data["rating"])

        tb_data = tenbis.search_restaurant(
            existing.name,
            existing.city,
            target_lat=existing.lat,
            target_lng=existing.lng,
            target_address=existing.address or "",
        )
        tb_reviews: list[dict[str, Any]] = []
        if tb_data:
            tb_id = int(tb_data.get("restaurantId") or 0)
            if tb_id > 0:
                existing.tenbis_id = tb_id
                if tb_data.get("rating"):
                    existing.tenbis_rating = float(tb_data["rating"])
                tb_reviews = tenbis.fetch_reviews(tb_id)

        upsert_reviews_for_restaurant(
            db, ai, existing.id, list(g_data.get("reviews") or []) + tb_reviews
        )
        db.flush()

        all_revs = db.query(models.Review).filter(models.Review.restaurant_id == existing.id).all()
        eff_g = float(existing.google_rating) if existing.google_rating is not None else 3.5
        eff_n = existing.google_ratings_total or 0
        existing.last_score = ai.calculate_net_sentiment_score(all_revs)
        existing.total_reviews = len(all_revs)
        existing.bayesian_average = ai.calculate_final_radar_score(
            google_rating=eff_g,
            google_ratings_total=eff_n,
            recent_reviews=all_revs,
            wolt_rating=float(existing.wolt_rating or 0.0),
            tenbis_rating=float(existing.tenbis_rating or 0.0),
            social_volume=len(all_revs),
        )

    db.commit()
    seeds_path = os.path.join(_BACKEND_DIR, "auto_seeds.json")
    sync_auto_seeds_file(db, seeds_path)

    # Verification summary
    all_rows = (
        db.query(models.Restaurant)
        .order_by(models.Restaurant.bayesian_average.desc(), models.Restaurant.id.asc())
        .all()
    )
    unique_pids = {r.google_place_id for r in all_rows if r.google_place_id}
    region_counts = Counter(r.region for r in all_rows)

    print(f"\nSaved to DB -> Added: {added_count}, Updated: {updated_count}, Total: {len(all_rows)}")
    print(f"Unique Google place_ids: {len(unique_pids)} / {len(all_rows)}")
    print("Regions breakdown:", dict(region_counts))
    print("\nTop 10 SushiRadar Rankings:")
    for idx, r in enumerate(all_rows[:10], 1):
        print(
            f"  #{idx:2d} | {r.name} ({r.city}) | Score={r.bayesian_average}% | "
            f"G={r.google_rating} ({r.google_ratings_total}) | Wolt={r.wolt_rating} | 10Bis={r.tenbis_rating}"
        )

    usage = google_client.get_monthly_usage()
    print(f"\nMonthly quota ledger in SushiRadar: {usage}")
    db.close()
    export_all()
    print("Exported restaurants_data.json & master_history.json successfully.")


if __name__ == "__main__":
    discover_and_build_sushi_db()
