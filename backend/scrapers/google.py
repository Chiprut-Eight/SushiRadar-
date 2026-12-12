import json
import math
import os
import re
from datetime import datetime, timezone
from typing import Any, Optional
import httpx
from dotenv import load_dotenv

# Load .env from backend/ or workspace root
_BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load_dotenv(os.path.join(_BASE_DIR, ".env"))
load_dotenv(os.path.join(os.path.dirname(_BASE_DIR), ".env"))

QUOTA_LEDGER_PATH = os.path.join(_BASE_DIR, "google_quota_ledger.json")

# Per-radar hard monthly caps per SKU (425 + 425 = 850 <= 1,000 free per SKU -> ₪0.00 guaranteed)
MONTHLY_HARD_CAP_GET_PLACE_ATMOSPHERE = 425
MONTHLY_HARD_CAP_GET_PLACE_ENTERPRISE = 425
MONTHLY_HARD_CAP_GET_PLACE = MONTHLY_HARD_CAP_GET_PLACE_ATMOSPHERE
MONTHLY_HARD_CAP_SEARCH_TEXT = 425

# Strict closed allowlist for Place Details Enterprise SKU (2D9A-3DE0-3766) — NO Atmosphere fields allowed
ENTERPRISE_ALLOWED_FIELDS = frozenset({
    "id",
    "displayName",
    "formattedAddress",
    "location",
    "businessStatus",
    "primaryType",
    "types",
    "rating",
    "userRatingCount",
    "regularOpeningHours",
    "nationalPhoneNumber",
    "websiteUri",
    "priceLevel",
})

# Strict "Real Sushi Law" (NO Poke bowls, NO supermarkets, NO generic non-sushi Asian eateries)
POKE_TERMS = ("פוקי", "פוקה", "poke", "poké", "poke bowl")

NON_SUSHI_NAME_TERMS = (
    "סופרמרקט", "שופרסל", "רמי לוי", "טיב טעם", "ויקטורי", "יוחננוף",
    "קשת טעמים", "חצי חינם", "יינות ביתן", "קרפור", "carrefour", "am:pm", "ampm",
    "מעדנייה", "מעדניה", "מעדניית", "חנות דגים", "דגים טריים", "שוק הדגים",
    "שווארמה", "פלאפל", "פיצה", "פיצריה", "pizza", "המבורגר", "בורגר", "חומוס", "סביח",
    "מאפייה", "מאפיה", "קונדיטוריה", "גלידה", "גלידריה", "קפה", "קופיקס",
    "תחנת דלק", "קניון", "מלון", "סטייק", "בשרים", "מנגל", "שיפודים",
    "סמבוסק", "שניצליה", "טאקוס", "טאקו", "בוריטו", "מקסיקני", "ג'חנון", "מלוואח",
    "פירות", "סושי פירות", "מגשי פירות", "פרוטי", "סופר המזרח",
    "ווק טו ווק", "ווק אווי", "מוקפצין", "קאסה איטליאנו", "אוניגירי",
)

GENERIC_ASIAN_WORDS = (
    "נודלס", "מוקפץ", "ראמן", "דים סאם", "באן", "פאד תאי", "תאילנד",
    "הודי", "ויאטנמ", "קוריאנ", "noodles", "ramen", "wok", "pad thai",
    "dim sum", "bao", "indian", "vietnam", "korean", "gimbap", "bibimbap",
)

BLOCKED_PRIMARY_TYPES = {
    "supermarket",
    "grocery_store",
    "convenience_store",
    "department_store",
    "shopping_mall",
    "bakery",
    "cafe",
    "coffee_shop",
    "pizza_restaurant",
    "hamburger_restaurant",
    "middle_eastern_restaurant",
    "steak_house",
    "ice_cream_shop",
    "hotel",
    "lodging",
    "gas_station",
    "barbecue_restaurant",
    "seafood_market",
    "butcher_shop",
    "fast_food_restaurant",
}

