from datetime import datetime, timezone
import math
import re
from typing import Any, Optional
from .base import PoliteScraper

CITY_COORDINATES: dict[str, tuple[float, float]] = {
    "תל אביב": (32.0853, 34.7818),
    "חיפה": (32.7940, 34.9896),
    "נשר": (32.7700, 35.0394),
    "טירת כרמל": (32.7606, 34.9719),
    "עתלית": (32.6872, 34.9422),
    "קרית אתא": (32.8064, 35.1053),
    "קרית מוצקין": (32.8372, 35.0778),
    "קרית ביאליק": (32.8364, 35.0869),
    "קרית ים": (32.8492, 35.0697),
    "קרית טבעון": (32.7208, 35.1275),
    "רמת ישי": (32.7056, 35.1706),
    "כפר ברוך": (32.6461, 35.1972),
    "יקנעם": (32.6594, 35.1100),
    "ירושלים": (31.7683, 35.2137),
    "מבשרת ציון": (31.8022, 35.1506),
    "אבו גוש": (31.8058, 35.1094),
    "בית שמש": (31.7470, 34.9881),
    "באר שבע": (31.2529, 34.7915),
    "עומר": (31.2667, 34.8478),
    "ראשון לציון": (31.9730, 34.7925),
    "נס ציונה": (31.9314, 34.7981),
    "רחובות": (31.8928, 34.8113),
    "יבנה": (31.8763, 34.7397),
    "באר יעקב": (31.9369, 34.8322),
    "גדרה": (31.8142, 34.7794),
    "מזכרת בתיה": (31.8539, 34.8467),
    "קרית עקרון": (31.8617, 34.8233),
    "דאלית אל-כרמל": (32.6917, 35.0528),
    "גן יבנה": (31.7903, 34.7047),
    "קרית מלאכי": (31.7294, 34.7469),
    "לוד": (31.9514, 34.8881),
    "רמלה": (31.9275, 34.8625),
    "מודיעין": (31.8903, 35.0104),
    "פתח תקווה": (32.0840, 34.8878),
    "אשדוד": (31.8044, 34.6553),
    "אשקלון": (31.6688, 34.5743),
    "שדרות": (31.5244, 34.5961),
    "נתיבות": (31.4194, 34.5886),
    "אופקים": (31.3141, 34.6203),
    "רהט": (31.3925, 34.7544),
    "דימונה": (31.0694, 35.0333),
    "קרית גת": (31.6100, 34.7642),
    "אילת": (29.5577, 34.9519),
    "נתניה": (32.3215, 34.8532),
    "אבן יהודה": (32.2697, 34.8875),
    "בני דרור": (32.2603, 34.8942),
    "קדימה צורן": (32.2764, 34.9125),
    "תל מונד": (32.2500, 34.9183),
    "כפר שמריהו": (32.1869, 34.8211),
    "חדרה": (32.4340, 34.9197),
    "אור עקיבא": (32.5072, 34.9200),
    "קיסריה": (32.5008, 34.9044),
    "זכרון יעקב": (32.5700, 34.9519),
    "בנימינה": (32.5214, 34.9456),
    "חריש": (32.4589, 35.0489),
    "פרדס חנה-כרכור": (32.4719, 34.9708),
    "פרדס חנה": (32.4719, 34.9708),
    "כפר יונה": (32.3167, 34.9358),
    "משמר השרון": (32.3611, 34.9044),
    "באקה אל-ע'רביה": (32.4189, 35.0408),
    "כפר סבא": (32.1782, 34.9076),
    "רעננה": (32.1848, 34.8713),
    "הרצליה": (32.1663, 34.8432),
    "הוד השרון": (32.1558, 34.8911),
    "רמת השרון": (32.1469, 34.8394),
    "טירה": (32.2333, 34.9500),
    "טייבה": (32.2667, 35.0167),
    "כפר קאסם": (32.1147, 34.9753),
    "חולון": (32.0158, 34.7874),
    "אזור": (32.0242, 34.8053),
    "בת ים": (32.0197, 34.7500),
    "בני ברק": (32.0841, 34.8354),
    "רמת גן": (32.0684, 34.8248),
    "גבעתיים": (32.0722, 34.8089),
    "גבעת שמואל": (32.0772, 34.8481),
    "גני תקווה": (32.0597, 34.8711),
    "סביון": (32.0497, 34.8764),
    "שוהם": (31.9986, 34.9456),
    "קרית אונו": (32.0628, 34.8569),
    "אור יהודה": (32.0294, 34.8572),
    "יהוד-מונוסון": (32.0331, 34.8894),
    "ראש העין": (32.0956, 34.9567),
    "נצרת": (32.6996, 35.3035),
    "נוף הגליל": (32.7050, 35.3333),
    "מגדל העמק": (32.6758, 35.2406),
    "עכו": (32.9278, 35.0818),
    "כרמיאל": (32.9199, 35.2901),
    "טבריה": (32.7959, 35.5312),
    "עפולה": (32.6074, 35.2891),
    "נהריה": (33.0059, 35.0941),
    "מעלות תרשיחא": (33.0167, 35.2708),
    "צפת": (32.9646, 35.4960),
    "ראש פינה": (32.9689, 35.5425),
    "קצרין": (32.9906, 35.6914),
    "קרית שמונה": (33.2073, 35.5701),
}


