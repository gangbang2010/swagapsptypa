import asyncio
import html
import logging
import os
import sqlite3
import time
from contextlib import asynccontextmanager
from typing import List, Optional

import aiohttp
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("dota-pf-server")

BOT_TOKEN = os.getenv("BOT_TOKEN", "8470095947:AAESj_p0MFtn0_UmJ0yzIUlh1fnf0XeCL6s")
WEB_APP_URL = os.getenv("WEB_APP_URL", "https://gangbang2010.github.io/swagapsptypa/")
DB_PATH = os.getenv("DB_PATH", "party_finder.db")
REQUEST_TTL_SECONDS = int(os.getenv("REQUEST_TTL_SECONDS", "3600"))  # 1 час = 3600 сек
CLEANUP_INTERVAL_SECONDS = int(os.getenv("CLEANUP_INTERVAL_SECONDS", "30"))


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS profiles (
                user_id TEXT PRIMARY KEY,
                username TEXT NOT NULL DEFAULT '',
                mmr INTEGER NOT NULL,
                behavior_score INTEGER NOT NULL,
                dota_id TEXT NOT NULL,
                discord_link TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS requests (
                user_id TEXT PRIMARY KEY,
                tg_chat_id INTEGER,
                username TEXT NOT NULL DEFAULT '',
                positions TEXT NOT NULL,
                mmr INTEGER NOT NULL,
                behavior_score INTEGER NOT NULL,
                dota_id TEXT NOT NULL,
                mic INTEGER NOT NULL DEFAULT 1,
                discord_link TEXT NOT NULL,
                comment TEXT NOT NULL DEFAULT '',
                created_at INTEGER NOT NULL,
                expires_at INTEGER NOT NULL
            )
            """
        )
        conn.commit()


async def send_telegram_expired_notification(chat_id: int, req_data: dict) -> None:
    if not BOT_TOKEN or not chat_id:
        return

    positions = html.escape(req_data.get("positions", ""))
    mmr = html.escape(str(req_data.get("mmr", "")))
    url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"

    edit_url = f"{WEB_APP_URL.rstrip('/')}?action=edit"
    payload = {
        "chat_id": chat_id,
        "text": (
            "⏰ <b>Срок твоей заявки (1 час) истёк</b>\n"
            f"Она была автоматически убрана из поиска пати.\n\n"
            f"🎯 Позиции: {positions}\n"
            f"🏆 MMR: {mmr}\n\n"
            "Что сделать с заявкой?"
        ),
        "parse_mode": "HTML",
        "reply_markup": {
            "inline_keyboard": [
                [
                    {"text": "🔄 Продлить на 1 час", "callback_data": f"req:extend:{req_data['user_id']}"},
                    {"text": "🗑 Удалить", "callback_data": f"req:delete:{req_data['user_id']}"},
                ],
                [
                    {"text": "✏️ Изменить", "web_app": {"url": edit_url}},
                ],
            ]
        },
    }

    try:
        async with aiohttp.ClientSession() as session:
            async with session.post(url, json=payload, timeout=aiohttp.ClientTimeout(total=10)) as resp:
                if resp.status != 200:
                    body = await resp.text()
                    logger.warning("Telegram sendMessage failed (%s): %s", resp.status, body)
    except Exception as exc:
        logger.exception("Failed to send expiration notification: %s", exc)


async def cleanup_expired_requests_loop() -> None:
    while True:
        try:
            now = int(time.time())
            expired_rows = []
            with get_conn() as conn:
                cur = conn.execute(
                    "SELECT * FROM requests WHERE expires_at <= ?",
                    (now,),
                )
                expired_rows = [dict(row) for row in cur.fetchall()]
                if expired_rows:
                    conn.execute(
                        "DELETE FROM requests WHERE expires_at <= ?",
                        (now,),
                    )
                    conn.commit()

            for row in expired_rows:
                logger.info("Expired request removed for user_id=%s", row["user_id"])
                chat_id = row.get("tg_chat_id")
                if chat_id:
                    await send_telegram_expired_notification(int(chat_id), row)
        except Exception as exc:
            logger.exception("Error in cleanup_expired_requests_loop: %s", exc)

        await asyncio.sleep(CLEANUP_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    task = asyncio.create_task(cleanup_expired_requests_loop())
    logger.info("Server started, DB initialized, TTL=%ss", REQUEST_TTL_SECONDS)
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="Dota 2 Party Finder API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProfilePayload(BaseModel):
    user_id: str = Field(..., min_length=1)
    username: str = ""
    mmr: int = Field(..., ge=0)
    behavior_score: int = Field(..., ge=0, le=12000)
    dota_id: str = Field(..., min_length=1)
    discord_link: str = Field(..., min_length=1)


class RequestPayload(BaseModel):
    user_id: str = Field(..., min_length=1)
    tg_chat_id: Optional[int] = None
    username: str = ""
    positions: List[str] = Field(..., min_length=1)
    mmr: int = Field(..., ge=0)
    behavior_score: int = Field(..., ge=0, le=12000)
    dota_id: str = Field(..., min_length=1)
    mic: bool = True
    discord_link: str = Field(..., min_length=1)
    comment: str = ""
    save_to_profile: bool = False


def row_to_request(row: sqlite3.Row) -> dict:
    positions_raw = row["positions"] or ""
    positions = [p for p in positions_raw.split(",") if p]
    return {
        "user_id": row["user_id"],
        "owner_key": row["user_id"],
        "tg_chat_id": row["tg_chat_id"],
        "username": row["username"] or row["user_id"],
        "positions": positions,
        "mmr": row["mmr"],
        "behavior_score": row["behavior_score"],
        "dota_id": row["dota_id"],
        "mic": bool(row["mic"]),
        "discord_link": row["discord_link"],
        "comment": row["comment"] or "",
        "created_at": row["created_at"],
        "expires_at": row["expires_at"],
    }


@app.get("/api/health")
async def health():
    return {"status": "ok", "ttl_seconds": REQUEST_TTL_SECONDS}


@app.get("/api/profile/{user_id}")
async def get_profile(user_id: str):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM profiles WHERE user_id = ?", (user_id,)).fetchone()
    if not row:
        return {"profile": None}
    return {
        "profile": {
            "user_id": row["user_id"],
            "username": row["username"],
            "mmr": row["mmr"],
            "behavior_score": row["behavior_score"],
            "dota_id": row["dota_id"],
            "discord_link": row["discord_link"],
            "updated_at": row["updated_at"],
        }
    }


@app.post("/api/profile")
async def save_profile(payload: ProfilePayload):
    now = int(time.time())
    dota_id = payload.dota_id.strip()
    discord_link = payload.discord_link.strip()
    if not dota_id or not discord_link:
        raise HTTPException(status_code=400, detail="ID Dota 2 и Discord обязательны")

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO profiles (user_id, username, mmr, behavior_score, dota_id, discord_link, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                username = excluded.username,
                mmr = excluded.mmr,
                behavior_score = excluded.behavior_score,
                dota_id = excluded.dota_id,
                discord_link = excluded.discord_link,
                updated_at = excluded.updated_at
            """,
            (
                payload.user_id.strip(),
                payload.username.strip(),
                payload.mmr,
                payload.behavior_score,
                dota_id,
                discord_link,
                now,
            ),
        )
        conn.commit()
    return {"status": "ok", "updated_at": now}


