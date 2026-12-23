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
        "Нажми кнопку ниже, чтобы открыть поиск пати и профиль.",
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
        users_db[user_id]["request"] = {
            "user_id": user_id,
            "username": tg_username,
            "positions": data.get("positions", []),
            "mmr": data.get("mmr"),
            "behavior_score": data.get("behavior_score"),
            "friend_id": data.get("friend_id"),
            "mic": data.get("mic"),
            "discord": data.get("discord"),
            "discord_link": data.get("discord_link", ""),
            "comment": data.get("comment", ""),
        }

        profile_saved_note = ""
        if data.get("save_to_profile"):
            users_db[user_id]["profile"] = {
                "telegram": {"id": user_id, "username": tg_username},
                "mmr": data.get("mmr"),
                "behavior_score": data.get("behavior_score"),
                "friend_id": data.get("friend_id"),
                "discord": {
                    "enabled": bool(data.get("discord")),
                    "link": data.get("discord_link", ""),
                },
            }
            profile_saved_note = "\n\n💾 <i>Данные также сохранены в твой профиль!</i>"

        positions = ", ".join(data.get("positions", []))
        mic = "✅ Есть" if data.get("mic") else "❌ Нет"
        ds = "✅ Есть" if data.get("discord") else "❌ Нет"
        ds_link = f" ({data.get('discord_link')})" if data.get("discord") and data.get("discord_link") else ""
        comment = data.get("comment") or "Без комментария"

        await message.answer(
            f"<b>✅ Заявка отправлена в общий поиск!</b>\n\n"
            f"✈️ Telegram: {tg_username}\n"
            f"🎯 Позиции: {positions}\n"
            f"🏆 MMR: {data.get('mmr')}\n"
            f"⭐ Порядочность: {data.get('behavior_score')}\n"
            f"🆔 Friend ID: {data.get('friend_id')}\n"
            f"🎤 Микрофон: {mic}\n"
            f"🎧 Discord: {ds}{ds_link}\n"
            f"💬 Коммент: {comment}"
            f"{profile_saved_note}",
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