SUSHI_STRONG_KEYWORDS = (
    "סושי", "סושיה", "סושייה", "sushi", "אושי", "ג'פניקה", "גפניקה", "japanika",
    "יאקימונו", "yakimono", "אונאמי", "onami", "סוהו", "soho", "קיוטו", "kyoto",
    "טאטאמי", "tatami", "מינה טומיי", "mina tomei", "פריים", "frame", "שיסו", "shiso",
    "סושימוטו", "ימאטויה", "יאמאטויה", "yamatoya", "אוסקה", "osaka", "נאמו", "namo",
    "סושי רחביה", "פו סושי", "fu sushi", "ניגירי", "nigiri", "מאקי", "maki",
    "וואסבי", "ווסאבי", "wasabi", "סאקורה", "סקורה", "sakura", "ניני האצ'י", "nini hachi",
    "אובן קובן", "oban koban", "אושן", "sushia", "sushibar", "טאיקו", "taiko",
    "ג'פן ג'פן", "ג'אפן ג'אפן", "japan japan", "קאי", "kai", "קמפאי", "kampai",
    "ריבר", "river", "ג'ירף", "giraffe", "טוקיו", "tokyo", "מנטה", "manta",
    "הירו", "hiro", "אוקינאווה", "okinawa", "גוסטו סושי", "טיים אוף סושי",
    "צ'ופ סושי", "טנא", "tana", "מיאגי", "miyagi", "אקיקו", "akiko", "אומאמי", "umami",
    "זן סושי", "איזקאיה", "izakaya", "שין סושי", "קונג", "kong",
    "tyo", "טיו", "dinings", "דיינינגס", "taizu", "טאיזו",
    "kisu", "קיסו", "aoi", "אאוי", "omakase", "אומקאסה", "אומאקאסה",
    "אצה", "atza",
)

SHORT_BRAND_WHOLE_WORDS = {"קאי", "kai", "מון", "moon", "הירו", "hiro", "טנא", "קונג", "kong", "ריבר", "מנטה", "אושי", "אצה", "atza"}


def _has_token(haystack: str, token: str) -> bool:
    return bool(re.search(rf"(?:^|\s|[|\-–/]){re.escape(token)}(?=$|\s|[|\-–/,])", haystack))


def is_authentic_sushi_place(place_dict: dict[str, Any]) -> bool:
    """
    Enforces the 'Real Sushi Law' (without Poke bowls, supermarkets, or non-sushi joints):
    - Rejects CLOSED_PERMANENTLY or non-operational businesses.
    - Strictly rejects all Poke venues ('פוקי', 'פוקה', 'poke', 'poké').
    - Rejects supermarkets, generic eateries, or non-sushi Asian restaurants lacking sushi indicators.
    """
    status = str(place_dict.get("business_status") or "OPERATIONAL")
    if status != "OPERATIONAL":
        return False

    name_raw = str(place_dict.get("official_name") or place_dict.get("name") or "")
    name_norm = re.sub(r"[׳'\"״]", "", name_raw).lower().strip()
    if not name_norm:
        return False

    primary_type = str(place_dict.get("primary_type") or "").lower()
    raw_types = place_dict.get("types") or []
    types_set = {str(t).lower() for t in raw_types}

    # 1. Hard reject Poke bowls / Poke bars (per explicit requirement)
    if any(p in name_norm for p in POKE_TERMS):
        return False

    # 2. Hard reject blocked primary Google venue types or explicit non-sushi names
    if primary_type in BLOCKED_PRIMARY_TYPES:
        return False
    if any(bad in name_norm for bad in NON_SUSHI_NAME_TERMS):
        return False

    has_sushi_type = primary_type == "sushi_restaurant" or "sushi_restaurant" in types_set
    has_explicit_sushi_word = "סושי" in name_norm or "sushi" in name_norm

    # Check known sushi restaurant brands cleanly
    has_known_brand = False
    for kw in SUSHI_STRONG_KEYWORDS:
        kw_clean = re.sub(r"[׳'\"״]", "", kw).lower()
        if kw_clean in SHORT_BRAND_WHOLE_WORDS:
            if _has_token(name_norm, kw_clean):
                has_known_brand = True
                break
        elif kw_clean in name_norm:
            has_known_brand = True
            break

    # 3. Generic Asian eateries (noodles/wok/ramen/dim-sum) need explicit sushi signal
    if any(aw in name_norm for aw in GENERIC_ASIAN_WORDS):
        if not (has_sushi_type or has_explicit_sushi_word):
            return False

    # 4. Require positive sushi identity
    if has_sushi_type or has_explicit_sushi_word:
        return True

    if has_known_brand and (
        "japanese_restaurant" in types_set
        or "asian_restaurant" in types_set
        or "restaurant" in types_set
        or "food" in types_set
        or not primary_type
    ):
        return True

    return False