def _normalize_hebrew(text: str) -> str:
    if not text:
        return ""
    s = text.lower().strip()
    s = re.sub(r'[׳\'״"\-–|]', " ", s)
    s = s.replace("סושייה", "סושי").replace("סושיה", "סושי")
    s = s.replace("ג'פניקה", "גפניקה").replace("גפניקה", "גפניקה")
    s = s.replace("קריית", "קרית")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _has_whole_phrase(haystack: str, needle: str) -> bool:
    if not haystack or not needle:
        return False
    pattern = rf"(?:^|\s){re.escape(needle)}(?=\s|$)"
    return bool(re.search(pattern, haystack))


NON_SUSHI_VENUE_WORDS = [
    "פוקי", "פוקה", "poke", "poké",
    "פיצה", "בורגר", "המבורגר", "שווארמה", "פלאפל", "גלידה", "מקסיקני", "סמבוסק",
    "פסטה", "קפה", "מאפייה", "קונדיטוריה", "שניצליה", "חומוסיה", "סופרמרקט",
]


def _is_incompatible_venue_name(venue_name: str, query_name: str) -> bool:
    v_norm = _normalize_hebrew(venue_name)
    q_norm = _normalize_hebrew(query_name)
    for bad in NON_SUSHI_VENUE_WORDS:
        if bad in v_norm and bad not in q_norm:
            return True
    return False


def _has_hebrew(text: str) -> bool:
    return any("\u0590" <= ch <= "\u05ff" for ch in (text or ""))


def _translit_skeleton(text: str) -> str:
    """Normalizes Hebrew and Latin text into a shared consonant skeleton for cross-script matching."""
    s = _normalize_hebrew(text)
    if not s:
        return ""
    he_map = {
        "א": "", "ה": "", "ע": "", "י": "", "ו": "",
        "ב": "b", "ג": "g", "ד": "d", "ז": "z", "ח": "h",
        "ט": "t", "כ": "k", "ך": "k", "ל": "l", "מ": "m", "ם": "m",
        "נ": "n", "ן": "n", "ס": "s", "פ": "p", "ף": "p",
        "צ": "c", "ץ": "c", "ק": "k", "ר": "r", "ש": "s", "ת": "t",
    }
    en_map = {
        "a": "", "e": "", "i": "", "o": "", "u": "", "y": "", "h": "",
        "b": "b", "c": "k", "d": "d", "f": "p", "g": "g", "j": "g",
        "k": "k", "l": "l", "m": "m", "n": "n", "p": "p", "q": "k",
        "r": "r", "s": "s", "t": "t", "v": "b", "w": "w", "x": "ks", "z": "z",
    }
    s = s.replace("ch", "c").replace("sh", "s").replace("ts", "c").replace("tz", "c").replace("ph", "p").replace("th", "t")
    out: list[str] = []
    for ch in s:
        if ch in he_map:
            mapped = he_map[ch]
        elif ch in en_map:
            mapped = en_map[ch]
        elif ch.isdigit():
            mapped = ch
        else:
            mapped = ""
        if mapped and (not out or out[-1] != mapped):
            out.append(mapped)
    return "".join(out)


