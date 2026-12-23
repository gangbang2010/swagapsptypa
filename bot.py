import asyncio
import json
import logging
from aiogram import Bot, Dispatcher, types, F
from aiogram.filters import CommandStart
from aiogram.types import WebAppInfo, ReplyKeyboardMarkup, KeyboardButton

TOKEN = "8470095947:AAESj_p0MFtn0_UmJ0yzIUlh1fnf0XeCL6s"
# Сюда вставляешь ссылку, где хостится твой index.html (обязательно HTTPS!)
WEB_APP_URL = "https://gangbang2010.github.io/swagapsptypa/"

bot = Bot(token=TOKEN)
dp = Dispatcher()

# Простая "база данных" в памяти (для продакшена лучше заменить на SQLite)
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

# Ловим данные, которые присылает Mini App через tg.sendData()
@dp.message(F.web_app_data)
async def handle_web_app_data(message: types.Message):
    data = json.loads(message.web_app_data.data)
    user_id = message.from_user.id

    if user_id not in users_db:
        users_db[user_id] = {}

    if data.get("type") == "request":
        users_db[user_id]["request"] = data
        positions = ", ".join(data["positions"])
        mic = "✅ Есть" if data["mic"] else "❌ Нет"
        ds = "✅ Есть" if data["discord"] else "❌ Нет"
        comment = data["comment"] or "Без комментария"

        await message.answer(
            f"<b>✅ Твоя заявка обновлена!</b>\n\n"
            f"🎯 Позиции: {positions}\n"
            f"🎤 Микрофон: {mic}\n"
            f"🎧 Discord: {ds}\n"
            f"💬 Коммент: {comment}",
            parse_mode="HTML"
        )

    elif data.get("type") == "profile":
        users_db[user_id]["profile"] = data
        await message.answer(
            f"<b>👤 Профиль сохранен!</b>\n\n"
            f"🏆 MMR: {data.get('mmr')}\n"
            f"🆔 Friend ID: {data.get('friend_id')}",
            parse_mode="HTML"
        )

async def main():
    logging.basicConfig(level=logging.INFO)
    await dp.start_polling(bot)

if __name__ == "__main__":
    asyncio.run(main())