@app.get("/api/requests")
async def list_requests(
    positions: Optional[str] = Query(default=None, description="Через запятую, напр. 3,4"),
    mmr_min: Optional[int] = Query(default=None, ge=0),
    mmr_max: Optional[int] = Query(default=None, ge=0),
    behavior_min: Optional[int] = Query(default=None, ge=0, le=12000),
    mic: Optional[str] = Query(default=None, description="all | yes | no"),
):
    now = int(time.time())
    with get_conn() as conn:
        conn.execute("DELETE FROM requests WHERE expires_at <= ?", (now,))
        conn.commit()
        rows = conn.execute(
            "SELECT * FROM requests WHERE expires_at > ? ORDER BY created_at DESC",
            (now,),
        ).fetchall()

    selected_pos = {p.strip() for p in positions.split(",") if p.strip()} if positions else set()

    items = []
    for row in rows:
        item = row_to_request(row)
        if selected_pos and not any(pos in selected_pos for pos in item["positions"]):
            continue
        if mmr_min is not None and item["mmr"] < mmr_min:
            continue
        if mmr_max is not None and item["mmr"] > mmr_max:
            continue
        if behavior_min is not None and item["behavior_score"] < behavior_min:
            continue
        if mic == "yes" and not item["mic"]:
            continue
        if mic == "no" and item["mic"]:
            continue
        items.append(item)

    return {"requests": items, "server_time": now}


