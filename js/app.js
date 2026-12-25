// РћС„Р»Р°Р№РЅ-СЂРµР¶РёРј СЃ С‚РµСЃС‚РѕРІС‹РјРё РёРіСЂРѕРєР°РјРё (Р±РµР· СЃРµСЂРІРµСЂР° Рё С‚СѓРЅРЅРµР»РµР№)
        const STORAGE_REQUESTS_KEY = 'dota_pf_mock_requests_v1';

        const MOCK_PLAYERS = [
            {
                user_id: 'mock_1',
                owner_key: 'mock_1',
                username: 'MiracleFan (@miracle_fan)',
                positions: ['1', '2'],
                mmr: 5400,
                behavior_score: 11500,
                dota_id: '104829104',
                mic: true,
                has_discord: true,
                discord_link: 'miracle_fan#0001',
                comment: 'РС‰Сѓ СЃРёР»СЊРЅРѕРіРѕ СЃР°РїРїРѕСЂС‚Р° РІ СЂРµР№С‚РёРЅРі, Р±РµР· С‚РѕРєСЃРёС‡РЅРѕСЃС‚Рё.',
                created_at: Math.floor(Date.now() / 1000) - 900,
                expires_at: Math.floor(Date.now() / 1000) + 2700
            },
            {
                user_id: 'mock_2',
                owner_key: 'mock_2',
                username: 'KuroSupport (@kuro_pos5)',
                positions: ['4', '5'],
                mmr: 4100,
                behavior_score: 12000,
                dota_id: '88372194',
                mic: true,
                has_discord: false,
                discord_link: '',
                comment: 'Р’Р°СЂРґС‹, СЃС‚Р°РєРё, РєРѕР»Р»С‹. РРіСЂР°СЋ С‚РѕР»СЊРєРѕ РІ РІРѕР№СЃРµ РўР“.',
                created_at: Math.floor(Date.now() / 1000) - 1500,
                expires_at: Math.floor(Date.now() / 1000) + 2100
            },
            {
                user_id: 'mock_3',
                owner_key: 'mock_3',
                username: 'OfflaneEnjoyer (@axe_enjoyer)',
                positions: ['3'],
                mmr: 2850,
                behavior_score: 9600,
                dota_id: '551928374',
                mic: false,
                has_discord: true,
                discord_link: 'https://discord.gg/dota-test',
                comment: 'Р‘РµСЂСѓ РёРЅРёС†РёР°С‚РѕСЂРѕРІ, РјРѕРіСѓ РїРѕР№С‚Рё РІ С‚СѓСЂР±Рѕ РёР»Рё СЂРµР№С‚РёРЅРі.',
                created_at: Math.floor(Date.now() / 1000) - 2400,
                expires_at: Math.floor(Date.now() / 1000) + 1200
            }
        ];

        const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
        if (tg) {
            tg.ready();
            tg.expand();
        }

        const STORAGE_PROFILE_KEY = 'dota_pf_profile_v3';

        function startApp() {
            const welcome = document.getElementById('welcomeScreen');
            const mainApp = document.getElementById('mainApp');
            const bottomNav = document.getElementById('bottomNav');

            mainApp.classList.remove('app-hidden');
            bottomNav.classList.remove('app-hidden');
            welcome.classList.add('hidden');
            loadRequestsFromServer();
        }

        function toggleFilters() {
            const card = document.getElementById('filtersCard');
            const btn = document.getElementById('filtersToggleBtn');
            const isOpen = card.classList.toggle('open');
            btn.setAttribute('aria-expanded', String(isOpen));
        }

        let toastTimer = null;
        function showToast(text = 'Р“РѕС‚РѕРІРѕ') {
            const el = document.getElementById('toastBanner');
            el.textContent = text;
            el.classList.add('show');
            if (toastTimer) clearTimeout(toastTimer);
            toastTimer = setTimeout(() => {
                el.classList.remove('show');
            }, 3000);
        }

        function getTelegramUser() {
            const webApp = window.Telegram && window.Telegram.WebApp
                ? window.Telegram.WebApp
                : null;

            if (webApp && webApp.initDataUnsafe && webApp.initDataUnsafe.user) {
                return webApp.initDataUnsafe.user;
            }

            const rawInitData = webApp && webApp.initData ? webApp.initData : '';
            if (rawInitData) {
                try {
                    const params = new URLSearchParams(rawInitData);
                    const userJson = params.get('user');
                    if (userJson) return JSON.parse(userJson);
                } catch (e) {
                    console.warn('РќРµ СѓРґР°Р»РѕСЃСЊ СЂР°Р·РѕР±СЂР°С‚СЊ Telegram initData:', e);
                }
            }
            return null;
        }

        let autoTgUsername = '';
        let autoTgId = '';
        let autoTgNumericId = null;
        let autoTgDisplayName = '';

        function normalizeUsername(raw) {
            const trimmed = String(raw || '').trim();
            if (!trimmed) return '';
            if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('tg://')) {
                return trimmed;
            }
            return trimmed.startsWith('@') ? trimmed : '@' + trimmed;
        }

        function detectTelegramUser() {
            const user = getTelegramUser();
            if (!user) {
                autoTgId = '';
                autoTgNumericId = null;
                autoTgUsername = '';
                autoTgDisplayName = '';
                console.warn('Telegram WebApp user РЅРµ РїРѕР»СѓС‡РµРЅ. РџСЂРѕРІРµСЂСЊ Р·Р°РїСѓСЃРє Mini App С‡РµСЂРµР· РєРЅРѕРїРєСѓ web_app.');
                return false;
            }

            autoTgId = user.id ? String(user.id) : '';
            autoTgNumericId = user.id ? Number(user.id) : null;
            autoTgUsername = user.username ? '@' + user.username : '';
            const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
            autoTgDisplayName = fullName || autoTgUsername || (autoTgId ? ('ID: ' + autoTgId) : '');

            const avatarEl = document.getElementById('user-avatar');
            if (avatarEl) {
                if (user.photo_url) {
                    const img = document.createElement('img');
                    img.src = user.photo_url;
                    img.alt = 'РђРІР°С‚Р°СЂ Telegram';
                    avatarEl.innerHTML = '';
                    avatarEl.appendChild(img);
                } else {
                    avatarEl.innerText = (user.first_name || user.username || 'T')[0].toUpperCase();
                }
            }
            return true;
        }

        // Telegram РїРµСЂРµРґР°С‘С‚ username С‚РѕР»СЊРєРѕ РµСЃР»Рё РѕРЅ РїСѓР±Р»РёС‡РЅРѕ Р·Р°РґР°РЅ Сѓ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ.
        // РќРµ РїРѕРґСЃС‚Р°РІР»СЏРµРј С„РёРєС‚РёРІРЅС‹Р№ @username Рё РЅРµ СЃРѕС…СЂР°РЅСЏРµРј РІСЂСѓС‡РЅСѓСЋ РІРІРµРґС‘РЅРЅС‹Р№ С‡СѓР¶РѕР№ РЅРёРє.
        function syncTelegramIdentityToProfile() {
            if (typeof savedProfile === 'undefined' || !savedProfile) return;
            savedProfile.tg_username = autoTgUsername || '';
            if (!savedProfile.display_name) {
                savedProfile.display_name = autoTgDisplayName || 'РРіСЂРѕРє';
            }
            saveJson(STORAGE_PROFILE_KEY, savedProfile);
        }

        function syncProfileHeaderIdentity() {
            const nameEl = document.getElementById('user-name');
            const userEl = document.getElementById('user-username');
            const nameVal = savedProfile.display_name || autoTgDisplayName || 'РРіСЂРѕРє';
            const userVal = normalizeUsername(autoTgUsername || savedProfile.tg_username) || 'Telegram username РЅРµ Р·Р°РґР°РЅ';
            if (nameEl) nameEl.innerText = nameVal;
            if (userEl) userEl.innerText = userVal;
        }

        function openEditIdentityModal() {
            const hasTelegramUser = detectTelegramUser();
            if (hasTelegramUser) {
                if (!savedProfile.display_name || savedProfile.display_name === 'РРіСЂРѕРє') {
                    savedProfile.display_name = autoTgDisplayName || 'РРіСЂРѕРє';
                }
                savedProfile.tg_username = autoTgUsername || '';
                saveJson(STORAGE_PROFILE_KEY, savedProfile);
                syncProfileHeaderIdentity();
            }

            document.getElementById('editDisplayNameInput').value =
                savedProfile.display_name || autoTgDisplayName || '';
            document.getElementById('editUsernameInput').value = autoTgUsername || '';

            const status = document.getElementById('telegramIdentityStatus');
            const webApp = window.Telegram && window.Telegram.WebApp
                ? window.Telegram.WebApp
                : null;

            if (!webApp) {
                status.textContent = 'Telegram WebApp API РЅРµ РѕР±РЅР°СЂСѓР¶РµРЅ. РћС‚РєСЂРѕР№ РїСЂРёР»РѕР¶РµРЅРёРµ РєРЅРѕРїРєРѕР№ В«РћС‚РєСЂС‹С‚СЊ РїРѕРёСЃРє РїР°С‚РёВ» РІ Р»РёС‡РЅРѕРј С‡Р°С‚Рµ СЃ Р±РѕС‚РѕРј, Р° РЅРµ РѕР±С‹С‡РЅРѕР№ СЃСЃС‹Р»РєРѕР№.';
            } else if (!webApp.initData) {
                status.textContent = 'Telegram WebApp РѕР±РЅР°СЂСѓР¶РµРЅ, РЅРѕ initData РїСѓСЃС‚РѕР№. РџСЂРѕРІРµСЂСЊ СЃРїРѕСЃРѕР± Р·Р°РїСѓСЃРєР° Mini App Рё РЅР°СЃС‚СЂРѕР№РєРё РєРЅРѕРїРєРё Сѓ Р±РѕС‚Р°.';
            } else if (!hasTelegramUser) {
                status.textContent = 'Telegram РїРµСЂРµРґР°Р» initData, РЅРѕ РІ РЅС‘Рј РЅРµС‚ РґР°РЅРЅС‹С… РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ. РќСѓР¶РЅР° РїСЂРѕРІРµСЂРєР° Р·Р°РїСѓСЃРєР° Рё РєР»РёРµРЅС‚СЃРєРѕР№ РІРµСЂСЃРёРё Telegram.';
            } else if (!autoTgUsername) {
                status.textContent = 'РРјСЏ Рё ID РїРѕР»СѓС‡РµРЅС‹. РЈ Р°РєРєР°СѓРЅС‚Р° РЅРµ Р·Р°РґР°РЅ РїСѓР±Р»РёС‡РЅС‹Р№ Telegram @username, РїРѕСЌС‚РѕРјСѓ Telegram РµРіРѕ РЅРµ РїРµСЂРµРґР°С‘С‚.';
            } else {
                status.textContent = 'Р”Р°РЅРЅС‹Рµ СѓСЃРїРµС€РЅРѕ РїРѕР»СѓС‡РµРЅС‹ РёР· Telegram.';
            }

            document.getElementById('editIdentityModal').classList.add('open');
        }

        function closeEditIdentityModal() {
            document.getElementById('editIdentityModal').classList.remove('open');
        }

        function saveIdentityModal() {
            const displayNameVal = document.getElementById('editDisplayNameInput').value.trim() || autoTgDisplayName || 'РРіСЂРѕРє';
            const tgUsernameVal = autoTgUsername || '';
            savedProfile = {
                ...savedProfile,
                display_name: displayNameVal,
                tg_username: tgUsernameVal
            };
            saveJson(STORAGE_PROFILE_KEY, savedProfile);
            syncProfileHeaderIdentity();
            currentUserLabel = getCurrentUserLabel();
            closeEditIdentityModal();
            showToast('РќРёРє Рё @username РѕР±РЅРѕРІР»РµРЅС‹');
        }

        function syncProfileDiscordUI() {
            const enabled = document.getElementById('profileHasDiscord').checked;
            document.getElementById('profileDiscordWrap').style.display = enabled ? 'block' : 'none';
        }

        function syncReqDiscordUI() {
            const enabled = document.getElementById('reqHasDiscord').checked;
            document.getElementById('reqDiscordWrap').style.display = enabled ? 'block' : 'none';
        }

        function getCurrentUserLabel() {
            const nameVal = (savedProfile.display_name || '').trim();
            const userVal = normalizeUsername(autoTgUsername || savedProfile.tg_username || '');
            if (nameVal && userVal && !nameVal.includes('@')) return `${nameVal} (${userVal})`;
            return userVal || nameVal || autoTgUsername || autoTgDisplayName || 'РРіСЂРѕРє';
        }

        detectTelegramUser();

        const STORAGE_DEVICE_USER_KEY = 'dota_pf_device_user_v1';
        function getOrCreateDeviceKey() {
            try {
                let existing = localStorage.getItem(STORAGE_DEVICE_USER_KEY);
                if (!existing) {
                    const rand = (window.crypto && crypto.randomUUID)
                        ? crypto.randomUUID()
                        : (Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10));
                    existing = 'dev_' + rand;
                    localStorage.setItem(STORAGE_DEVICE_USER_KEY, existing);
                }
                return existing;
            } catch (e) {
                return 'dev_' + Date.now().toString(36);
            }
        }

        // Р’Р°Р¶РЅРѕ: РґР»СЏ РёРґРµРЅС‚РёС„РёРєР°С†РёРё РІР»Р°РґРµР»СЊС†Р° Р·Р°СЏРІРєРё РёСЃРїРѕР»СЊР·СѓРµРј РўРћР›Р¬РљРћ СЂРµР°Р»СЊРЅС‹Р№ Telegram ID (РµСЃР»Рё РµСЃС‚СЊ),
        // РёРЅР°С‡Рµ СѓРЅРёРєР°Р»СЊРЅС‹Р№ РєР»СЋС‡ СѓСЃС‚СЂРѕР№СЃС‚РІР°/СЃРµСЃСЃРёРё (РќР• @username Рё РЅРµ РѕР±С‰РёР№ 'local_me'),
        // С‡С‚РѕР±С‹ Р·Р°СЏРІРєРё РґСЂСѓРіРёС… РїРѕР»СЊР·РѕРІР°С‚РµР»РµР№ РЅРёРєРѕРіРґР° РЅРµ РїРѕРјРµС‡Р°Р»РёСЃСЊ РєР°Рє "РўРІРѕСЏ Р·Р°СЏРІРєР°:".
        const currentUserKey = autoTgId ? `tg:${autoTgId}` : getOrCreateDeviceKey();
        let currentUserLabel = autoTgUsername || autoTgDisplayName || 'Р’С‹';

        function loadJson(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                return raw ? JSON.parse(raw) : fallback;
            } catch (e) {
                return fallback;
            }
        }

        function saveJson(key, value) {
            try {
                localStorage.setItem(key, JSON.stringify(value));
            } catch (e) {}
        }

        let savedProfile = loadJson(STORAGE_PROFILE_KEY, {
            display_name: '',
            tg_username: '',
            mmr: '',
            behavior_score: '',
            dota_id: '',
            has_discord: false,
            discord_link: '',
            role: ''
        });

        // РџРµСЂРµР·Р°РїРёСЃС‹РІР°РµРј СЃРѕС…СЂР°РЅС‘РЅРЅС‹Р№ handle Р°РєС‚СѓР°Р»СЊРЅС‹Рј Р·РЅР°С‡РµРЅРёРµРј Telegram.
        // Р•СЃР»Рё Telegram РЅРµ РїРµСЂРµРґР°Р» username, РѕСЃС‚Р°РІР»СЏРµРј РїРѕР»Рµ РїСѓСЃС‚С‹Рј, Р° РЅРµ РїРѕРєР°Р·С‹РІР°РµРј @username.
        syncTelegramIdentityToProfile();

        let selectedProfileRole = savedProfile.role ? String(savedProfile.role) : '';
        syncProfileHeaderIdentity();

        let serverRequests = [];
        let pendingRequestPayload = null;
        let isServerReachable = true;

        function syncProfileRoleUI() {
            document.querySelectorAll('#profileRoleGrid .role-btn').forEach(btn => {
                const roleVal = btn.getAttribute('data-role');
                btn.classList.toggle('active', roleVal === selectedProfileRole);
            });
            const badgeEl = document.getElementById('user-role-badge');
            if (badgeEl) {
                if (selectedProfileRole && posNames[selectedProfileRole]) {
                    badgeEl.innerHTML = `<span class="badge pos-match">Р РѕР»СЊ: ${escapeHtml(posNames[selectedProfileRole])}</span>`;
                } else {
                    badgeEl.innerHTML = '';
                }
            }
        }

        document.querySelectorAll('#profileRoleGrid .role-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const roleVal = btn.getAttribute('data-role');
                selectedProfileRole = (selectedProfileRole === roleVal) ? '' : roleVal;
                syncProfileRoleUI();
            });
        });

        function applyProfileToUI() {
            document.getElementById('userMmr').value = savedProfile.mmr !== '' && savedProfile.mmr !== null && savedProfile.mmr !== undefined ? savedProfile.mmr : '';
            document.getElementById('behaviorScore').value = savedProfile.behavior_score !== '' && savedProfile.behavior_score !== null && savedProfile.behavior_score !== undefined ? savedProfile.behavior_score : '';
            document.getElementById('dotaId').value = savedProfile.dota_id || '';
            const hasDs = Boolean(savedProfile.has_discord || (savedProfile.discord_link && String(savedProfile.discord_link).trim()));
            document.getElementById('profileHasDiscord').checked = hasDs;
            document.getElementById('dsLink').value = savedProfile.discord_link || '';
            syncProfileDiscordUI();
            selectedProfileRole = savedProfile.role ? String(savedProfile.role) : '';
            syncProfileRoleUI();
            syncProfileHeaderIdentity();
            currentUserLabel = getCurrentUserLabel();
        }
        applyProfileToUI();

        function loadProfileFromServer() {
            applyProfileToUI();
        }

        function loadRequestsFromServer() {
            const nowSec = Math.floor(Date.now() / 1000);
            const localReqs = loadJson(STORAGE_REQUESTS_KEY, []).filter(r => !r.expires_at || r.expires_at > nowSec);
            saveJson(STORAGE_REQUESTS_KEY, localReqs);
            const mockActive = MOCK_PLAYERS.filter(r => !r.expires_at || r.expires_at > nowSec);
            const localIds = new Set(localReqs.map(r => r.user_id));
            serverRequests = [...localReqs, ...mockActive.filter(r => !localIds.has(r.user_id))];
            isServerReachable = true;
            renderPlayers();
        }

        document.querySelectorAll('#modalPositions .pos-btn').forEach(btn => {
            btn.addEventListener('click', () => btn.classList.toggle('active'));
        });

        const posNames = {
            '1': 'Pos 1 (РљРµСЂСЂРё)',
            '2': 'Pos 2 (РњРёРґ)',
            '3': 'Pos 3 (РҐР°СЂРґ)',
            '4': 'Pos 4 (РЎР°Рї)',
            '5': 'Pos 5 (Р¤СѓР»Р»)'
        };

        let selectedPositionsFilter = new Set();
        let micFilter = 'all';
        let dsFilter = 'all';

        const filterMmrMinEl = document.getElementById('filterMmrMin');
        const filterMmrMaxEl = document.getElementById('filterMmrMax');
        const filterBehaviorMinEl = document.getElementById('filterBehaviorMin');

        filterMmrMinEl.addEventListener('input', () => { syncFilterUI(); renderPlayers(); });
        filterMmrMaxEl.addEventListener('input', () => { syncFilterUI(); renderPlayers(); });
        filterBehaviorMinEl.addEventListener('input', () => { syncFilterUI(); renderPlayers(); });

        const posFilterChips = document.querySelectorAll('[data-pos-filter]');
        posFilterChips.forEach(chip => {
            chip.addEventListener('click', () => {
                const value = chip.getAttribute('data-pos-filter');
                if (value === 'all') {
                    selectedPositionsFilter.clear();
                } else {
                    if (selectedPositionsFilter.has(value)) {
                        selectedPositionsFilter.delete(value);
                    } else {
                        selectedPositionsFilter.add(value);
                    }
                }
        syncFilterUI();
                renderPlayers();
            });
        });

        const micFilterChips = document.querySelectorAll('[data-mic-filter]');
        micFilterChips.forEach(chip => {
            chip.addEventListener('click', () => {
                micFilter = chip.getAttribute('data-mic-filter');
                syncFilterUI();
                renderPlayers();
            });
        });

        const dsFilterChips = document.querySelectorAll('[data-ds-filter]');
        dsFilterChips.forEach(chip => {
            chip.addEventListener('click', () => {
                dsFilter = chip.getAttribute('data-ds-filter');
                syncFilterUI();
                renderPlayers();
            });
        });

        function resetFilters() {
            selectedPositionsFilter.clear();
            micFilter = 'all';
            dsFilter = 'all';
            filterMmrMinEl.value = '';
            filterMmrMaxEl.value = '';
            filterBehaviorMinEl.value = '';
            syncFilterUI();
            renderPlayers();
        }

        function parseOptionalNumber(raw) {
            const trimmed = String(raw || '').trim();
            if (trimmed === '') return null;
            const num = Number(trimmed);
            return Number.isFinite(num) ? num : null;
        }

        function syncFilterUI() {
            const isAllPos = selectedPositionsFilter.size === 0;
            posFilterChips.forEach(chip => {
                const value = chip.getAttribute('data-pos-filter');
                chip.classList.toggle('active', value === 'all' ? isAllPos : selectedPositionsFilter.has(value));
            });

            micFilterChips.forEach(chip => {
                chip.classList.toggle('active', chip.getAttribute('data-mic-filter') === micFilter);
            });
            dsFilterChips.forEach(chip => {
                chip.classList.toggle('active', chip.getAttribute('data-ds-filter') === dsFilter);
            });

            const mmrMin = parseOptionalNumber(filterMmrMinEl.value);
            const mmrMax = parseOptionalNumber(filterMmrMaxEl.value);
            const behaviorMin = parseOptionalNumber(filterBehaviorMinEl.value);

            let activeCount = 0;
            const parts = [];

            if (!isAllPos) {
                activeCount += 1;
                parts.push('Pos ' + Array.from(selectedPositionsFilter).sort().join(', '));
            }
            if (mmrMin !== null || mmrMax !== null) {
                activeCount += 1;
                const from = mmrMin !== null ? mmrMin : '0';
                const to = mmrMax !== null ? mmrMax : 'в€ћ';
                parts.push(`MMR: ${from}вЂ“${to}`);
            }
            if (behaviorMin !== null) {
                activeCount += 1;
                parts.push(`РџРѕСЂСЏРґР° РѕС‚ ${behaviorMin}`);
            }
            if (micFilter !== 'all') {
                activeCount += 1;
                parts.push('РњРёРєСЂРѕ: ' + (micFilter === 'yes' ? 'РµСЃС‚СЊ' : 'РЅРµС‚'));
            }
            if (dsFilter !== 'all') {
                activeCount += 1;
                parts.push('Discord: ' + (dsFilter === 'yes' ? 'РµСЃС‚СЊ' : 'РЅРµС‚'));
            }

            const countEl = document.getElementById('filtersCount');
            countEl.textContent = String(activeCount);
            countEl.classList.toggle('visible', activeCount > 0);

            document.getElementById('filterHint').textContent = parts.length === 0
                ? 'РџРѕРєР°Р·Р°РЅС‹ Р·Р°СЏРІРєРё РїРѕ РІСЃРµРј С„РёР»СЊС‚СЂР°Рј'
                : 'Р¤РёР»СЊС‚СЂС‹: ' + parts.join(' вЂў ');
        }

        function escapeHtml(str) {
            return String(str ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        function formatRemaining(expiresAt) {
            if (!expiresAt) return '';
            const diffSec = Math.max(0, Math.floor(expiresAt - Date.now() / 1000));
            const mins = Math.ceil(diffSec / 60);
            if (mins <= 0) return 'РСЃС‚РµРєР°РµС‚...';
            return `РћСЃС‚Р°Р»РѕСЃСЊ ~${mins} РјРёРЅ`;
        }

        function isMyRequest(p) {
            if (!p) return false;
            const owner = String(p.owner_key ?? p.user_id ?? '').trim();
            if (!owner || !currentUserKey) return false;
            if (owner === currentUserKey) return true;
            // РЎРѕРІРјРµСЃС‚РёРјРѕСЃС‚СЊ СЃРѕ СЃС‚Р°СЂС‹Рј С„РѕСЂРјР°С‚РѕРј 'id:<tg_id>', РµСЃР»Рё Сѓ С‚РµРєСѓС‰РµРіРѕ РїРѕР»СЊР·РѕРІР°С‚РµР»СЏ РµСЃС‚СЊ autoTgId
            if (autoTgId && owner === `id:${autoTgId}`) return true;
            return false;
        }

        function getMyRequest() {
            return serverRequests.find(r => isMyRequest(r)) || null;
        }

        function deleteMyRequest() {
            const localReqs = loadJson(STORAGE_REQUESTS_KEY, []).filter(r => !isMyRequest(r));
            saveJson(STORAGE_REQUESTS_KEY, localReqs);
            serverRequests = serverRequests.filter(r => !isMyRequest(r));
            renderPlayers();
            showToast('Р—Р°СЏРІРєР° СѓРґР°Р»РµРЅР°');
        }

        function renderPlayers() {
            const list = document.getElementById('playersList');
            const nowSec = Math.floor(Date.now() / 1000);
            const mmrMin = parseOptionalNumber(filterMmrMinEl.value);
            const mmrMax = parseOptionalNumber(filterMmrMaxEl.value);
            const behaviorMin = parseOptionalNumber(filterBehaviorMinEl.value);

            const activeRequests = serverRequests.filter(p => !p.expires_at || p.expires_at > nowSec);

            const filtered = activeRequests.filter(p => {
                const positions = Array.isArray(p.positions) ? p.positions : [];
                const mmr = Number(p.mmr);
                const behavior = Number(p.behavior_score);

                const matchPos = selectedPositionsFilter.size === 0
                    || positions.some(pos => selectedPositionsFilter.has(pos));
                const matchMmrMin = mmrMin === null || (Number.isFinite(mmr) && mmr >= mmrMin);
                const matchMmrMax = mmrMax === null || (Number.isFinite(mmr) && mmr <= mmrMax);
                const matchBehavior = behaviorMin === null
                    || (Number.isFinite(behavior) && behavior >= behaviorMin);
                const hasDs = Boolean(p.has_discord || (p.discord_link && String(p.discord_link).trim()));
                const matchMic = micFilter === 'all'
                    || (micFilter === 'yes' && Boolean(p.mic))
                    || (micFilter === 'no' && !p.mic);
                const matchDs = dsFilter === 'all'
                    || (dsFilter === 'yes' && hasDs)
                    || (dsFilter === 'no' && !hasDs);

                return matchPos && matchMmrMin && matchMmrMax && matchBehavior && matchMic && matchDs;
            });

            filtered.sort((a, b) => {
                const aMine = isMyRequest(a) ? 1 : 0;
                const bMine = isMyRequest(b) ? 1 : 0;
                if (aMine !== bMine) return bMine - aMine;
                return (b.created_at || 0) - (a.created_at || 0);
            });

            if (filtered.length === 0) {
                const emptyText = isServerReachable
                    ? (activeRequests.length === 0
                        ? 'РџРѕРєР° РЅРµС‚ Р°РєС‚РёРІРЅС‹С… Р·Р°СЏРІРѕРє. РќР°Р¶РјРё В«+ РЎРѕР·РґР°С‚СЊВ», С‡С‚РѕР±С‹ Р±С‹С‚СЊ РїРµСЂРІС‹Рј!'
                        : 'РџРѕРґ РІС‹Р±СЂР°РЅРЅС‹Рµ С„РёР»СЊС‚СЂС‹ РїРѕРєР° РЅРёРєРѕРіРѕ РЅРµС‚')
                    : 'РќРµ СѓРґР°Р»РѕСЃСЊ РїРѕРґРєР»СЋС‡РёС‚СЊСЃСЏ Рє СЃРµСЂРІРµСЂСѓ. РџСЂРѕРІРµСЂСЊ API_BASE_URL РІ index.html.';
                list.innerHTML = `<div class="card empty-state">${emptyText}</div>`;
                return;
            }

            list.innerHTML = filtered.map(p => {
                const isMine = isMyRequest(p);
                const positions = Array.isArray(p.positions) ? p.positions : [];

                const badges = [
                    ...positions.map(pos => {
                        const isMatch = selectedPositionsFilter.has(pos);
                        return `<span class="badge ${isMatch ? 'pos-match' : ''}">${escapeHtml(posNames[pos] || 'Pos ' + pos)}</span>`;
                    }),
                    `<span class="badge">в­ђ РџРѕСЂСЏРґР°: ${escapeHtml(p.behavior_score)}</span>`,
                    `<span class="badge">${p.mic ? 'рџЋ¤ Р•СЃС‚СЊ РјРёРєСЂРѕ' : 'рџ”‡ Р‘РµР· РјРёРєСЂРѕ'}</span>`,
                    `<span class="badge">${(p.has_discord || p.discord_link) ? 'рџЋ§ DS: ' + escapeHtml(p.discord_link || 'РµСЃС‚СЊ') : 'рџљ« Р‘РµР· DS'}</span>`
                ];

                const dotaIdHtml = p.dota_id
                    ? `<div style="font-size: 12px; color: var(--text-muted); margin-top: 6px;">рџЋ® Dota 2 ID: ${escapeHtml(p.dota_id)}</div>`
                    : '';

                const ttlHtml = p.expires_at
                    ? `<div class="ttl-text">вЏ± ${escapeHtml(formatRemaining(p.expires_at))}</div>`
                    : '';

                const actionHtml = isMine
                    ? `<div class="my-card-actions">
                           <button class="btn-secondary" style="padding: 10px; font-size: 14px;" onclick="openCreateModal()">РР·РјРµРЅРёС‚СЊ</button>
                           <button class="btn-danger" onclick="deleteMyRequest()">РЈРґР°Р»РёС‚СЊ</button>
                       </div>`
                    : `<button class="btn-primary" style="padding: 10px; font-size: 14px; margin-top: 10px;" onclick="inviteToParty('${escapeHtml(p.owner_key || p.user_id || '')}')">РџРѕР·РІР°С‚СЊ РІ РїР°С‚Рё</button>`;

                return `
                    <div class="card ${isMine ? 'my-request-card' : ''}">
                        ${isMine ? '<div class="my-request-label">РўРІРѕСЏ Р·Р°СЏРІРєР°:</div>' : ''}
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <strong>${escapeHtml(p.username)}</strong>
                            <span style="color: var(--accent); font-weight: bold;">${escapeHtml(p.mmr)} MMR</span>
                        </div>
                        <div style="margin: 8px 0;">${badges.join('')}</div>
                        ${dotaIdHtml}
                        <p style="font-size: 13px; color: var(--text-muted); margin-top: 8px;">${escapeHtml(p.comment || 'Р‘РµР· РєРѕРјРјРµРЅС‚Р°СЂРёСЏ')}</p>
                        ${ttlHtml}
                        ${actionHtml}
                    </div>
                `;
            }).join('');
        }

        function switchTab(tabId, navEl) {
            document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
            document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
            document.getElementById('tab-' + tabId).classList.add('active');
            navEl.classList.add('active');
        }

        function openCreateModal() {
            const myReq = getMyRequest();
            document.getElementById('reqMmr').value = myReq ? myReq.mmr : (savedProfile.mmr !== '' && savedProfile.mmr !== null && savedProfile.mmr !== undefined ? savedProfile.mmr : '');
            document.getElementById('reqBehavior').value = myReq ? myReq.behavior_score : (savedProfile.behavior_score !== '' && savedProfile.behavior_score !== null && savedProfile.behavior_score !== undefined ? savedProfile.behavior_score : '');
            document.getElementById('reqDotaId').value = myReq ? myReq.dota_id : (savedProfile.dota_id || '');
            const reqHasDs = myReq
                ? Boolean(myReq.has_discord || (myReq.discord_link && String(myReq.discord_link).trim()))
                : Boolean(savedProfile.has_discord || (savedProfile.discord_link && String(savedProfile.discord_link).trim()));
            document.getElementById('reqHasDiscord').checked = reqHasDs;
            document.getElementById('reqDsLink').value = myReq ? (myReq.discord_link || '') : (savedProfile.discord_link || '');
            syncReqDiscordUI();

            const fallbackPositions = savedProfile.role ? [String(savedProfile.role)] : [];
            const activePositions = new Set(
                myReq && Array.isArray(myReq.positions) && myReq.positions.length > 0
                    ? myReq.positions
                    : fallbackPositions
            );
            document.querySelectorAll('#modalPositions .pos-btn').forEach(btn => {
                btn.classList.toggle('active', activePositions.has(btn.getAttribute('data-pos')));
            });
            document.getElementById('reqHasMic').checked = myReq ? Boolean(myReq.mic) : true;
            document.getElementById('reqComment').value = myReq ? (myReq.comment || '') : '';

            document.getElementById('createRequestModal').classList.add('open');
        }

        function closeCreateModal() {
            document.getElementById('createRequestModal').classList.remove('open');
        }

        function isProfileMissingData() {
            const missingMmr = savedProfile.mmr === '' || savedProfile.mmr === null || savedProfile.mmr === undefined;
            const missingBehavior = savedProfile.behavior_score === '' || savedProfile.behavior_score === null || savedProfile.behavior_score === undefined;
            const missingDotaId = !savedProfile.dota_id || String(savedProfile.dota_id).trim() === '';
            const missingDiscord = !savedProfile.discord_link || String(savedProfile.discord_link).trim() === '';

            return missingMmr || missingBehavior || missingDotaId || missingDiscord;
        }

        function notifyAlert(msg) {
            if (tg && typeof tg.showAlert === 'function') {
                tg.showAlert(msg);
            } else {
                alert(msg);
            }
        }

        function submitCreateRequest() {
            const selectedPositions = Array.from(document.querySelectorAll('#modalPositions .pos-btn.active'))
                .map(btn => btn.getAttribute('data-pos'));

            if (selectedPositions.length === 0) {
                notifyAlert('Р’С‹Р±РµСЂРё С…РѕС‚СЏ Р±С‹ РѕРґРЅСѓ РїРѕР·РёС†РёСЋ!');
                return;
            }

            const mmrRaw = document.getElementById('reqMmr').value.trim();
            const behaviorRaw = document.getElementById('reqBehavior').value.trim();
            const dotaIdRaw = document.getElementById('reqDotaId').value.trim();
            const dsLinkRaw = document.getElementById('reqDsLink').value.trim();

            if (mmrRaw === '' || !Number.isFinite(Number(mmrRaw)) || Number(mmrRaw) < 0) {
                notifyAlert('РЈРєР°Р¶Рё РєРѕСЂСЂРµРєС‚РЅС‹Р№ MMR!');
                return;
            }
            if (behaviorRaw === '' || !Number.isFinite(Number(behaviorRaw)) || Number(behaviorRaw) < 0 || Number(behaviorRaw) > 12000) {
                notifyAlert('РЈРєР°Р¶Рё РїРѕСЂСЏРґРѕС‡РЅРѕСЃС‚СЊ РѕС‚ 0 РґРѕ 12000!');
                return;
            }
            if (dotaIdRaw === '') {
                notifyAlert('РЈРєР°Р¶Рё ID Dota 2!');
                return;
            }
            const hasDiscordReq = document.getElementById('reqHasDiscord').checked;
            if (hasDiscordReq && dsLinkRaw === '') {
                notifyAlert('РЈРєР°Р¶Рё Discord (РѕР±СЏР·Р°С‚РµР»СЊРЅРѕ, СЂР°Р· РІРєР»СЋС‡С‘РЅ С‚СѓРјР±Р»РµСЂ)!');
                return;
            }

            currentUserLabel = getCurrentUserLabel();
            pendingRequestPayload = {
                user_id: currentUserKey,
                tg_chat_id: autoTgNumericId,
                username: currentUserLabel,
                positions: selectedPositions,
                mmr: Number(mmrRaw),
                behavior_score: Number(behaviorRaw),
                dota_id: dotaIdRaw,
                mic: document.getElementById('reqHasMic').checked,
                has_discord: hasDiscordReq,
                discord_link: hasDiscordReq ? dsLinkRaw : '',
                comment: document.getElementById('reqComment').value.trim(),
                save_to_profile: false
            };

            closeCreateModal();

            if (isProfileMissingData()) {
                document.getElementById('saveProfilePromptModal').classList.add('open');
            } else {
                finishRequest(false);
            }
        }

        function finishRequest(saveToProfile) {
            document.getElementById('saveProfilePromptModal').classList.remove('open');
            if (!pendingRequestPayload) return;

            const nowSec = Math.floor(Date.now() / 1000);
            const newReq = {
                ...pendingRequestPayload,
                owner_key: pendingRequestPayload.user_id,
                created_at: nowSec,
                expires_at: nowSec + 3600
            };

            const localReqs = loadJson(STORAGE_REQUESTS_KEY, []).filter(r => !isMyRequest(r));
            localReqs.unshift(newReq);
            saveJson(STORAGE_REQUESTS_KEY, localReqs);

            if (saveToProfile) {
                savedProfile = {
                    ...savedProfile,
                    mmr: pendingRequestPayload.mmr,
                    behavior_score: pendingRequestPayload.behavior_score,
                    dota_id: pendingRequestPayload.dota_id,
                    has_discord: pendingRequestPayload.has_discord,
                    discord_link: pendingRequestPayload.discord_link
                };
                saveJson(STORAGE_PROFILE_KEY, savedProfile);
                applyProfileToUI();
            }

            serverRequests = serverRequests.filter(r => !isMyRequest(r));
            serverRequests.unshift(newReq);
            isServerReachable = true;
            renderPlayers();
            showToast('Р—Р°СЏРІРєР° РѕРїСѓР±Р»РёРєРѕРІР°РЅР° (РѕС„Р»Р°Р№РЅ)');
            pendingRequestPayload = null;
        }

        async function saveProfile() {
            const mmrRaw = document.getElementById('userMmr').value.trim();
            const behaviorRaw = document.getElementById('behaviorScore').value.trim();
            const dotaIdRaw = document.getElementById('dotaId').value.trim();
            const dsLinkRaw = document.getElementById('dsLink').value.trim();

            if (mmrRaw === '' || !Number.isFinite(Number(mmrRaw)) || Number(mmrRaw) < 0) {
                notifyAlert('РЈРєР°Р¶Рё РєРѕСЂСЂРµРєС‚РЅС‹Р№ MMR (РѕР±СЏР·Р°С‚РµР»СЊРЅРѕРµ РїРѕР»Рµ)!');
                return;
            }
            if (behaviorRaw === '' || !Number.isFinite(Number(behaviorRaw)) || Number(behaviorRaw) < 0 || Number(behaviorRaw) > 12000) {
                notifyAlert('РЈРєР°Р¶Рё РїРѕСЂСЏРґРѕС‡РЅРѕСЃС‚СЊ РѕС‚ 0 РґРѕ 12000 (РѕР±СЏР·Р°С‚РµР»СЊРЅРѕРµ РїРѕР»Рµ)!');
                return;
            }
            if (dotaIdRaw === '') {
                notifyAlert('РЈРєР°Р¶Рё ID Dota 2 (РѕР±СЏР·Р°С‚РµР»СЊРЅРѕРµ РїРѕР»Рµ)!');
                return;
            }
            const hasDiscordProf = document.getElementById('profileHasDiscord').checked;
            if (hasDiscordProf && dsLinkRaw === '') {
                notifyAlert('РЈРєР°Р¶Рё Discord (РѕР±СЏР·Р°С‚РµР»СЊРЅРѕ, СЂР°Р· РІРєР»СЋС‡С‘РЅ С‚СѓРјР±Р»РµСЂ)!');
                return;
            }

            const displayNameVal = (savedProfile.display_name || autoTgDisplayName || 'РРіСЂРѕРє').trim();
            const tgUsernameVal = autoTgUsername || '';
            currentUserLabel = getCurrentUserLabel();

            const payload = {
                user_id: currentUserKey,
                username: currentUserLabel,
                display_name: displayNameVal,
                tg_username: tgUsernameVal || null,
                mmr: Number(mmrRaw),
                behavior_score: Number(behaviorRaw),
                dota_id: dotaIdRaw,
                has_discord: hasDiscordProf,
                discord_link: hasDiscordProf ? dsLinkRaw : '',
                role: selectedProfileRole || null
            };

            savedProfile = {
                display_name: displayNameVal,
                tg_username: tgUsernameVal,
                mmr: payload.mmr,
                behavior_score: payload.behavior_score,
                dota_id: payload.dota_id,
                has_discord: hasDiscordProf,
                discord_link: payload.discord_link,
                role: selectedProfileRole
            };
            syncProfileHeaderIdentity();
            saveJson(STORAGE_PROFILE_KEY, savedProfile);

            showToast('РџСЂРѕС„РёР»СЊ СЃРѕС…СЂР°РЅС‘РЅ (РѕС„Р»Р°Р№РЅ)');
        }

        syncFilterUI();
        loadProfileFromServer();
        loadRequestsFromServer();

        // Р•СЃР»Рё РїСЂРёР»РѕР¶РµРЅРёРµ РѕС‚РєСЂС‹С‚Рѕ РїРѕ РєРЅРѕРїРєРµ "РР·РјРµРЅРёС‚СЊ" РёР· СѓРІРµРґРѕРјР»РµРЅРёСЏ Р±РѕС‚Р°
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('action') === 'edit') {
            startApp();
            setTimeout(openCreateModal, 200);
        }

        function inviteToParty(targetOwnerKey) {
            const target = serverRequests.find(r => (r.owner_key || r.user_id) === targetOwnerKey);
            const name = target ? target.username : 'РёРіСЂРѕРєСѓ';
            showToast(`РџСЂРёРіР»Р°С€РµРЅРёРµ РѕС‚РїСЂР°РІР»РµРЅРѕ ${name} (РѕС„Р»Р°Р№РЅ)`);
        }

        // РћР±РЅРѕРІР»СЏРµРј РѕСЃС‚Р°РІС€РµРµСЃСЏ РІСЂРµРјСЏ Рё СЃРїРёСЃРѕРє СЂР°Р· РІ 30 СЃРµРє
        setInterval(loadRequestsFromServer, 30000);
