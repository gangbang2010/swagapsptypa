import asyncio
import logging
import os
import sqlite3
import time

from aiogram import Bot, Dispatcher, F, types
from aiogram.filters import CommandStart
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, KeyboardButton, ReplyKeyboardMarkup, WebAppInfo
from dotenv import load_dotenv

load_dotenv()

TOKEN = os.getenv("BOT_TOKEN", "8470095947:AAESj_p0MFtn0_UmJ0yzIUlh1fnf0XeCL6s")
WEB_APP_URL = os.getenv("WEB_APP_URL", "https://gangbang2010.github.io/swagapsptypa/")
DB_PATH = os.getenv("DB_PATH", "party_finder.db")
REQUEST_TTL_SECONDS = int(os.getenv("REQUEST_TTL_SECONDS", "3600"))
WARN_BEFORE_SECONDS = 600  # 10 минут до удаления

bot = Bot(token=TOKEN)
dp = Dispatcher()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def ensure_tables() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                chat_id INTEGER NOT NULL,
                kind TEXT NOT NULL,
                payload TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                sent_at INTEGER
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS expiry_warnings (
                request_user_id TEXT PRIMARY KEY,
                expires_at INTEGER NOT NULL,
                warned_at INTEGER NOT NULL
            )
            """
        )
        conn.commit()


def _format_tg_user_greeting(user: types.User | None) -> str:
    if not user:
        return "Игрок"
    full_name = " ".join(p for p in (user.first_name, user.last_name) if p).strip()
    if user.username and full_name:
        return f"{full_name} (@{user.username})"
    if user.username:
        return f"@{user.username}"
    return full_name or f"ID {user.id}"


@dp.message(CommandStart())
async def cmd_start(message: types.Message):
    greeting = _format_tg_user_greeting(message.from_user)
    kb = ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text="🎮 Открыть поиск пати", web_app=WebAppInfo(url=WEB_APP_URL))]
        ],
        resize_keyboard=True,
    )
    await message.answer(
        f"Йо, {greeting}! Это приложение для поиска пати в Dota 2.\n"
        "Нажми кнопку ниже, чтобы открыть поиск пати и профиль.",
        reply_markup=kb,
    )


def _candidate_user_keys(user_key: str, tg_user_id: int | None) -> list[str]:
    keys = [user_key]
    if tg_user_id is not None:
        for candidate in (f"tg:{tg_user_id}", f"id:{tg_user_id}", str(tg_user_id)):
            if candidate not in keys:
                keys.append(candidate)
    return keys


@dp.callback_query(F.data.startswith("req:extend:"))
async def cb_extend_request(callback: types.CallbackQuery):
    user_key = callback.data.split(":", 2)[2]
    tg_id = callback.from_user.id if callback.from_user else None
    candidates = _candidate_user_keys(user_key, tg_id)
    now = int(time.time())
    expires_at = now + REQUEST_TTL_SECONDS

    with get_conn() as conn:
        row = None
        matched_key = user_key
        for key in candidates:
            row = conn.execute("SELECT * FROM requests WHERE user_id = ?", (key,)).fetchone()
            if row:
                matched_key = key
                break
        if not row:
            await callback.answer("Заявка не найдена. Создай новую в приложении.", show_alert=True)
            await callback.message.edit_text("ℹ️ Заявка не найдена. Открой приложение, чтобы создать новую.")
            return

        conn.execute(
            "UPDATE requests SET created_at = ?, expires_at = ? WHERE user_id = ?",
            (now, expires_at, matched_key),
        )
        conn.execute("DELETE FROM expiry_warnings WHERE request_user_id = ?", (matched_key,))
        conn.commit()

    await callback.answer("Заявка продлена на 1 час ✅")
    await callback.message.edit_text("✅ <b>Заявка продлена ещё на 1 час!</b>", parse_mode="HTML")


@dp.callback_query(F.data.startswith("req:delete:"))
async def cb_delete_request(callback: types.CallbackQuery):
    user_key = callback.data.split(":", 2)[2]
    tg_id = callback.from_user.id if callback.from_user else None
    candidates = _candidate_user_keys(user_key, tg_id)

    with get_conn() as conn:
        placeholders = ",".join("?" for _ in candidates)
        conn.execute(f"DELETE FROM requests WHERE user_id IN ({placeholders})", candidates)
        conn.execute(f"DELETE FROM expiry_warnings WHERE request_user_id IN ({placeholders})", candidates)
        conn.commit()

    await callback.answer("Заявка удалена 🗑")
    await callback.message.edit_text("🗑 <b>Заявка удалена из поиска.</b>", parse_mode="HTML")


async def notify_worker() -> None:
    while True:
        try:
            now = int(time.time())
            with get_conn() as conn:
                # 1. Queue notifications (published, invite)
                cols = {r[1] for r in conn.execute("PRAGMA table_info(notifications)").fetchall()}
                if "sent_at" in cols:
                    pending = conn.execute(
                        "SELECT id, chat_id, kind, payload FROM notifications WHERE sent_at IS NULL ORDER BY id ASC LIMIT 30"
                    ).fetchall()
                    for row in pending:
                        try:
                            if row["kind"] == "published":
                                await bot.send_message(
                                    row["chat_id"],
                                    "📢 <b>Анкета опубликована!</b>\n"
                                    "Она автоматически удалится через 1 час. За 10 минут до удаления придёт сообщение — продлевать или нет.",
                                    parse_mode="HTML",
                                )
                            elif row["kind"] == "invite":
                                inviter = row["payload"] or "игрок"
                                await bot.send_message(
                                    row["chat_id"],
                                    f"🎮 <b>Мы нашли для вас пати!</b>\n"
                                    f"Игрок {inviter} нажал «Позвать в пати».",
                                    parse_mode="HTML",
                                )
                            conn.execute("UPDATE notifications SET sent_at = ? WHERE id = ?", (now, row["id"]))
                        except Exception as exc:
                            logging.warning("Failed to send notification %s: %s", row["id"], exc)

                # 2. 10-minute pre-expiry warnings
                req_cols = {r[1] for r in conn.execute("PRAGMA table_info(requests)").fetchall()}
                if "tg_chat_id" in req_cols and "expires_at" in req_cols:
                    rows = conn.execute(
                        "SELECT user_id, tg_chat_id, expires_at FROM requests WHERE tg_chat_id IS NOT NULL AND expires_at > ?",
                        (now,),
                    ).fetchall()
                    for r in rows:
                        left = int(r["expires_at"]) - now
                        if left <= WARN_BEFORE_SECONDS:
                            warned = conn.execute(
                                "SELECT expires_at FROM expiry_warnings WHERE request_user_id = ?",
                                (r["user_id"],),
                            ).fetchone()
                            if not warned or int(warned["expires_at"]) != int(r["expires_at"]):
                                kb = InlineKeyboardMarkup(
                                    inline_keyboard=[
                                        [
                                            InlineKeyboardButton(text="Продлить на 1 час", callback_data=f"req:extend:{r['user_id']}"),
                                            InlineKeyboardButton(text="Удалить", callback_data=f"req:delete:{r['user_id']}"),
                                        ]
                                    ]
                                )
                                try:
                                    await bot.send_message(
                                        int(r["tg_chat_id"]),
                                        "⏳ <b>До удаления анкеты осталось 10 минут.</b>\nПродлеваем ещё на 1 час?",
                                        reply_markup=kb,
                                        parse_mode="HTML",
                                    )
                                    conn.execute(
                                        "INSERT OR REPLACE INTO expiry_warnings (request_user_id, expires_at, warned_at) VALUES (?, ?, ?)",
                                        (r["user_id"], int(r["expires_at"]), now),
                                    )
                                except Exception as exc:
                                    logging.warning("Failed to send expiry warning for %s: %s", r["user_id"], exc)
                conn.commit()
        except Exception as exc:
            logging.warning("notify_worker error: %s", exc)
        await asyncio.sleep(15)


async def main():
    logging.basicConfig(level=logging.INFO)
    ensure_tables()
    asyncio.create_task(notify_worker())
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