@app.post("/api/requests")
async def create_or_update_request(payload: RequestPayload):
    now = int(time.time())
    expires_at = now + REQUEST_TTL_SECONDS
    user_id = payload.user_id.strip()
    dota_id = payload.dota_id.strip()
    discord_link = payload.discord_link.strip()
    clean_positions = sorted({str(p).strip() for p in payload.positions if str(p).strip() in {"1", "2", "3", "4", "5"}})

    if not clean_positions:
        raise HTTPException(status_code=400, detail="Выбери хотя бы одну позицию (1–5)")
    if not dota_id or not discord_link:
        raise HTTPException(status_code=400, detail="ID Dota 2 и Discord обязательны")

    positions_str = ",".join(clean_positions)
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO requests (
                user_id, tg_chat_id, username, positions, mmr, behavior_score,
                dota_id, mic, discord_link, comment, created_at, expires_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                tg_chat_id = COALESCE(excluded.tg_chat_id, requests.tg_chat_id),
                username = excluded.username,
                positions = excluded.positions,
                mmr = excluded.mmr,
                behavior_score = excluded.behavior_score,
                dota_id = excluded.dota_id,
                mic = excluded.mic,
                discord_link = excluded.discord_link,
                comment = excluded.comment,
                created_at = excluded.created_at,
                expires_at = excluded.expires_at
            """,
            (
                user_id,
                payload.tg_chat_id,
                payload.username.strip(),
                positions_str,
                payload.mmr,
                payload.behavior_score,
                dota_id,
                1 if payload.mic else 0,
                discord_link,
                payload.comment.strip(),
                now,
                expires_at,
            ),
        )

        if payload.save_to_profile:
            conn.execute(
                """
                INSERT INTO profiles (user_id, username, mmr, behavior_score, dota_id, discord_link, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    username = excluded.username,
                    mmr = excluded.mmr,
                    behavior_score = excluded.behavior_score,
                    dota_id = excluded.dota_id,
                    discord_link = excluded.discord_link,
                    updated_at = excluded.updated_at
                """,
                (
                    user_id,
                    payload.username.strip(),
                    payload.mmr,
                    payload.behavior_score,
                    dota_id,
                    discord_link,
                    now,
                ),
            )
        conn.commit()
        row = conn.execute("SELECT * FROM requests WHERE user_id = ?", (user_id,)).fetchone()

    return {"status": "ok", "request": row_to_request(row)}


@app.post("/api/requests/{user_id}/extend")
async def extend_request(user_id: str):
    now = int(time.time())
    expires_at = now + REQUEST_TTL_SECONDS
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM requests WHERE user_id = ?", (user_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Заявка не найдена")
        conn.execute(
            "UPDATE requests SET created_at = ?, expires_at = ? WHERE user_id = ?",
            (now, expires_at, user_id),
        )
        conn.commit()
        updated = conn.execute("SELECT * FROM requests WHERE user_id = ?", (user_id,)).fetchone()
    return {"status": "ok", "request": row_to_request(updated)}


@app.delete("/api/requests/{user_id}")
async def delete_request(user_id: str):
    with get_conn() as conn:
        conn.execute("DELETE FROM requests WHERE user_id = ?", (user_id,))
        conn.commit()
    return {"status": "ok"}
