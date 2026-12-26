import json
import os
import sqlite3
from datetime import datetime, timezone
from typing import Any, Optional


def format_hebrew_duration(total_seconds: float) -> str:
    days = max(1, int(total_seconds // 86400) + (1 if total_seconds % 86400 >= 3600 else 0))
    if total_seconds < 86400:
        hours = max(1, int(total_seconds // 3600))
        return f"יום 1 ({hours} שעות)"
    if days == 1:
        return "יום אחד"
    if days == 2:
        return "יומיים"
    if days < 7:
        return f"{days} ימים"
    if days < 30:
        weeks = days // 7
        rem_days = days % 7
        w_str = "שבוע אחד" if weeks == 1 else ("שבועיים" if weeks == 2 else f"{weeks} שבועות")
        if rem_days == 0:
            return f"{days} ימים ({w_str})"
        return f"{days} ימים ({w_str} ו-{rem_days} ימים)"
    months = days // 30
    rem_days = days % 30
    weeks = round(days / 7)
    m_str = "חודש" if months == 1 else ("חודשיים" if months == 2 else f"{months} חודשים")
    if rem_days == 0:
        return f"{days} ימים ({m_str} / כ-{weeks} שבועות)"
    return f"{days} ימים ({m_str} ו-{rem_days} ימים / כ-{weeks} שבועות)"


def update_master_history(top_master: dict[str, Any], history_path: str) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()

    history: dict[str, Any] = {"last_updated": now_iso, "reigns": []}
    if os.path.exists(history_path):
        try:
            with open(history_path, "r", encoding="utf-8") as f:
                history = json.load(f)
        except Exception as e:
            print(f"Warning loading master_history.json: {e}")

    reigns: list[dict[str, Any]] = history.get("reigns", [])
    if not top_master:
        return history

    active_reign: Optional[dict[str, Any]] = (
        reigns[-1] if (reigns and reigns[-1].get("ended_at") is None) else None
    )

    if active_reign and (
        active_reign.get("platform_id") == top_master["platform_id"]
        or (active_reign.get("name") == top_master["name"] and active_reign.get("city") == top_master["city"])
    ):
        active_reign["name"] = top_master["name"]
        active_reign["city"] = top_master["city"]
        active_reign["address"] = top_master.get("address", "")
        active_reign["current_score"] = top_master["bayesian_average"]
        active_reign["peak_score"] = max(
            float(active_reign.get("peak_score", top_master["bayesian_average"])),
            float(top_master["bayesian_average"]),
        )
        try:
            started_dt = datetime.fromisoformat(active_reign["started_at"])
            active_reign["duration_seconds"] = int(max(0, (now - started_dt).total_seconds()))
        except Exception:
            pass
    else:
        if active_reign:
            active_reign["ended_at"] = now_iso
            try:
                started_dt = datetime.fromisoformat(active_reign["started_at"])
                active_reign["duration_seconds"] = int(max(0, (now - started_dt).total_seconds()))
            except Exception:
                pass

        reigns.append({
            "platform_id": top_master["platform_id"],
            "name": top_master["name"],
            "city": top_master["city"],
            "address": top_master.get("address", ""),
            "started_at": now_iso,
            "ended_at": None,
            "score_at_start": top_master["bayesian_average"],
            "current_score": top_master["bayesian_average"],
            "peak_score": top_master["bayesian_average"],
            "duration_seconds": 0,
        })

    history["last_updated"] = now_iso
    history["reigns"] = reigns

    with open(history_path, "w", encoding="utf-8") as f:
        json.dump(history, f, ensure_ascii=False, indent=2)

    return history


def export_all() -> None:
    base_dir = os.path.dirname(os.path.abspath(__file__))
    db_path = os.path.join(base_dir, "sushi_radar.db")
    json_out_path = os.path.join(base_dir, "..", "frontend", "src", "data", "restaurants_data.json")
    history_out_path = os.path.join(base_dir, "..", "frontend", "src", "data", "master_history.json")

    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute("SELECT * FROM restaurants ORDER BY bayesian_average DESC, id ASC")
    rows = cur.fetchall()

    result: list[dict[str, Any]] = []
    for idx, r in enumerate(rows, 1):
        d = dict(r)
        out = {
            "id": d["id"],
            "name": d["name"],
            "city": d["city"],
            "region": d["region"],
            "platform_id": d["platform_id"],
            "address": d["address"] or "",
            "lat": d.get("lat"),
            "lng": d.get("lng"),
            "google_place_id": d.get("google_place_id"),
            "national_rank": idx,
            "bayesian_average": d["bayesian_average"],
            "last_score": d["last_score"],
            "total_reviews": d["total_reviews"],
            "google_rating": d["google_rating"],
            "google_ratings_total": d["google_ratings_total"],
            "wolt_rating": d.get("wolt_rating"),
            "wolt_slug": d.get("wolt_slug"),
            "tenbis_rating": d.get("tenbis_rating"),
            "tenbis_id": d.get("tenbis_id"),
            "is_vegan_only": bool(d.get("is_vegan_only")),
        }
        oh_raw = d.get("opening_hours_json")
        if oh_raw:
            try:
                oh_parsed = json.loads(oh_raw)
                if isinstance(oh_parsed, dict) and (oh_parsed.get("periods") or oh_parsed.get("weekday_text")):
                    out["opening_hours"] = oh_parsed
            except (TypeError, json.JSONDecodeError):
                pass
        meta_raw = d.get("google_meta_json")
        if meta_raw:
            try:
                meta_parsed = json.loads(meta_raw)
                if isinstance(meta_parsed, dict) and meta_parsed:
                    out["google_meta"] = meta_parsed
            except (TypeError, json.JSONDecodeError):
                pass
        result.append(out)

    with open(json_out_path, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)

    if result:
        update_master_history(result[0], history_out_path)

    conn.close()


if __name__ == "__main__":
    export_all()
