import asyncio
import logging
import os
import sqlite3
import time

from aiogram import Bot, Dispatcher, F, types
from aiogram.filters import CommandStart
from aiogram.types import KeyboardButton, ReplyKeyboardMarkup, WebAppInfo
from dotenv import load_dotenv

load_dotenv()

TOKEN = os.getenv("BOT_TOKEN", "8470095947:AAESj_p0MFtn0_UmJ0yzIUlh1fnf0XeCL6s")
WEB_APP_URL = os.getenv("WEB_APP_URL", "https://gangbang2010.github.io/swagapsptypa/")
DB_PATH = os.getenv("DB_PATH", "party_finder.db")
REQUEST_TTL_SECONDS = int(os.getenv("REQUEST_TTL_SECONDS", "3600"))

bot = Bot(token=TOKEN)
dp = Dispatcher()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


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
        "Ник и @username подтянутся в мини-приложении автоматически. "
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
            placeholders = ",".join("?" for _ in candidates)
            profile = conn.execute(f"SELECT * FROM profiles WHERE user_id IN ({placeholders})", candidates).fetchone()
            if not profile:
                await callback.answer("Заявка не найдена. Создай новую в приложении.", show_alert=True)
                await callback.message.edit_text(
                    "ℹ️ Заявка не найдена. Открой приложение, чтобы создать новую."
                )
                return
            await callback.answer("Заявка уже удалена. Открой приложение, чтобы создать заново.", show_alert=True)
            await callback.message.edit_text(
                "ℹ️ Старая заявка уже удалена из поиска. Нажми «Изменить», чтобы опубликовать новую."
            )
            return

        conn.execute(
            "UPDATE requests SET created_at = ?, expires_at = ? WHERE user_id = ?",
            (now, expires_at, matched_key),
        )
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
        conn.commit()

    await callback.answer("Заявка удалена 🗑")
    await callback.message.edit_text("🗑 <b>Заявка удалена из поиска.</b>", parse_mode="HTML")


async def main():
    logging.basicConfig(level=logging.INFO)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