def _is_translit_match(brand_a: str, brand_b: str, dist_km: Optional[float] = None) -> bool:
    sk_a = _translit_skeleton(brand_a)
    sk_b = _translit_skeleton(brand_b)
    if not sk_a or not sk_b or sk_a != sk_b:
        return False
    if len(sk_a) >= 3:
        return dist_km is not None and dist_km <= 0.35
    if len(sk_a) == 2:
        return dist_km is not None and dist_km <= 0.12
    return False


def _shares_street_name(addr_a: str, addr_b: str, city: str = "") -> bool:
    if not addr_a or not addr_b:
        return False
    city_words = set(re.findall(r"[א-ת]{2,}", _normalize_hebrew(city)))
    stop = {"רחוב", "שדרות", "דרך", "כיכר", "מתחם", "קניון", "ישראל", "תל", "אביב", "יפו"} | city_words
    words_a = {w for w in re.findall(r"[א-ת]{3,}", _normalize_hebrew(addr_a)) if w not in stop}
    words_b = {w for w in re.findall(r"[א-ת]{3,}", _normalize_hebrew(addr_b)) if w not in stop}
    return bool(words_a & words_b)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    return r * (2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)))


def _parse_10bis_date(raw_date: Any, raw_date_str: Any) -> Optional[datetime]:
    """Parses 10Bis /Date(ms)/ or string timestamps to UTC datetime, returning None if invalid."""
    if isinstance(raw_date, str):
        m = re.search(r"/Date\((\d+)\)/", raw_date)
        if m:
            try:
                return datetime.fromtimestamp(int(m.group(1)) / 1000.0, tz=timezone.utc)
            except Exception:
                pass
        try:
            dt = datetime.fromisoformat(raw_date.replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except Exception:
            pass
    if isinstance(raw_date_str, str) and raw_date_str.strip():
        for fmt in ("%d/%m/%Y %H:%M", "%d/%m/%Y", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
            try:
                return datetime.strptime(raw_date_str.strip(), fmt).replace(tzinfo=timezone.utc)
            except Exception:
                continue
    return None


def _is_sushi_wolt_compatible(vdata: dict[str, Any]) -> bool:
    haystack = " ".join([
        str(vdata.get("name") or ""),
        str(vdata.get("short_description") or ""),
        " ".join(str(t) for t in (vdata.get("tags") or [])),
    ]).lower()
    return any(tok in haystack for tok in ("sushi", "japanese", "asian", "סושי", "יפנ", "אסיית", "אסיאת"))


def _is_sushi_10bis_compatible(item: dict[str, Any]) -> bool:
    c_keys = " ".join(str(k) for k in (item.get("restaurantCuisineKeysList") or []))
    c_vals = " ".join(str(v) for v in (item.get("restaurantCuisineTypes") or {}).values())
    haystack = " ".join([str(item.get("restaurantName") or ""), c_keys, c_vals]).lower()
    return any(tok in haystack for tok in ("sushi", "japanesesushi", "asian", "סושי", "יפנ", "אסיית", "אסיאת"))


class WoltTracker(PoliteScraper):
    def __init__(self) -> None:
        super().__init__(base_url="https://restaurant-api.wolt.com", delay_seconds=0.35)
        self.city_venues_cache: dict[str, dict[str, dict[str, Any]]] = {}
        self.coords_venues_cache: dict[tuple[float, float], dict[str, dict[str, Any]]] = {}

    def _fetch_venues_at(self, lat: float, lon: float) -> dict[str, dict[str, Any]]:
        url = f"/v1/pages/restaurants?lat={lat}&lon={lon}"
        venues: dict[str, dict[str, Any]] = {}
        try:
            response = self.get(url)
            if response and response.status_code == 200:
                data = response.json()
                for section in data.get("sections", []):
                    for item in section.get("items", []):
                        venue = item.get("venue")
                        if venue:
                            name = str(venue.get("name") or "").strip()
                            slug = str(venue.get("slug") or name.lower())
                            rating_obj = venue.get("rating") or {}
                            rating = rating_obj.get("score")
                            volume = rating_obj.get("volume") or 0
                            address = str(venue.get("address") or "")
                            short_desc = str(venue.get("short_description") or "")
                            tags = venue.get("tags") or []
                            loc = venue.get("location")
                            v_lat = float(loc[1]) if isinstance(loc, list) and len(loc) == 2 else lat
                            v_lng = float(loc[0]) if isinstance(loc, list) and len(loc) == 2 else lon
                            venues[slug] = {
                                "name": name,
                                "slug": slug,
                                "rating": float(rating) if rating is not None else None,
                                "volume": int(volume),
                                "address": address,
                                "short_description": short_desc,
                                "tags": tags,
                                "lat": v_lat,
                                "lng": v_lng,
                            }
        except Exception as e:
            print(f"Wolt preloading error at ({lat}, {lon}): {e}")
        return venues

    def _preload_city(self, city: str) -> dict[str, dict[str, Any]]:
        """Preloads and caches all restaurants for a given city from Wolt discovery."""
        if city in self.city_venues_cache:
            return self.city_venues_cache[city]

        coords = CITY_COORDINATES.get(city)
        if not coords:
            self.city_venues_cache[city] = {}
            return {}

        venues = self._fetch_venues_at(coords[0], coords[1])
        self.city_venues_cache[city] = venues
        return venues

    def _preload_coords(self, lat: float, lon: float) -> dict[str, dict[str, Any]]:
        key = (round(lat, 2), round(lon, 2))
        if key not in self.coords_venues_cache:
            self.coords_venues_cache[key] = self._fetch_venues_at(lat, lon)
        return self.coords_venues_cache[key]

    def _extract_brand_core(self, text: str) -> str:
        """
        Extracts the distinctive brand name by removing parentheticals, branch suffixes after | or -,
        SEO descriptors, and generic category words like 'סושי', 'בר', 'מסעדת', 'יפנית'.
        """
        cleaned = text.lower().strip()
        cleaned = re.sub(r"\s*\([^)]*\)\s*", " ", cleaned)
        cleaned = re.split(r"\s*[\|\-–]\s*", cleaned)[0].strip()
        cleaned = _normalize_hebrew(cleaned)
        generic_words = [
            "סושי", "סושיה", "סושייה", "בר", "סושי בר", "מסעדת", "מסעדה",
            "יפנית", "אסייתית", "אסיאתית", "כשר", "למהדרין", "כשרה", "בית יוסף",
            "טבעוני", "טבעונית", "צמחוני", "צמחונית", "הריוניות", "לנשים",
            "בוטיק", "שף", "משלוחים", "מטבח", "אסייתי", "ווק", "ראמן",
            "sushi", "bar", "asian", "japanese", "express", "אקספרס", "בעמ",
            "kosher", "vegan", "vegetarian", "wok", "more",
        ]
        for gw in generic_words:
            cleaned = re.sub(rf"(?:^|\s){re.escape(gw.strip())}(?=\s|$)", " ", cleaned)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        return cleaned

    def get_venue_by_slug(
        self,
        slug: str,
        city: str,
        target_lat: Optional[float] = None,
        target_lng: Optional[float] = None,
    ) -> Optional[dict[str, Any]]:
        """Deterministic lookup of a Wolt venue by its locked slug."""
        if not slug:
            return None
        city_venues = self._preload_city(city)
        if slug in city_venues:
            return city_venues[slug]
        if target_lat and target_lng:
            near_venues = self._preload_coords(float(target_lat), float(target_lng))
            if slug in near_venues:
                return near_venues[slug]
        return None

    def search_venue(
        self,
        query: str,
        city: str = "תל אביב",
        target_lat: Optional[float] = None,
        target_lng: Optional[float] = None,
        target_address: str = "",
    ) -> Optional[dict[str, Any]]:
        """
        Searches for a sushi venue on Wolt using city + coordinate-centered discovery caches,
        combining normalized Hebrew/English brand matching with tight GPS/address proximity fallback.
        """
        merged_venues: dict[str, dict[str, Any]] = dict(self._preload_city(city))
        if target_lat and target_lng:
            city_coords = CITY_COORDINATES.get(city)
            far_from_center = (
                not city_coords
                or _haversine_km(city_coords[0], city_coords[1], float(target_lat), float(target_lng)) > 3.5
            )
            if far_from_center or not merged_venues:
                merged_venues.update(self._preload_coords(float(target_lat), float(target_lng)))

        if not merged_venues:
            return None

        query_norm = _normalize_hebrew(query)
        query_core = _normalize_hebrew(re.sub(r"\s*\([^)]*\)\s*", " ", query))
        query_brand = self._extract_brand_core(query)
        addr_norm = _normalize_hebrew(target_address)
        addr_num_match = re.search(r"\d+", addr_norm)
        addr_num = addr_num_match.group(0) if addr_num_match else ""

        candidates: list[tuple[float, dict[str, Any]]] = []

        for vdata in merged_venues.values():
            v_name_raw = str(vdata.get("name") or "")
            if _is_incompatible_venue_name(v_name_raw, query):
                continue
            v_name = _normalize_hebrew(v_name_raw)
            v_brand = self._extract_brand_core(v_name_raw)
            v_addr = _normalize_hebrew(str(vdata.get("address") or ""))

            dist_km: Optional[float] = None
            if target_lat and target_lng and vdata.get("lat") and vdata.get("lng"):
                dist_km = _haversine_km(target_lat, target_lng, float(vdata["lat"]), float(vdata["lng"]))

            score = 0.0
            if query_norm == v_name or (query_core and query_core == v_name):
                score += 100.0
            elif query_core and (_has_whole_phrase(v_name, query_core) or _has_whole_phrase(query_core, v_name)):
                score += 80.0
            elif query_brand and len(query_brand) >= 2 and v_brand:
                if query_brand == v_brand:
                    score += 75.0
                elif len(query_brand) >= 3 and (
                    _has_whole_phrase(v_brand, query_brand)
                    or (len(v_brand) >= 3 and _has_whole_phrase(query_brand, v_brand))
                ):
                    score += 60.0

            if score == 0.0:
                if (
                    query_brand
                    and v_brand
                    and (_has_hebrew(query_brand) != _has_hebrew(v_brand))
                    and _is_translit_match(query_brand, v_brand, dist_km=dist_km)
                    and _is_sushi_wolt_compatible(vdata)
                ):
                    score = 70.0
                elif (
                    not _has_hebrew(query_core)
                    and dist_km is not None
                    and dist_km <= 0.035
                    and _shares_street_name(target_address, str(vdata.get("address") or ""), city)
                    and (not addr_num or _has_whole_phrase(v_addr, addr_num))
                    and _is_sushi_wolt_compatible(vdata)
                ):
                    score = 65.0
                else:
                    continue

            if dist_km is not None:
                if dist_km <= 0.15:
                    score += 50.0
                elif dist_km <= 0.40:
                    score += 25.0
                elif dist_km > 0.7:
                    score -= 40.0

            if addr_num and _has_whole_phrase(v_addr, addr_num):
                score += 20.0

            if score >= 60.0:
                candidates.append((score, vdata))

        if not candidates:
            return None

        candidates.sort(key=lambda x: x[0], reverse=True)
        return candidates[0][1]


class TenBisTracker(PoliteScraper):
    def __init__(self) -> None:
        super().__init__(base_url="https://www.10bis.co.il", delay_seconds=0.3)
        self.city_cache: dict[str, list[dict[str, Any]]] = {}
        self.coords_cache: dict[tuple[float, float], list[dict[str, Any]]] = {}
        self.reviews_cache: dict[int, list[dict[str, Any]]] = {}

    def _fetch_items_at(self, lat: float, lon: float) -> list[dict[str, Any]]:
        by_id: dict[int, dict[str, Any]] = {}
        for mode in ("pickup", "delivery"):
            try:
                endpoint = f"/NextApi/SearchRestaurants?deliveryMethod={mode}&latitude={lat}&longitude={lon}"
                res = self.get(endpoint)
                if res and res.status_code == 200:
                    data = res.json()
                    rlist = data.get("Data", {}).get("restaurantsList", []) or []
                    for item in rlist:
                        rid = item.get("restaurantId")
                        if rid:
                            rid_int = int(rid)
                            if rid_int not in by_id:
                                by_id[rid_int] = item
            except Exception as e:
                print(f"10Bis preload error at ({lat}, {lon}) ({mode}): {e}")
        return list(by_id.values())

    def _preload_city(self, city: str) -> list[dict[str, Any]]:
        if city in self.city_cache:
            return self.city_cache[city]

        coords = CITY_COORDINATES.get(city)
        if not coords:
            self.city_cache[city] = []
            return []

        items = self._fetch_items_at(coords[0], coords[1])
        self.city_cache[city] = items
        return items

    def _preload_coords(self, lat: float, lon: float) -> list[dict[str, Any]]:
        key = (round(lat, 2), round(lon, 2))
        if key not in self.coords_cache:
            self.coords_cache[key] = self._fetch_items_at(lat, lon)
        return self.coords_cache[key]

    def _extract_brand_core(self, text: str) -> str:
        cleaned = text.lower().strip()
        cleaned = re.sub(r"\s*\([^)]*\)\s*", " ", cleaned)
        cleaned = re.split(r"\s*[\|\-–]\s*", cleaned)[0].strip()
        cleaned = _normalize_hebrew(cleaned)
        generic_words = [
            "סושי", "סושיה", "סושייה", "בר", "סושי בר", "מסעדת", "מסעדה",
            "יפנית", "אסייתית", "אסיאתית", "כשר", "למהדרין", "כשרה", "בית יוסף",
            "טבעוני", "טבעונית", "צמחוני", "צמחונית", "הריוניות", "לנשים",
            "בוטיק", "שף", "משלוחים", "מטבח", "אסייתי", "ווק", "ראמן",
            "sushi", "bar", "asian", "japanese", "express", "אקספרס", "בעמ",
            "kosher", "vegan", "vegetarian", "wok", "more",
        ]
        for gw in generic_words:
            cleaned = re.sub(rf"(?:^|\s){re.escape(gw.strip())}(?=\s|$)", " ", cleaned)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        return cleaned

    def fetch_reviews(self, restaurant_id: int) -> list[dict[str, Any]]:
        """Fetches verified customer reviews (with parsed dates and normalized 1-5 star ranks) for a 10Bis restaurantId."""
        if not restaurant_id:
            return []
        if restaurant_id in self.reviews_cache:
            return self.reviews_cache[restaurant_id]

        reviews: list[dict[str, Any]] = []
        try:
            res = self.get(f"/NextApi/GetRestaurantReviews?restaurantId={restaurant_id}")
            if res and res.status_code == 200:
                data = res.json()
                raw_list = data.get("Data", {}).get("reviewsList", []) or []
                for rv in raw_list[:20]:
                    txt = str(rv.get("reviewText") or "").strip()
                    raw_rank = rv.get("reviewRank")
                    norm_rank: Optional[float] = None
                    if raw_rank is not None and float(raw_rank) > 0:
                        norm_rank = round(min(5.0, max(1.0, float(raw_rank) / 2.0)), 2)
                    pub_dt = _parse_10bis_date(rv.get("reviewDate"), rv.get("reviewDateString"))
                    if txt or norm_rank is not None:
                        reviews.append({
                            "text": txt,
                            "rank": norm_rank,
                            "published_at": pub_dt,
                            "source": "10bis",
                        })
        except Exception:
            pass

        self.reviews_cache[restaurant_id] = reviews
        return reviews

    def get_restaurant_by_id(
        self,
        restaurant_id: int,
        city: str,
        target_lat: Optional[float] = None,
        target_lng: Optional[float] = None,
    ) -> Optional[dict[str, Any]]:
        """Deterministic lookup of a 10Bis restaurant by its locked restaurantId."""
        if not restaurant_id:
            return None
        for item in self._preload_city(city):
            if int(item.get("restaurantId") or 0) == restaurant_id:
                return self._format_10bis_item(item)
        if target_lat and target_lng:
            for item in self._preload_coords(float(target_lat), float(target_lng)):
                if int(item.get("restaurantId") or 0) == restaurant_id:
                    return self._format_10bis_item(item)
        return None

    def _format_10bis_item(self, best: dict[str, Any]) -> dict[str, Any]:
        raw_dec = best.get("reviewsRankDecimal")
        raw_int = best.get("reviewsRank")
        rating_val = 0.0
        if raw_dec and float(raw_dec) > 0:
            rating_val = float(raw_dec)
            if rating_val > 5.0:
                rating_val = rating_val / 2.0
        elif raw_int and float(raw_int) > 0:
            rating_val = float(raw_int)
            if rating_val > 5.0:
                rating_val = rating_val / 2.0

        return {
            "restaurantId": int(best.get("restaurantId") or 0),
            "name": best.get("restaurantName"),
            "rating": round(min(5.0, max(1.0, rating_val)), 2) if rating_val > 0 else 0.0,
            "numOfReviews": int(best.get("numOfReviews") or 0),
            "address": best.get("restaurantAddress"),
        }

    def search_restaurant(
        self,
        restaurant_name: str,
        city: str = "תל אביב",
        target_lat: Optional[float] = None,
        target_lng: Optional[float] = None,
        target_address: str = "",
    ) -> Optional[dict[str, Any]]:
        """Searches for a sushi restaurant on 10Bis matching localized brand names and GPS proximity."""
        if not restaurant_name:
            return None

        by_id: dict[int, dict[str, Any]] = {
            int(it["restaurantId"]): it for it in self._preload_city(city) if it.get("restaurantId")
        }
        if target_lat and target_lng:
            city_coords = CITY_COORDINATES.get(city)
            far_from_center = (
                not city_coords
                or _haversine_km(city_coords[0], city_coords[1], float(target_lat), float(target_lng)) > 3.5
            )
            if far_from_center or not by_id:
                for it in self._preload_coords(float(target_lat), float(target_lng)):
                    if it.get("restaurantId") and int(it["restaurantId"]) not in by_id:
                        by_id[int(it["restaurantId"])] = it

        city_items = list(by_id.values())
        if not city_items:
            return None

        query_norm = _normalize_hebrew(restaurant_name)
        query_core = _normalize_hebrew(re.sub(r"\s*\([^)]*\)\s*", " ", restaurant_name))
        query_brand = self._extract_brand_core(restaurant_name)
        addr_norm = _normalize_hebrew(target_address)
        addr_num_match = re.search(r"\d+", addr_norm)
        addr_num = addr_num_match.group(0) if addr_num_match else ""

        candidates: list[tuple[float, dict[str, Any]]] = []

        for item in city_items:
            r_name_raw = str(item.get("restaurantName") or "").strip()
            if not r_name_raw or _is_incompatible_venue_name(r_name_raw, restaurant_name):
                continue

            loc_names = item.get("localizationNames") or {}
            alias_names = [r_name_raw]
            if isinstance(loc_names, dict):
                for ln in loc_names.values():
                    if ln and str(ln).strip() not in alias_names:
                        alias_names.append(str(ln).strip())

            r_addr = _normalize_hebrew(str(item.get("restaurantAddress") or ""))
            item_lat = item.get("latitude")
            item_lng = item.get("longitude")
            dist_km: Optional[float] = None
            if target_lat and target_lng and item_lat and item_lng:
                dist_km = _haversine_km(target_lat, target_lng, float(item_lat), float(item_lng))

            score = 0.0
            for alias in alias_names:
                r_name = _normalize_hebrew(alias)
                r_brand = self._extract_brand_core(alias)
                alias_score = 0.0
                if query_norm == r_name or (query_core and query_core == r_name):
                    alias_score = 100.0
                elif query_core and (_has_whole_phrase(r_name, query_core) or _has_whole_phrase(query_core, r_name)):
                    alias_score = 80.0
                elif query_brand and len(query_brand) >= 2 and r_brand:
                    if query_brand == r_brand:
                        alias_score = 75.0
                    elif len(query_brand) >= 3 and (
                        _has_whole_phrase(r_brand, query_brand)
                        or (len(r_brand) >= 3 and _has_whole_phrase(query_brand, r_brand))
                    ):
                        alias_score = 60.0
                if alias_score > score:
                    score = alias_score

            if score == 0.0:
                if query_brand and _is_sushi_10bis_compatible(item) and any(
                    (_has_hebrew(query_brand) != _has_hebrew(self._extract_brand_core(al)))
                    and _is_translit_match(query_brand, self._extract_brand_core(al), dist_km=dist_km)
                    for al in alias_names
                    if self._extract_brand_core(al)
                ):
                    score = 70.0
                elif (
                    not _has_hebrew(query_core)
                    and dist_km is not None
                    and dist_km <= 0.035
                    and _shares_street_name(target_address, str(item.get("restaurantAddress") or ""), city)
                    and (not addr_num or _has_whole_phrase(r_addr, addr_num))
                    and _is_sushi_10bis_compatible(item)
                ):
                    score = 65.0
                else:
                    continue

            if dist_km is not None:
                if dist_km <= 0.15:
                    score += 50.0
                elif dist_km <= 0.40:
                    score += 25.0
                elif dist_km > 0.7:
                    score -= 40.0

            if addr_num and _has_whole_phrase(r_addr, addr_num):
                score += 20.0

            if score >= 60.0:
                candidates.append((score, item))

        if not candidates:
            return None

        candidates.sort(key=lambda x: x[0], reverse=True)
        return self._format_10bis_item(candidates[0][1])