VEGAN_SUSHI_MARKERS = (
    "טבעוני", "טבעונית", "צמחוני", "צמחונית", "הריוניות", "vegan", "vegetarian", "plant based", "green roll"
)


def is_vegan_only_sushi(name: str) -> bool:
    """Detects vegan/vegetarian-only sushi spots from their official name."""
    norm = re.sub(r"[׳'\"״]", "", (name or "")).lower()
    if not norm:
        return False
    return any(m in norm for m in VEGAN_SUSHI_MARKERS)


def clean_sushi_display_name(raw_name: str, city: str = "") -> str:
    """
    Cleans SEO keyword stuffing from Google Places business names while preserving
    recognizability and leaving normal names untouched.
    """
    name = re.sub(r"\s+", " ", (raw_name or "")).strip()
    if not name:
        return name

    low = name.lower()
    if "green roll" in low and any(k in low for k in ("טבעונ", "צמחו", "הריונ", "vegan")):
        return "GREEN ROLL (טבעוני)"

    if len(name) <= 34:
        return name

    # 1. Pipe-separated multilingual/SEO suffixes (e.g. "ג'פניקה ... | JAPANIKA ..." or "סושי מושי אילת | משלוחי סושי...")
    if "|" in name:
        parts = [p.strip() for p in name.split("|") if p.strip()]
        if parts:
            first = parts[0]
            # Keep kosher marker if first part is very short and second part is just city/kosher
            if any("\u0590" <= ch <= "\u05ff" for ch in first):
                # Strip trailing bilingual duplicate after " - " in first segment if still long
                if " - " in first and len(first) > 34:
                    sub = [s.strip() for s in first.split(" - ") if s.strip()]
                    if sub and any("\u0590" <= ch <= "\u05ff" for ch in sub[0]):
                        first = sub[0]
                return first

    # 2. Many hyphen-separated SEO chunks (4+ chunks)
    hyphen_parts = [p.strip() for p in re.split(r"\s+[-–]\s+", name) if p.strip()]
    if len(hyphen_parts) >= 4:
        return hyphen_parts[0]

    # 3. Hebrew brand + trailing duplicate English/SEO chunk after "-" or "/"
    if len(hyphen_parts) >= 2:
        first_has_he = any("\u0590" <= ch <= "\u05ff" for ch in hyphen_parts[0])
        last_ascii_only = not any("\u0590" <= ch <= "\u05ff" for ch in hyphen_parts[-1])
        if first_has_he and last_ascii_only and len(name) > 36:
            trimmed = " - ".join(hyphen_parts[:-1]).strip()
            if len(trimmed) >= 6:
                return trimmed

    # 4. Bilingual Hebrew + trailing English SEO without separator (e.g. "ריבר סושי בר הרצליה הכשר River Sushi bar Herzliya kosher")
    m_trail_en = re.match(r"^([^\x00-\x7F]+(?:\s+[^\x00-\x7F&]+)*)\s+[A-Za-z][A-Za-z0-9\s&'\-\.]{10,}$", name)
    if m_trail_en:
        he_part = m_trail_en.group(1).strip(" -–&")
        if len(he_part) >= 6:
            return he_part

    # 5. Trailing Hebrew SEO after English brand (e.g. "Okayama sushi KOSHER אוקיאמה רעננה סושי כשר בית יוסף")
    if "okayama sushi" in low:
        return "Okayama Sushi (אוקיאמה)"

    return name


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    return r * (2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)))


def _clean_formatted_address(formatted: str, city: str = "") -> str:
    if not formatted:
        return ""
    parts = [p.strip() for p in formatted.split(",") if p.strip()]
    cleaned: list[str] = []
    for p in parts:
        if any(skip in p for skip in ("ישראל", "Israel", "מחוז", "נפת")):
            continue
        if re.match(r"^\d{5,7}$", p):
            continue
        p_no_zip = re.sub(r"\s+\d{5,7}$", "", p).strip()
        if city and (p_no_zip == city or city in p_no_zip or p_no_zip in city):
            continue
        cleaned.append(p_no_zip)
    return ", ".join(cleaned[:2])


