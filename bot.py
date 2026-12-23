import asyncio
import json
import logging
from aiogram import Bot, Dispatcher, types, F
from aiogram.filters import CommandStart
from aiogram.types import WebAppInfo, ReplyKeyboardMarkup, KeyboardButton

TOKEN = "8470095947:AAESj_p0MFtn0_UmJ0yzIUlh1fnf0XeCL6s"
WEB_APP_URL = "https://gangbang2010.github.io/swagapsptypa/"

bot = Bot(token=TOKEN)
dp = Dispatcher()

# Простая "база данных" в памяти (для продакшена лучше заменить на SQLite/PostgreSQL)
users_db = {}


@dp.message(CommandStart())
async def cmd_start(message: types.Message):
    kb = ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text="🎮 Открыть поиск пати", web_app=WebAppInfo(url=WEB_APP_URL))]
        ],
        resize_keyboard=True
    )
    await message.answer(
        "Йо! Это приложение для поиска пати в Dota 2.\n"
        "Нажми кнопку ниже, чтобы настроить профиль, выбрать позиции и найти тиммейтов.",
        reply_markup=kb
    )


@dp.message(F.web_app_data)
async def handle_web_app_data(message: types.Message):
    data = json.loads(message.web_app_data.data)
    user_id = message.from_user.id
    tg_username = f"@{message.from_user.username}" if message.from_user.username else f"id:{user_id}"

    if user_id not in users_db:
        users_db[user_id] = {}

    if data.get("type") == "request":
        users_db[user_id]["request"] = data
        positions = ", ".join(data.get("positions", []))
        mic = "✅ Есть" if data.get("mic") else "❌ Нет"
        ds = "✅ Есть" if data.get("discord") else "❌ Нет"
        comment = data.get("comment") or "Без комментария"

        await message.answer(
            f"<b>✅ Твоя заявка обновлена!</b>\n\n"
            f"🎯 Позиции: {positions}\n"
            f"🎤 Микрофон: {mic}\n"
            f"🎧 Discord: {ds}\n"
            f"💬 Коммент: {comment}",
            parse_mode="HTML"
        )

    elif data.get("type") == "profile":
        mmr = data.get("mmr")
        behavior = data.get("behavior_score")
        friend_id = (data.get("friend_id") or "").strip()

        if mmr is None or behavior is None or not friend_id:
            await message.answer(
                "<b>⚠️ Не все обязательные поля заполнены!</b>\n"
                "Укажи MMR, порядочность (0–12000) и Friend ID.",
                parse_mode="HTML"
            )
            return

        # Гарантированно сохраняем актуальный Telegram пользователя из самого апдейта
        data["telegram"] = {
            "id": user_id,
            "username": tg_username
        }
        users_db[user_id]["profile"] = data

        ds_info = data.get("discord", {})
        ds_text = (ds_info.get("link") or "не указан") if ds_info.get("enabled") else "не указан"

        await message.answer(
            f"<b>👤 Профиль сохранен!</b>\n\n"
            f"✈️ Telegram: {tg_username}\n"
            f"🏆 MMR: {mmr}\n"
            f"⭐ Порядочность: {behavior}\n"
            f"🆔 Friend ID: {friend_id}\n"
            f"🎧 Discord: {ds_text}",
            parse_mode="HTML"
        )


async def main():
    logging.basicConfig(level=logging.INFO)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
