from contextlib import asynccontextmanager
from typing import List
import json
import os
from fastapi import FastAPI, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
import uvicorn

import models
import schemas
from database import engine, get_db
from worker import run_daily_scan, send_telegram_alert

models.Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield


app = FastAPI(title="SushiRadar API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.api_route("/api/health", methods=["GET", "HEAD"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/admin/trigger-scan")
async def trigger_scan(background_tasks: BackgroundTasks) -> dict[str, str]:
    background_tasks.add_task(run_daily_scan)
    return {"status": "scan_started", "message": "Daily sushi scan cycle triggered in background"}


@app.get("/api/admin/test-telegram")
async def test_telegram() -> dict[str, str]:
    try:
        send_telegram_alert("🍣 *SushiRadar:* חיבור הטלגרם נבדק ונמצא תקין!")
        return {"status": "ok", "message": "Telegram test message sent successfully"}
    except Exception as e:
        return {"status": "error", "message": str(e)}


@app.get("/api/rankings/national")
def get_national_master(db: Session = Depends(get_db)) -> dict[str, object]:
    top_restaurants = (
        db.query(models.Restaurant)
        .order_by(models.Restaurant.bayesian_average.desc(), models.Restaurant.id.asc())
        .limit(10)
        .all()
    )
    if not top_restaurants:
        return {"king": None, "runnersUp": []}
    return {"king": top_restaurants[0], "runnersUp": top_restaurants[1:]}


@app.get("/api/rankings/region/{region_id}", response_model=List[schemas.RestaurantSchema])
def get_regional_rankings(region_id: str, db: Session = Depends(get_db)):
    return (
        db.query(models.Restaurant)
        .filter(models.Restaurant.region == region_id)
        .order_by(models.Restaurant.bayesian_average.desc(), models.Restaurant.id.asc())
        .limit(10)
        .all()
    )


@app.get("/api/restaurants/search")
def search_restaurant(q: str = "", lang: str = "he", db: Session = Depends(get_db)) -> dict[str, object]:
    if not q or len(q.strip()) < 2:
        return {"exists": False, "message": "אנא הזן שם ארוך יותר" if lang == "he" else "Please enter a longer name"}

    query_str = q.strip()
    exists = db.query(models.Restaurant).filter(models.Restaurant.name.like(f"%{query_str}%")).first()
    if exists:
        return {
            "exists": True,
            "message": f"כן! העסק '{exists.name}' מזוהה ונמצא במעקב הרדאר."
            if lang == "he"
            else f"Yes! '{exists.name}' is tracked by SushiRadar.",
        }

    seeds_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "auto_seeds.json")
    if os.path.exists(seeds_path):
        try:
            with open(seeds_path, "r", encoding="utf-8") as f:
                for s in json.load(f):
                    if query_str in str(s.get("query", "")):
                        return {
                            "exists": True,
                            "message": "מעולה! הסושייה בתור לסריקה הקרובה."
                            if lang == "he"
                            else "Queued for the next radar scan.",
                        }
        except Exception:
            pass

    wa_text = f"היי, הסושייה שלי ({query_str}) לא נמצאה ברדאר" if lang == "he" else f"Hi, my sushi place ({query_str}) was not found"
    return {
        "exists": False,
        "message": "לא נמצא בסורק, אם זו טעות - צור איתנו קשר" if lang == "he" else "Not found in the scanner — contact us",
        "whatsapp_link": f"https://wa.me/972523445081?text={wa_text}",
    }


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
