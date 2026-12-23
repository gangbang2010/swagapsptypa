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


@dp.message(CommandStart())
async def cmd_start(message: types.Message):
    kb = ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text="🎮 Открыть поиск пати", web_app=WebAppInfo(url=WEB_APP_URL))]
        ],
        resize_keyboard=True,
    )
    await message.answer(
        "Йо! Это приложение для поиска пати в Dota 2.\n"
        "Нажми кнопку ниже, чтобы открыть поиск пати и профиль.",
        reply_markup=kb,
    )


@dp.callback_query(F.data.startswith("req:extend:"))
async def cb_extend_request(callback: types.CallbackQuery):
    user_key = callback.data.split(":", 2)[2]
    now = int(time.time())
    expires_at = now + REQUEST_TTL_SECONDS

    with get_conn() as conn:
        row = conn.execute("SELECT * FROM requests WHERE user_id = ?", (user_key,)).fetchone()
        if not row:
            profile = conn.execute("SELECT * FROM profiles WHERE user_id = ?", (user_key,)).fetchone()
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
            (now, expires_at, user_key),
        )
        conn.commit()

    await callback.answer("Заявка продлена на 1 час ✅")
    await callback.message.edit_text("✅ <b>Заявка продлена ещё на 1 час!</b>", parse_mode="HTML")


@dp.callback_query(F.data.startswith("req:delete:"))
async def cb_delete_request(callback: types.CallbackQuery):
    user_key = callback.data.split(":", 2)[2]

    with get_conn() as conn:
        conn.execute("DELETE FROM requests WHERE user_id = ?", (user_key,))
        conn.commit()

    await callback.answer("Заявка удалена 🗑")
    await callback.message.edit_text("🗑 <b>Заявка удалена из поиска.</b>", parse_mode="HTML")


async def main():
    logging.basicConfig(level=logging.INFO)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