class GoogleBusinessScraper:
    """
    100% Official, Deterministic Google Places API (New) Client for SushiRadar.
    Protected by Google Cloud Quotas + local hard monthly quota ledger (₪0.00 guaranteed).
    """

    PLACES_BASE = "https://places.googleapis.com/v1"
    DETAIL_MASK = (
        "id,displayName,formattedAddress,location,rating,userRatingCount,businessStatus,"
        "primaryType,types,reviews,regularOpeningHours,nationalPhoneNumber,websiteUri,"
        "priceLevel,dineIn,takeout,delivery,outdoorSeating,accessibilityOptions,editorialSummary"
    )
    ENTERPRISE_ONLY_MASK = (
        "id,displayName,formattedAddress,location,rating,userRatingCount,businessStatus,"
        "primaryType,types,regularOpeningHours,nationalPhoneNumber,websiteUri,priceLevel"
    )
    SEARCH_MASK = (
        "places.id,places.displayName,places.formattedAddress,places.location,"
        "places.rating,places.userRatingCount,places.businessStatus,places.primaryType,places.types,places.reviews,"
        "places.regularOpeningHours,places.nationalPhoneNumber,places.websiteUri,places.priceLevel,"
        "places.dineIn,places.takeout,places.delivery,places.outdoorSeating,places.accessibilityOptions,places.editorialSummary"
    )

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = (api_key or os.getenv("GOOGLE_PLACES_API_KEY") or "").strip()

    @classmethod
    def _assert_enterprise_mask(cls, mask: str) -> None:
        fields = [f.strip() for f in mask.split(",") if f.strip()]
        disallowed = [f for f in fields if f not in ENTERPRISE_ALLOWED_FIELDS]
        if disallowed:
            raise ValueError(
                f"Enterprise FieldMask contains non-Enterprise fields (blocked to prevent billing): {disallowed}"
            )

    def _current_month_key(self) -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m")

    def _load_ledger(self) -> dict[str, dict[str, int]]:
        if os.path.exists(QUOTA_LEDGER_PATH):
            try:
                with open(QUOTA_LEDGER_PATH, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    if isinstance(data, dict):
                        return data
            except Exception:
                pass
        return {}

    def _save_ledger(self, ledger: dict[str, dict[str, int]]) -> None:
        try:
            with open(QUOTA_LEDGER_PATH, "w", encoding="utf-8") as f:
                json.dump(ledger, f, ensure_ascii=False, indent=2)
        except Exception as e:
            print(f"[QuotaGuard] Warning saving quota ledger: {e}")

    def _effective_month_count(self, month_entry: dict[str, int], sku_key: str) -> int:
        if sku_key in ("get_place_atmosphere", "get_place"):
            return month_entry.get("get_place_atmosphere", 0) + month_entry.get("get_place", 0)
        return month_entry.get(sku_key, 0)

    def _check_and_increment_quota(self, sku_key: str, cap: int) -> bool:
        month = self._current_month_key()
        ledger = self._load_ledger()
        month_entry = ledger.setdefault(
            month, {"get_place_atmosphere": 0, "get_place_enterprise": 0, "search_text": 0}
        )
        current = self._effective_month_count(month_entry, sku_key)
        if current >= cap:
            print(
                f"[QuotaGuard] Hard monthly free cap reached for '{sku_key}' "
                f"({current}/{cap} in {month}). Blocking call to guarantee ₪0 cost."
            )
            return False
        target_key = "get_place_atmosphere" if sku_key == "get_place" else sku_key
        month_entry[target_key] = month_entry.get(target_key, 0) + 1
        self._save_ledger(ledger)
        return True

    def _refund_quota_slot(self, sku_key: str) -> None:
        month = self._current_month_key()
        ledger = self._load_ledger()
        month_entry = ledger.get(month)
        if not isinstance(month_entry, dict):
            return
        target_key = "get_place_atmosphere" if sku_key == "get_place" else sku_key
        cur = month_entry.get(target_key, 0)
        if cur > 0:
            month_entry[target_key] = cur - 1
            self._save_ledger(ledger)

    def get_monthly_usage(self) -> dict[str, int]:
        month = self._current_month_key()
        ledger = self._load_ledger()
        entry = ledger.get(month) or {}
        atmo = self._effective_month_count(entry, "get_place_atmosphere")
        ent = self._effective_month_count(entry, "get_place_enterprise")
        st = self._effective_month_count(entry, "search_text")
        return {
            "atmosphere": atmo,
            "enterprise": ent,
            "search_text": st,
            "get_place": atmo,
        }

    def has_scanned_today(self, today_ymd: int) -> bool:
        ledger = self._load_ledger()
        meta = ledger.get("_meta") or {}
        return meta.get("last_run_ymd", 0) == today_ymd

    def mark_scanned_today(self, today_ymd: int) -> None:
        ledger = self._load_ledger()
        meta = ledger.setdefault("_meta", {})
        meta["last_run_ymd"] = today_ymd
        self._save_ledger(ledger)

    def _parse_place_payload(self, place: dict[str, Any], city: str = "") -> dict[str, Any]:
        place_id = str(place.get("id") or "")
        disp = str((place.get("displayName") or {}).get("text") or "")
        formatted_addr = str(place.get("formattedAddress") or "")
        clean_addr = _clean_formatted_address(formatted_addr, city=city)
        loc = place.get("location") or {}
        lat = float(loc["latitude"]) if loc.get("latitude") is not None else None
        lng = float(loc["longitude"]) if loc.get("longitude") is not None else None
        rating = float(place["rating"]) if place.get("rating") is not None else None
        count = int(place.get("userRatingCount") or 0)
        status = str(place.get("businessStatus") or "OPERATIONAL")
        primary_type = str(place.get("primaryType") or "")
        types = [str(t) for t in (place.get("types") or [])]

        parsed_reviews: list[dict[str, Any]] = []
        for rv in place.get("reviews") or []:
            txt_obj = rv.get("text") or rv.get("originalText") or {}
            txt = str(txt_obj.get("text") or "").strip()
            rv_rating = float(rv["rating"]) if rv.get("rating") is not None else None
            pub_str = rv.get("publishTime")
            pub_dt: Optional[datetime] = None
            if pub_str:
                try:
                    pub_dt = datetime.fromisoformat(pub_str.replace("Z", "+00:00"))
                except Exception:
                    pub_dt = None
            if txt:
                parsed_reviews.append({
                    "text": txt,
                    "rating": rv_rating,
                    "published_at": pub_dt,
                    "source": "google",
                })

        opening_hours: Optional[dict[str, Any]] = None
        roh = place.get("regularOpeningHours") or {}
        if isinstance(roh, dict):
            parsed_periods: list[dict[str, Any]] = []
            for p in roh.get("periods") or []:
                op = p.get("open")
                if not isinstance(op, dict) or op.get("day") is None or op.get("hour") is None:
                    continue
                entry: dict[str, Any] = {
                    "open": {
                        "day": int(op["day"]),
                        "hour": int(op["hour"]),
                        "minute": int(op.get("minute") or 0),
                    }
                }
                cl = p.get("close")
                if isinstance(cl, dict) and cl.get("day") is not None and cl.get("hour") is not None:
                    entry["close"] = {
                        "day": int(cl["day"]),
                        "hour": int(cl["hour"]),
                        "minute": int(cl.get("minute") or 0),
                    }
                parsed_periods.append(entry)
            weekday_desc = [
                str(line).strip()
                for line in (roh.get("weekdayDescriptions") or [])
                if str(line).strip()
            ]
            if parsed_periods or weekday_desc:
                opening_hours = {}
                if parsed_periods:
                    opening_hours["periods"] = parsed_periods
                if weekday_desc:
                    opening_hours["weekday_text"] = weekday_desc

        price_map = {
            "PRICE_LEVEL_INEXPENSIVE": "₪",
            "PRICE_LEVEL_MODERATE": "₪₪",
            "PRICE_LEVEL_EXPENSIVE": "₪₪₪",
            "PRICE_LEVEL_VERY_EXPENSIVE": "₪₪₪₪",
        }
        google_meta: dict[str, Any] = {}
        phone = str(place.get("nationalPhoneNumber") or "").strip()
        if phone:
            google_meta["phone"] = phone
        website = str(place.get("websiteUri") or "").strip()
        if website.startswith("http://") or website.startswith("https://"):
            google_meta["website"] = website
        price_val = price_map.get(str(place.get("priceLevel") or ""))
        if price_val:
            google_meta["price_level"] = price_val
        for src_key, dst_key in (
            ("dineIn", "dine_in"),
            ("takeout", "takeout"),
            ("delivery", "delivery"),
            ("outdoorSeating", "outdoor_seating"),
        ):
            if place.get(src_key) is True:
                google_meta[dst_key] = True
        acc = place.get("accessibilityOptions") or {}
        if isinstance(acc, dict) and acc.get("wheelchairAccessibleEntrance") is True:
            google_meta["wheelchair"] = True
        ed_summary = str((place.get("editorialSummary") or {}).get("text") or "").strip()
        if ed_summary:
            google_meta["summary"] = ed_summary

        return {
            "place_id": place_id,
            "official_name": disp,
            "rating": rating,
            "user_ratings_total": count,
            "address": clean_addr,
            "formatted_address": formatted_addr,
            "lat": lat,
            "lng": lng,
            "business_status": status,
            "primary_type": primary_type,
            "types": types,
            "reviews": parsed_reviews,
            "opening_hours": opening_hours,
            "google_meta": google_meta or None,
        }

    def _fetch_place_details(
        self,
        place_id: str,
        city: str,
        field_mask: str,
        sku_key: str,
        cap: int,
    ) -> Optional[dict[str, Any]]:
        if not self.api_key or not place_id:
            return None
        if not self._check_and_increment_quota(sku_key, cap):
            return None

        url = f"{self.PLACES_BASE}/places/{place_id}"
        headers = {
            "X-Goog-Api-Key": self.api_key,
            "X-Goog-FieldMask": field_mask,
        }
        params = {"languageCode": "he", "regionCode": "IL"}
        try:
            res = httpx.get(url, headers=headers, params=params, timeout=12.0)
            if res.status_code == 200:
                return self._parse_place_payload(res.json(), city=city)
            if res.status_code == 429:
                self._refund_quota_slot(sku_key)
            print(f"[GooglePlaces] {sku_key}({place_id}) returned HTTP {res.status_code}: {res.text[:200]}")
        except Exception as e:
            print(f"[GooglePlaces] Error in {sku_key}({place_id}): {e}")
        return None

    def get_place_by_id(self, place_id: str, city: str = "") -> Optional[dict[str, Any]]:
        """Fetches full Place Details (Enterprise + Atmosphere SKU) including reviews and attributes."""
        return self._fetch_place_details(
            place_id=place_id,
            city=city,
            field_mask=self.DETAIL_MASK,
            sku_key="get_place_atmosphere",
            cap=MONTHLY_HARD_CAP_GET_PLACE_ATMOSPHERE,
        )

    def get_place_enterprise_by_id(self, place_id: str, city: str = "") -> Optional[dict[str, Any]]:
        """
        Fetches Place Details under the separate Enterprise SKU (ratings, opening hours, phone, website, priceLevel)
        strictly enforced via ENTERPRISE_ALLOWED_FIELDS with zero Atmosphere fields.
        """
        self._assert_enterprise_mask(self.ENTERPRISE_ONLY_MASK)
        return self._fetch_place_details(
            place_id=place_id,
            city=city,
            field_mask=self.ENTERPRISE_ONLY_MASK,
            sku_key="get_place_enterprise",
            cap=MONTHLY_HARD_CAP_GET_PLACE_ENTERPRISE,
        )

    def search_places_batch(self, text_query: str, max_results: int = 20) -> list[dict[str, Any]]:
        """
        Executes a single SearchTextRequest returning up to 20 official Google Place records
        in one billable API call — ideal for initial verified city-level sushi discovery.
        """
        if not self.api_key or not text_query:
            return []
        if not self._check_and_increment_quota("search_text", MONTHLY_HARD_CAP_SEARCH_TEXT):
            return []

        url = f"{self.PLACES_BASE}/places:searchText"
        headers = {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": self.api_key,
            "X-Goog-FieldMask": self.SEARCH_MASK,
        }
        payload: dict[str, Any] = {
            "textQuery": text_query,
            "languageCode": "he",
            "regionCode": "IL",
            "maxResultCount": max(1, min(20, max_results)),
        }
        try:
            res = httpx.post(url, headers=headers, json=payload, timeout=18.0)
            if res.status_code != 200:
                print(f"[GooglePlaces] search_places_batch('{text_query}') returned HTTP {res.status_code}: {res.text[:200]}")
                return []
            places = res.json().get("places") or []
            return [self._parse_place_payload(p) for p in places]
        except Exception as e:
            print(f"[GooglePlaces] Error in search_places_batch('{text_query}'): {e}")
            return []

    def search_place(
        self,
        query: str,
        city: str = "",
        target_lat: Optional[float] = None,
        target_lng: Optional[float] = None,
    ) -> Optional[dict[str, Any]]:
        """
        Searches Official Google Places API (New) to discover & lock a single sushi business's
        `place_id`, official rating, review count, coordinates, address, and reviews.
        """
        if not self.api_key or not query:
            return None
        if not self._check_and_increment_quota("search_text", MONTHLY_HARD_CAP_SEARCH_TEXT):
            return None

        full_query = query if (city and city in query) else f"{query} {city}".strip()
        url = f"{self.PLACES_BASE}/places:searchText"
        headers = {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": self.api_key,
            "X-Goog-FieldMask": self.SEARCH_MASK,
        }
        payload: dict[str, Any] = {
            "textQuery": full_query,
            "languageCode": "he",
            "regionCode": "IL",
            "maxResultCount": 5,
        }
        if target_lat and target_lng:
            payload["locationBias"] = {
                "circle": {
                    "center": {"latitude": target_lat, "longitude": target_lng},
                    "radius": 5000.0,
                }
            }

        try:
            res = httpx.post(url, headers=headers, json=payload, timeout=15.0)
            if res.status_code != 200:
                print(f"[GooglePlaces] search_place('{full_query}') returned HTTP {res.status_code}: {res.text[:200]}")
                return None

            places = res.json().get("places") or []
            if not places:
                return None

            scored: list[tuple[float, dict[str, Any]]] = []
            stop_words = {
                "סושי", "סושיה", "סושייה", "סושי בר", "מסעדת", "sushi", "bar",
            }
            if city:
                stop_words.update(re.findall(r"[א-תa-zA-Z0-9]{2,}", city.lower()))

            def _norm_he(s: str) -> str:
                return (
                    s.lower()
                    .replace("סושייה", "סושי")
                    .replace("סושיה", "סושי")
                    .replace("ג'פניקה", "גפניקה")
                )

            q_words = [
                _norm_he(w)
                for w in re.findall(r"[א-תa-zA-Z0-9]{2,}", query.lower())
                if w not in stop_words
            ]

            for idx, raw_p in enumerate(places):
                parsed = self._parse_place_payload(raw_p, city=city)
                p_name = parsed["official_name"].lower()
                p_name_norm = _norm_he(p_name)

                if any(bad in p_name for bad in POKE_TERMS + NON_SUSHI_NAME_TERMS):
                    continue

                score = max(0.0, 30.0 - idx * 6.0)
                if is_authentic_sushi_place(parsed):
                    score += 20.0
                if parsed["business_status"] == "OPERATIONAL":
                    score += 25.0
                elif parsed["business_status"] == "CLOSED_PERMANENTLY":
                    score -= 60.0

                if q_words:
                    hits = sum(1 for w in q_words if w in p_name_norm)
                    score += hits * 35.0
                if city and city in parsed["formatted_address"]:
                    score += 20.0

                p_lat, p_lng = parsed["lat"], parsed["lng"]
                if target_lat and target_lng and p_lat and p_lng:
                    dist = _haversine_km(target_lat, target_lng, float(p_lat), float(p_lng))
                    if dist <= 0.3:
                        score += 40.0
                    elif dist <= 1.5:
                        score += 20.0
                    elif dist > 12.0:
                        score -= 35.0

                scored.append((score, parsed))

            if not scored:
                return None

            scored.sort(key=lambda x: x[0], reverse=True)
            return scored[0][1]
        except Exception as e:
            print(f"[GooglePlaces] Error in search_place('{full_query}'): {e}")
            return None
