(function () {
    const config = window.PARTY_FINDER_CONFIG || {};
    const baseUrl = String(config.SUPABASE_URL || '').replace(/\/$/, '');
    const publishableKey = config.SUPABASE_PUBLISHABLE_KEY || '';
    const functionUrl = baseUrl + '/functions/v1/party-finder-api';

    async function call(action, payload = {}) {
        if (!baseUrl || !publishableKey || publishableKey.includes('ВСТАВЬТЕ_СЮДА')) {
            throw new Error('Не настроен Supabase Publishable Key в frontend/js/config.js.');
        }

        const initData = window.PartyFinderAuth.requireTelegram();
        const response = await fetch(functionUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': publishableKey,
                'Authorization': 'Bearer ' + publishableKey
            },
            body: JSON.stringify({ action, initData, ...payload })
        });

        let result;
        try {
            result = await response.json();
        } catch (_) {
            throw new Error('Supabase вернул некорректный ответ.');
        }
        if (!response.ok || !result.ok) {
            throw new Error(result.error || `Ошибка сервера (${response.status}).`);
        }
        return result.data;
    }

    window.PartyFinderAPI = {
        bootstrap: () => call('bootstrap'),
        saveProfile: (profile) => call('profile_save', { profile }),
        saveIdentity: (displayName) => call('identity_save', { displayName }),
        listRequests: () => call('requests_list'),
        upsertRequest: (request, saveToProfile) => call('request_upsert', { request, saveToProfile: Boolean(saveToProfile) }),
        closeMyRequest: () => call('request_close'),
        inviteToRequest: (requestId) => call('invite_create', { requestId })
    };
})();
