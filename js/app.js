        const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
        if (tg) {
            tg.ready();
            tg.expand();
        }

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
        function showToast(text = 'Готово') {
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
                    console.warn('Не удалось разобрать Telegram initData:', e);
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
                console.warn('Telegram WebApp user не получен. Проверь запуск Mini App через кнопку web_app.');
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
                    img.alt = 'Аватар Telegram';
                    avatarEl.innerHTML = '';
                    avatarEl.appendChild(img);
                } else {
                    avatarEl.innerText = (user.first_name || user.username || 'T')[0].toUpperCase();
                }
            }
            return true;
        }

        function syncProfileHeaderIdentity() {
            const nameEl = document.getElementById('user-name');
            const userEl = document.getElementById('user-username');
            const nameVal = savedProfile.display_name || autoTgDisplayName || 'Игрок';
            const userVal = normalizeUsername(autoTgUsername || savedProfile.tg_username) || 'Telegram username не задан';
            if (nameEl) nameEl.innerText = nameVal;
            if (userEl) userEl.innerText = userVal;
        }

        function openEditIdentityModal() {
            const hasTelegramUser = detectTelegramUser();
            if (hasTelegramUser) {
                if (!savedProfile.display_name || savedProfile.display_name === 'Игрок') {
                    savedProfile.display_name = autoTgDisplayName || 'Игрок';
                }
                savedProfile.tg_username = autoTgUsername || '';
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
                status.textContent = 'Telegram WebApp API не обнаружен. Открой приложение кнопкой «Открыть поиск пати» в личном чате с ботом, а не обычной ссылкой.';
            } else if (!webApp.initData) {
                status.textContent = 'Telegram WebApp обнаружен, но initData пустой. Проверь способ запуска Mini App и настройки кнопки у бота.';
            } else if (!hasTelegramUser) {
                status.textContent = 'Telegram передал initData, но в нём нет данных пользователя. Нужна проверка запуска и клиентской версии Telegram.';
            } else if (!autoTgUsername) {
                status.textContent = 'Имя и ID получены. У аккаунта не задан публичный Telegram @username, поэтому Telegram его не передаёт.';
            } else {
                status.textContent = 'Данные успешно получены из Telegram.';
            }

            document.getElementById('editIdentityModal').classList.add('open');
        }

        function closeEditIdentityModal() {
            document.getElementById('editIdentityModal').classList.remove('open');
        }

        async function saveIdentityModal() {
            const displayNameVal = document.getElementById('editDisplayNameInput').value.trim() || autoTgDisplayName || 'Игрок';
            try {
                const row = await window.PartyFinderAPI.saveIdentity(displayNameVal);
                savedProfile.display_name = row.display_name || displayNameVal;
                savedProfile.tg_username = row.tg_username || autoTgUsername || '';
                syncProfileHeaderIdentity();
                currentUserLabel = getCurrentUserLabel();
                closeEditIdentityModal();
                showToast('Ник обновлён');
            } catch (error) {
                notifyAlert(error.message || 'Не удалось сохранить имя.');
            }
        }

        function syncProfileDiscordUI() {
            const enabled = document.getElementById('profileHasDiscord').checked;
            document.getElementById('profileDiscordWrap').hidden = !enabled;
        }

        function syncReqDiscordUI() {
            const enabled = document.getElementById('reqHasDiscord').checked;
            document.getElementById('reqDiscordWrap').style.display = enabled ? 'block' : 'none';
        }

        function getCurrentUserLabel() {
            const nameVal = (savedProfile.display_name || '').trim();
            const userVal = normalizeUsername(autoTgUsername || savedProfile.tg_username || '');
            if (nameVal && userVal && !nameVal.includes('@')) return `${nameVal} (${userVal})`;
            return userVal || nameVal || autoTgUsername || autoTgDisplayName || 'Игрок';
        }

        detectTelegramUser();

        // Владелец заявки определяется Telegram ID, подтверждённым сервером.
        const currentUserKey = autoTgId ? `tg:${autoTgId}` : 'guest';
        let currentUserLabel = autoTgUsername || autoTgDisplayName || 'Вы';

        let savedProfile = {
            display_name: autoTgDisplayName || '',
            tg_username: autoTgUsername || '',
            mmr: '',
            behavior_score: '',
            dota_id: '',
            has_discord: false,
            discord_link: '',
            role: ''
        };

        let selectedProfileRole = savedProfile.role ? String(savedProfile.role) : '';
        let serverRequests = [];
        let pendingRequestPayload = null;
        let isServerReachable = true;
        let requestLoadError = '';
        const profileRoleDetails = {
            1: { title: 'Керри', detail: 'Первая позиция · основной урон в поздней игре' },
            2: { title: 'Мид', detail: 'Вторая позиция · центральная линия' },
            3: { title: 'Оффлейн', detail: 'Третья позиция · сложная линия' },
            4: { title: 'Саппорт', detail: 'Четвёртая позиция · активная поддержка' },
            5: { title: 'Хард-саппорт', detail: 'Пятая позиция · помощь команде и вижен' }
        };

        function syncProfileRoleUI() {
            const role = profileRoleDetails[selectedProfileRole];
            const rolePickerButton = document.getElementById('role-picker-button');
            document.getElementById('selected-role-number').textContent = role ? selectedProfileRole : '–';
            document.getElementById('selected-role-kicker').textContent = role
                ? 'ОСНОВНАЯ РОЛЬ'
                : 'ОСНОВНАЯ РОЛЬ НЕ ВЫБРАНА';
            document.getElementById('selected-role-title').textContent = role
                ? role.title
                : 'Выбери свою позицию на карте';
            document.getElementById('selected-role-description').textContent = role
                ? role.detail
                : 'Основная роль пока не выбрана';
            rolePickerButton.classList.toggle('is-empty', !role);

            document.querySelectorAll('#role-map-panel .map-marker').forEach(marker => {
                const active = marker.getAttribute('data-position') === selectedProfileRole;
                marker.classList.toggle('selected', active);
                marker.setAttribute('aria-pressed', String(active));
            });
        }

        function setProfileRoleMapOpen(isOpen) {
            const mapPanel = document.getElementById('role-map-panel');
            const pickerButton = document.getElementById('role-picker-button');
            mapPanel.hidden = !isOpen;
            pickerButton.setAttribute('aria-expanded', String(isOpen));
            if (isOpen) mapPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }

        document.getElementById('role-picker-button').addEventListener('click', () => {
            const mapPanel = document.getElementById('role-map-panel');
            setProfileRoleMapOpen(mapPanel.hidden);
        });

        document.getElementById('close-role-map').addEventListener('click', () => {
            setProfileRoleMapOpen(false);
            document.getElementById('role-picker-button').focus();
        });

        document.querySelectorAll('#role-map-panel .map-marker').forEach(marker => {
            marker.addEventListener('click', () => {
                const roleVal = marker.getAttribute('data-position');
                selectedProfileRole = selectedProfileRole === roleVal ? '' : roleVal;
                syncProfileRoleUI();
                setProfileRoleMapOpen(false);
                document.getElementById('role-picker-button').focus();
                showToast(selectedProfileRole
                    ? 'Основная роль выбрана — сохрани профиль'
                    : 'Выбор основной роли снят');
            });
        });

        document.querySelectorAll('#role-map-panel .side-option').forEach(button => {
            button.addEventListener('click', () => {
                document.documentElement.dataset.faction = button.getAttribute('data-side');
                document.querySelectorAll('#role-map-panel .side-option').forEach(option => {
                    const active = option === button;
                    option.classList.toggle('active', active);
                    option.setAttribute('aria-pressed', String(active));
                });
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

        function applyServerProfile(row) {
            savedProfile = {
                display_name: row.display_name || autoTgDisplayName || 'Игрок',
                tg_username: row.tg_username || autoTgUsername || '',
                mmr: row.mmr ?? '',
                behavior_score: row.behavior_score ?? '',
                dota_id: row.dota_id || '',
                has_discord: Boolean(row.discord_enabled),
                discord_link: row.discord_contact || '',
                role: row.main_role ? String(row.main_role) : ''
            };
            applyProfileToUI();
        }

        async function loadProfileFromServer() {
            try {
                const row = await window.PartyFinderAPI.bootstrap();
                applyServerProfile(row);
            } catch (error) {
                console.error('Не удалось загрузить профиль из Supabase:', error);
                isServerReachable = false;
                showToast(error.message || 'Не удалось подключиться к базе');
            }
        }

        async function loadRequestsFromServer() {
            try {
                serverRequests = await window.PartyFinderAPI.listRequests();
                isServerReachable = true;
                requestLoadError = '';
            } catch (error) {
                console.error('Не удалось загрузить заявки из Supabase:', error);
                isServerReachable = false;
                requestLoadError = error instanceof Error ? error.message : '';
            }
            renderPlayers();
        }

        document.querySelectorAll('#modalPositions .pos-btn').forEach(btn => {
            btn.addEventListener('click', () => btn.classList.toggle('active'));
        });

        const posNames = {
            '1': 'Pos 1 (Керри)',
            '2': 'Pos 2 (Мид)',
            '3': 'Pos 3 (Хард)',
            '4': 'Pos 4 (Сап)',
            '5': 'Pos 5 (Фулл)'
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
                const to = mmrMax !== null ? mmrMax : '∞';
                parts.push(`MMR: ${from}–${to}`);
            }
            if (behaviorMin !== null) {
                activeCount += 1;
                parts.push(`Поряда от ${behaviorMin}`);
            }
            if (micFilter !== 'all') {
                activeCount += 1;
                parts.push('Микро: ' + (micFilter === 'yes' ? 'есть' : 'нет'));
            }
            if (dsFilter !== 'all') {
                activeCount += 1;
                parts.push('Discord: ' + (dsFilter === 'yes' ? 'есть' : 'нет'));
            }

            const countEl = document.getElementById('filtersCount');
            countEl.textContent = String(activeCount);
            countEl.classList.toggle('visible', activeCount > 0);

            document.getElementById('filterHint').textContent = parts.length === 0
                ? 'Показаны заявки по всем фильтрам'
                : 'Фильтры: ' + parts.join(' • ');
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
            if (mins <= 0) return 'Истекает...';
            return `Осталось ~${mins} мин`;
        }

        function isMyRequest(p) {
            if (!p) return false;
            const owner = String(p.owner_key ?? p.user_id ?? '').trim();
            if (!owner || !currentUserKey) return false;
            if (owner === currentUserKey) return true;
            // Совместимость со старым форматом 'id:<tg_id>', если у текущего пользователя есть autoTgId
            if (autoTgId && owner === `id:${autoTgId}`) return true;
            return false;
        }

        function getMyRequest() {
            return serverRequests.find(r => isMyRequest(r)) || null;
        }

        async function deleteMyRequest() {
            try {
                await window.PartyFinderAPI.closeMyRequest();
                serverRequests = serverRequests.filter(r => !isMyRequest(r));
                renderPlayers();
                showToast('Заявка удалена');
            } catch (error) {
                notifyAlert(error.message || 'Не удалось удалить заявку.');
            }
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
                        ? 'Пока нет активных заявок. Нажми «+ Создать», чтобы быть первым!'
                        : 'Под выбранные фильтры пока никого нет')
                    : `Ошибка загрузки заявок: ${requestLoadError || 'Проверь настройки Supabase и открой приложение через Telegram.'}`;
                list.innerHTML = `<div class="card empty-state">${escapeHtml(emptyText)}</div>`;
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
                    `<span class="badge">⭐ Поряда: ${escapeHtml(p.behavior_score)}</span>`,
                    `<span class="badge">${p.mic ? '🎤 Есть микро' : '🔇 Без микро'}</span>`,
                    `<span class="badge">${(p.has_discord || p.discord_link) ? '🎧 DS: ' + escapeHtml(p.discord_link || 'есть') : '🚫 Без DS'}</span>`
                ];

                const dotaIdHtml = p.dota_id
                    ? `<div style="font-size: 12px; color: var(--text-muted); margin-top: 6px;">🎮 Dota 2 ID: ${escapeHtml(p.dota_id)}</div>`
                    : '';

                const ttlHtml = p.expires_at
                    ? `<div class="ttl-text">⏱ ${escapeHtml(formatRemaining(p.expires_at))}</div>`
                    : '';

                const actionHtml = isMine
                    ? `<div class="my-card-actions">
                           <button class="btn-secondary" style="padding: 10px; font-size: 14px;" onclick="openCreateModal()">Изменить</button>
                           <button class="btn-danger" onclick="deleteMyRequest()">Удалить</button>
                       </div>`
                    : `<button class="btn-primary" style="padding: 10px; font-size: 14px; margin-top: 10px;" onclick="inviteToParty('${escapeHtml(p.owner_key || p.user_id || '')}')">Позвать в пати</button>`;

                return `
                    <div class="card ${isMine ? 'my-request-card' : ''}">
                        ${isMine ? '<div class="my-request-label">Твоя заявка:</div>' : ''}
                        <div style="display: flex; justify-content: space-between; align-items: center;">
                            <strong>${escapeHtml(p.username)}</strong>
                            <span style="color: var(--accent); font-weight: bold;">${escapeHtml(p.mmr)} MMR</span>
                        </div>
                        <div style="margin: 8px 0;">${badges.join('')}</div>
                        ${dotaIdHtml}
                        <p style="font-size: 13px; color: var(--text-muted); margin-top: 8px;">${escapeHtml(p.comment || 'Без комментария')}</p>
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
            const missingDiscord = !savedProfile.discord_link || String(savedProfile.discord_link).trim() === '';

            return missingMmr || missingBehavior || missingDiscord;
        }

        function notifyAlert(msg) {
            if (tg && typeof tg.showAlert === 'function') {
                tg.showAlert(msg);
            } else {
                alert(msg);
            }
        }

        function parseOptionalDotaId(raw) {
            const value = String(raw || '').trim();
            if (!value) return { valid: true, value: null };
            if (!/^\d{10}$/.test(value) || Number(value) < 1 || Number(value) > 4294967295) {
                return { valid: false, value: null };
            }
            return { valid: true, value };
        }

        function submitCreateRequest() {
            const selectedPositions = Array.from(document.querySelectorAll('#modalPositions .pos-btn.active'))
                .map(btn => btn.getAttribute('data-pos'));

            if (selectedPositions.length === 0) {
                notifyAlert('Выбери хотя бы одну позицию!');
                return;
            }

            const mmrRaw = document.getElementById('reqMmr').value.trim();
            const behaviorRaw = document.getElementById('reqBehavior').value.trim();
            const dotaId = parseOptionalDotaId(document.getElementById('reqDotaId').value);
            const dsLinkRaw = document.getElementById('reqDsLink').value.trim();

            if (mmrRaw === '' || !Number.isFinite(Number(mmrRaw)) || Number(mmrRaw) < 0) {
                notifyAlert('Укажи корректный MMR!');
                return;
            }
            if (behaviorRaw === '' || !Number.isFinite(Number(behaviorRaw)) || Number(behaviorRaw) < 0 || Number(behaviorRaw) > 12000) {
                notifyAlert('Укажи порядочность от 0 до 12000!');
                return;
            }
            if (!dotaId.valid) {
                notifyAlert('Если указываешь Friend ID, введи ровно 10 цифр, не больше 4294967295.');
                return;
            }
            const hasDiscordReq = document.getElementById('reqHasDiscord').checked;
            if (hasDiscordReq && dsLinkRaw === '') {
                notifyAlert('Укажи Discord (обязательно, раз включён тумблер)!');
                return;
            }

            currentUserLabel = getCurrentUserLabel();
            pendingRequestPayload = {
                user_id: currentUserKey,
                username: currentUserLabel,
                positions: selectedPositions,
                mmr: Number(mmrRaw),
                behavior_score: Number(behaviorRaw),
                dota_id: dotaId.value,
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

        async function finishRequest(saveToProfile) {
            document.getElementById('saveProfilePromptModal').classList.remove('open');
            if (!pendingRequestPayload) return;

            try {
                await window.PartyFinderAPI.upsertRequest(pendingRequestPayload, saveToProfile);
                if (saveToProfile) {
                    savedProfile = {
                        ...savedProfile,
                        mmr: pendingRequestPayload.mmr,
                        behavior_score: pendingRequestPayload.behavior_score,
                        dota_id: pendingRequestPayload.dota_id,
                        has_discord: pendingRequestPayload.has_discord,
                        discord_link: pendingRequestPayload.discord_link
                    };
                    applyProfileToUI();
                }
                pendingRequestPayload = null;
                await loadRequestsFromServer();
                showToast('Заявка опубликована');
            } catch (error) {
                notifyAlert(error.message || 'Не удалось опубликовать заявку.');
            }
        }

        async function saveProfile() {
            const mmrRaw = document.getElementById('userMmr').value.trim();
            const behaviorRaw = document.getElementById('behaviorScore').value.trim();
            const dotaId = parseOptionalDotaId(document.getElementById('dotaId').value);
            const dsLinkRaw = document.getElementById('dsLink').value.trim();

            if (mmrRaw === '' || !Number.isInteger(Number(mmrRaw)) || Number(mmrRaw) < 0 || Number(mmrRaw) > 20000) {
                notifyAlert('Укажи целое значение MMR от 0 до 20000.');
                return;
            }
            if (behaviorRaw === '' || !Number.isInteger(Number(behaviorRaw)) || Number(behaviorRaw) < 0 || Number(behaviorRaw) > 12000) {
                notifyAlert('Укажи порядочность целым числом от 0 до 12000.');
                return;
            }
            if (!dotaId.valid) {
                notifyAlert('Если указываешь Friend ID, введи ровно 10 цифр, не больше 4294967295.');
                return;
            }
            const hasDiscordProf = document.getElementById('profileHasDiscord').checked;
            if (hasDiscordProf && dsLinkRaw === '') {
                notifyAlert('Укажи Discord (обязательно, раз включён тумблер)!');
                return;
            }

            const displayNameVal = (savedProfile.display_name || autoTgDisplayName || 'Игрок').trim();
            currentUserLabel = getCurrentUserLabel();

            const payload = {
                display_name: displayNameVal,
                mmr: Number(mmrRaw),
                behavior_score: Number(behaviorRaw),
                dota_id: dotaId.value,
                discord_enabled: hasDiscordProf,
                discord_contact: hasDiscordProf ? dsLinkRaw : null,
                main_role: selectedProfileRole || null
            };

            try {
                const row = await window.PartyFinderAPI.saveProfile(payload);
                applyServerProfile(row);
                showToast('Профиль сохранён');
            } catch (error) {
                notifyAlert(error.message || 'Не удалось сохранить профиль.');
            }
        }

        syncFilterUI();
        loadProfileFromServer();
        loadRequestsFromServer();

        // Если приложение открыто по кнопке "Изменить" из уведомления бота
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('action') === 'edit') {
            startApp();
            setTimeout(openCreateModal, 200);
        }

        async function inviteToParty(targetOwnerKey) {
            const target = serverRequests.find(r => (r.owner_key || r.user_id) === targetOwnerKey);
            if (!target || !target.id) {
                notifyAlert('Заявка уже недоступна. Обнови список.');
                return;
            }
            try {
                await window.PartyFinderAPI.inviteToRequest(target.id);
                showToast(`Приглашение отправлено ${target.username}`);
            } catch (error) {
                notifyAlert(error.message || 'Не удалось отправить приглашение.');
            }
        }

        // Обновляем список заявок из общей базы каждые 15 секунд.
        setInterval(loadRequestsFromServer, 15000);
