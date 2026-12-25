(function () {
    function webApp() {
        return window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
    }

    function getInitData() {
        const tg = webApp();
        return tg && typeof tg.initData === 'string' ? tg.initData : '';
    }

    function getTelegramUser() {
        const tg = webApp();
        return tg && tg.initDataUnsafe && tg.initDataUnsafe.user
            ? tg.initDataUnsafe.user
            : null;
    }

    function requireTelegram() {
        if (!getInitData()) {
            throw new Error('Открой Mini App через кнопку в Telegram. Не удалось получить данные авторизации Telegram.');
        }
        return getInitData();
    }

    window.PartyFinderAuth = { getInitData, getTelegramUser, requireTelegram };
})();
