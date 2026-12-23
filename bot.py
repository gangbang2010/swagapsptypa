import asyncio
import html
import json
import logging
import os
from aiogram import Bot, Dispatcher, types, F
from aiogram.filters import CommandStart
from aiogram.types import WebAppInfo, ReplyKeyboardMarkup, KeyboardButton

TOKEN = os.getenv("BOT_TOKEN", "8470095947:AAESj_p0MFtn0_UmJ0yzIUlh1fnf0XeCL6s")
WEB_APP_URL = "https://gangbang2010.github.io/swagapsptypa/"

bot = Bot(token=TOKEN)
dp = Dispatcher()

# Простая "база данных" в памяти (для продакшена лучше заменить на SQLite/PostgreSQL)
users_db = {}


def _extract_discord_link(data: dict) -> str:
    discord_val = data.get("discord_link")
    if isinstance(discord_val, str) and discord_val.strip():
        return discord_val.strip()

    discord_obj = data.get("discord")
    if isinstance(discord_obj, dict):
        return str(discord_obj.get("link") or "").strip()
    return ""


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
    try:
        data = json.loads(message.web_app_data.data)
    except json.JSONDecodeError:
        await message.answer("⚠️ Не удалось прочитать данные из приложения.")
        return

    user_id = message.from_user.id
    tg_username = f"@{message.from_user.username}" if message.from_user.username else f"id:{user_id}"

    if user_id not in users_db:
        users_db[user_id] = {}

    if data.get("type") == "request":
        dota_id = str(data.get("dota_id") or data.get("friend_id") or "").strip()
        discord_link = _extract_discord_link(data)
        mmr = data.get("mmr")
        behavior_score = data.get("behavior_score")
        positions_list = data.get("positions") or []

        if mmr is None or behavior_score is None or not dota_id or not discord_link or not positions_list:
            await message.answer(
                "<b>⚠️ Не все обязательные поля заявки заполнены!</b>\n"
                "Укажи позиции, MMR, порядочность (0–12000), ID Dota 2 и Discord.",
                parse_mode="HTML"
            )
            return

        users_db[user_id]["request"] = {
            "user_id": user_id,
            "username": tg_username,
            "positions": positions_list,
            "mmr": mmr,
            "behavior_score": behavior_score,
            "dota_id": dota_id,
            "mic": bool(data.get("mic")),
            "discord_link": discord_link,
            "comment": str(data.get("comment") or "").strip(),
        }

        profile_saved_note = ""
        if data.get("save_to_profile"):
            users_db[user_id]["profile"] = {
                "telegram": {"id": user_id, "username": tg_username},
                "mmr": mmr,
                "behavior_score": behavior_score,
                "dota_id": dota_id,
                "discord_link": discord_link,
            }
            profile_saved_note = "\n\n💾 <i>Данные также сохранены в твой профиль!</i>"

        positions = html.escape(", ".join(str(p) for p in positions_list))
        mic = "✅ Есть" if data.get("mic") else "❌ Нет"
        comment = html.escape(str(data.get("comment") or "").strip() or "Без комментария")

        await message.answer(
            f"<b>✅ Заявка отправлена в общий поиск!</b>\n\n"
            f"✈️ Telegram: {html.escape(tg_username)}\n"
            f"🎯 Позиции: {positions}\n"
            f"🏆 MMR: {html.escape(str(mmr))}\n"
            f"⭐ Порядочность: {html.escape(str(behavior_score))}\n"
            f"🎮 ID Dota 2: {html.escape(dota_id)}\n"
            f"🎤 Микрофон: {mic}\n"
            f"🎧 Discord: {html.escape(discord_link)}\n"
            f"💬 Коммент: {comment}"
            f"{profile_saved_note}",
            parse_mode="HTML"
        )

    elif data.get("type") == "profile":
        mmr = data.get("mmr")
        behavior = data.get("behavior_score")
        dota_id = str(data.get("dota_id") or data.get("friend_id") or "").strip()
        discord_link = _extract_discord_link(data)

        if mmr is None or behavior is None or not dota_id or not discord_link:
            await message.answer(
                "<b>⚠️ Не все обязательные поля заполнены!</b>\n"
                "Укажи MMR, порядочность (0–12000), ID Dota 2 и Discord.",
                parse_mode="HTML"
            )
            return

        users_db[user_id]["profile"] = {
            "telegram": {"id": user_id, "username": tg_username},
            "mmr": mmr,
            "behavior_score": behavior,
            "dota_id": dota_id,
            "discord_link": discord_link,
        }

        await message.answer(
            f"<b>👤 Профиль сохранен!</b>\n\n"
            f"✈️ Telegram: {html.escape(tg_username)}\n"
            f"🏆 MMR: {html.escape(str(mmr))}\n"
            f"⭐ Порядочность: {html.escape(str(behavior))}\n"
            f"🎮 ID Dota 2: {html.escape(dota_id)}\n"
            f"🎧 Discord: {html.escape(discord_link)}",
            parse_mode="HTML"
        )


async def main():
    logging.basicConfig(level=logging.INFO)
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
