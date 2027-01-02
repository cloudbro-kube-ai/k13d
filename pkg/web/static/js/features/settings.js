// Auto-save debounce timers (kept for other settings; LLM now uses explicit save)
const autoSaveTimers = {};

function debounceAutoSave(key, fn, delay = 500) {
    if (autoSaveTimers[key]) {
        clearTimeout(autoSaveTimers[key]);
    }
    autoSaveTimers[key] = setTimeout(fn, delay);
}

// --- LLM Settings: Per-Provider Isolated Storage + Active Model Selection ---

const llmProvidersState = {
    active: { provider: '', model: '', endpoint: '', has_api_key: false, ready: false },
    byProvider: {},
    fetchedModelsByProvider: {},
    loaded: false
};

const LLM_PROVIDER_ENDPOINT_DEFAULTS = {
    'upstage': 'https://api.upstage.ai/v1',
    'openai': 'https://api.openai.com/v1',
    'openrouter': 'https://openrouter.ai/api/v1',
    'litellm': 'http://localhost:4000',
    'ollama': 'http://localhost:11434',
    'gemini': 'https://generativelanguage.googleapis.com/v1beta',
    'anthropic': 'https://api.anthropic.com',
    'bedrock': '',
    'azopenai': 'https://your-resource.openai.azure.com'
};

function providerDisplayName(id) {
    const found = SETTINGS_PROVIDERS.find(p => p.id === id);
    return found ? found.name : (id || '미설정');
}

function populateFormForProvider(provider) {
    const saved = llmProvidersState.byProvider[provider] || null;
    const modelSelect = document.getElementById('setting-llm-model-select');
    const modelInput = document.getElementById('setting-llm-model');
    const endpointInput = document.getElementById('setting-llm-endpoint');
    const apiKeyInput = document.getElementById('setting-llm-apikey');
    const apiKeyHint = document.getElementById('ai-apikey-hint');
    const clearKeyBtn = document.getElementById('ai-clear-apikey-btn');
    const fetchStatus = document.getElementById('fetch-models-status');
    const actionStatus = document.getElementById('ai-action-status');
    const editorTitle = document.getElementById('llm-editor-title');
    const editorBadge = document.getElementById('llm-editor-badge');

    if (actionStatus) actionStatus.textContent = '';

    // Populate saved model for this provider
    const savedModel = (saved && saved.model) || '';
    if (modelInput) modelInput.value = savedModel;

    // Restore cached fetched models for this provider if available
    const cachedModels = llmProvidersState.fetchedModelsByProvider[provider] || [];
    if (modelSelect) {
        if (cachedModels.length > 0) {
            const sortedModels = [...cachedModels].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
            modelSelect.innerHTML = sortedModels.map(m => {
                const escaped = escapeHtml(m);
                const selected = m === savedModel ? ' selected' : '';
                return `<option value="${escaped}"${selected}>${escaped}</option>`;
            }).join('');
            if (savedModel && !cachedModels.includes(savedModel)) {
                modelSelect.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(savedModel)}" selected>${escapeHtml(savedModel)}</option>`);
            }
            modelSelect.style.display = 'block';
            if (fetchStatus) {
                fetchStatus.textContent = t('settings_models_available').replace('{n}', cachedModels.length);
                fetchStatus.style.color = 'var(--accent-green)';
            }
        } else {
            modelSelect.style.display = 'none';
            modelSelect.innerHTML = '';
            if (fetchStatus) fetchStatus.textContent = '';
        }
    }

    // Populate endpoint (saved endpoint for this provider, else default)
    const defaultEndpoint = LLM_PROVIDER_ENDPOINT_DEFAULTS[provider] || '';
    if (endpointInput) {
        endpointInput.value = (saved && saved.endpoint) ? saved.endpoint : defaultEndpoint;
        endpointInput.dataset.defaultEndpoint = defaultEndpoint;
        endpointInput.dataset.setProvider = provider;
    }

    // Populate isolated API key state for this provider only
    if (apiKeyInput) {
        apiKeyInput.value = '';
        apiKeyInput.type = 'password';
        if (saved && saved.has_api_key) {
            apiKeyInput.dataset.savedKey = '1';
            apiKeyInput.placeholder = saved.masked_api_key
                ? `${saved.masked_api_key} (저장됨 · 변경 시 새로 입력)`
                : '•••••••• (저장됨)';
        } else {
            delete apiKeyInput.dataset.savedKey;
            const placeholders = {
                openai: 'sk-...',
                anthropic: 'sk-ant-...',
                gemini: 'AIza...',
                upstage: 'up_...',
                ollama: '로컬 실행 (API 키 불필요)',
                bedrock: 'AWS 자격 증명 사용 (선택)',
                litellm: '프록시 키 (선택)'
            };
            apiKeyInput.placeholder = placeholders[provider] || 'API 키 입력';
        }
    }
    if (apiKeyHint) {
        if (saved && saved.has_api_key) {
            apiKeyHint.style.display = 'block';
            apiKeyHint.textContent = '이 프로바이더에 저장된 API 키가 있습니다. 비워 두면 기존 키를 유지합니다.';
        } else if (['ollama', 'bedrock', 'litellm'].includes(provider)) {
            apiKeyHint.style.display = 'block';
            apiKeyHint.textContent = 'API 키 없이도 사용할 수 있는 프로바이더입니다.';
        } else {
            apiKeyHint.style.display = 'block';
            apiKeyHint.textContent = t('settings_api_key_placeholder');
        }
    }
    if (clearKeyBtn) {
        clearKeyBtn.hidden = !(saved && saved.has_api_key);
    }

    // Reasoning effort UI (Upstage)
    if (saved && saved.reasoning_effort) {
        reasoningEffort = saved.reasoning_effort;
    }
    updateReasoningEffortUI();

    if (editorTitle) {
        editorTitle.textContent = `${providerDisplayName(provider)} 설정`;
    }
    if (editorBadge) {
        if (saved && saved.is_active) {
            editorBadge.textContent = '현재 사용 중';
            editorBadge.className = 'llm-editor-badge active';
        } else if (saved && saved.configured) {
            editorBadge.textContent = '설정됨';
            editorBadge.className = 'llm-editor-badge configured';
        } else {
            editorBadge.textContent = '미설정';
            editorBadge.className = 'llm-editor-badge';
        }
    }

    if (typeof updateLLMToolSupportWarning === 'function') updateLLMToolSupportWarning();
}

function renderActiveLLMBar() {
    const summaryEl = document.getElementById('settings-active-summary');
    const dotEl = document.getElementById('settings-active-dot');
    const selectEl = document.getElementById('settings-active-provider-select');
    const active = llmProvidersState.active || {};

    if (summaryEl) {
        if (active.provider && active.model) {
            summaryEl.innerHTML = `<strong>${escapeHtml(providerDisplayName(active.provider))}</strong> · <code>${escapeHtml(active.model)}</code>`;
        } else if (active.provider) {
            summaryEl.textContent = `${providerDisplayName(active.provider)} (모델 미지정)`;
        } else {
            summaryEl.textContent = '설정된 기본 모델이 없습니다';
        }
    }
    if (dotEl) {
        dotEl.className = 'llm-active-dot ' + (active.ready ? 'ready' : (active.provider && active.model ? 'warn' : 'off'));
    }
    if (selectEl) {
        const configured = SETTINGS_PROVIDERS
            .map(meta => ({ meta, data: llmProvidersState.byProvider[meta.id] }))
            .filter(item => item.data && (item.data.configured || item.data.is_active) && item.data.model);
        if (configured.length === 0) {
            selectEl.innerHTML = '<option value="">설정된 프로바이더 없음</option>';
            selectEl.disabled = true;
        } else {
            selectEl.disabled = false;
            selectEl.innerHTML = configured.map(({ meta, data }) => {
                const suffix = data.is_active ? ' (사용 중)' : '';
                return `<option value="${escapeHtml(meta.id)}"${data.is_active ? ' selected' : ''}>${escapeHtml(meta.name)} · ${escapeHtml(data.model)}${suffix}</option>`;
            }).join('');
        }
    }
}

async function activateConfiguredProvider(providerId) {
    if (!providerId) return;
    const saved = llmProvidersState.byProvider[providerId];
    if (!saved || !saved.model) {
        showToast('선택한 프로바이더에 저장된 모델이 없습니다.', 'error');
        return;
    }
    const actionStatus = document.getElementById('ai-action-status');
    try {
        const resp = await fetchWithAuth('/api/settings/llm/providers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider: providerId, activate: true })
        });
        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            throw new Error(err.message || `전환 실패 (${resp.status})`);
        }
        await loadLLMProvidersState({ selectProvider: providerId });
        await updateAIStatus();
        await loadLLMStatus();
        showToast(`${providerDisplayName(providerId)} (${saved.model}) 모델로 전환했습니다.`, 'success');
        if (actionStatus) {
            actionStatus.textContent = `기본 모델이 ${providerDisplayName(providerId)} · ${saved.model}(으)로 전환되었습니다.`;
            actionStatus.style.color = 'var(--accent-green)';
        }
    } catch (e) {
        showToast(e.message || '모델 전환에 실패했습니다.', 'error');
        renderActiveLLMBar();
    }
}

async function clearSelectedProviderAPIKey() {
    const provider = document.getElementById('setting-llm-provider')?.value;
    if (!provider) return;
    if (!window.confirm(`${providerDisplayName(provider)}에 저장된 API 키를 삭제할까요?`)) return;
    const saved = llmProvidersState.byProvider[provider] || {};
    try {
        const resp = await fetchWithAuth('/api/settings/llm/providers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider,
                model: document.getElementById('setting-llm-model')?.value || saved.model || '',
                endpoint: document.getElementById('setting-llm-endpoint')?.value || saved.endpoint || '',
                clear_api_key: true,
                activate: false
            })
        });
        if (!resp.ok) throw new Error(`키 삭제 실패 (${resp.status})`);
        delete llmProvidersState.fetchedModelsByProvider[provider];
        await loadLLMProvidersState({ selectProvider: provider });
        await updateAIStatus();
        await loadLLMStatus();
        showToast(`${providerDisplayName(provider)}의 저장된 API 키를 삭제했습니다.`, 'info');
    } catch (e) {
        showToast(e.message || 'API 키 삭제에 실패했습니다.', 'error');
    }
}

// Called when the user switches the selected provider card/select.
// Loads that provider's independently saved model/endpoint/key state instead of wiping it.
function onProviderChanged() {
    updateEndpointPlaceholder(false);
    const provider = document.getElementById('setting-llm-provider')?.value;
    if (!provider) return;
    populateFormForProvider(provider);
    if (typeof renderSettingsProviderGrid === 'function') renderSettingsProviderGrid();
}

// Toggle API key visibility (password ↔ text)
function toggleApiKeyVisibility() {
    const input = document.getElementById('setting-llm-apikey');
    const btn = document.getElementById('ai-apikey-toggle');
    if (!input || !btn) return;

    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';

    const eyeOff = btn.querySelector('.lucide-eye-off');
    const eye = btn.querySelector('.lucide-eye:not(.hidden)') || btn.querySelector('.lucide-eye');
    // Lucide icons: we toggle visibility by class on the svg wrappers
    const svgEls = btn.querySelectorAll('svg');
    svgEls.forEach(s => s.classList.toggle('hidden'));
}

// Called when user types in the API key field
function onApiKeyInput() {
    const apiKeyInput = document.getElementById('setting-llm-apikey');
    const hint = document.getElementById('ai-apikey-hint');
    if (apiKeyInput && hint) {
        if (apiKeyInput.value) {
            hint.style.display = 'none';
        } else {
            hint.style.display = 'block';
        }
    }
    // Clear any previous fetch status
    const status = document.getElementById('fetch-models-status');
    if (status) status.textContent = '';

    // Debounced auto-fetch when a key is entered
    onLLMAutoFetchModels();
}

// Called when user types in the model text input
function onModelInput() {
    const modelSelect = document.getElementById('setting-llm-model-select');
    if (modelSelect) {
        // When user types, hide the select and let the text input drive
        modelSelect.style.display = 'none';
    }
    updateLLMToolSupportWarning();
}

// Called when user selects a model from the dropdown
function onModelSelected() {
    const modelSelect = document.getElementById('setting-llm-model-select');
    const modelInput = document.getElementById('setting-llm-model');
    if (modelSelect && modelInput) {
        modelInput.value = modelSelect.value;
    }
    updateLLMToolSupportWarning();
}

// Called when endpoint changes
function onEndpointChanged() {
    const actionStatus = document.getElementById('ai-action-status');
    if (actionStatus) actionStatus.textContent = '';
}

// Save per-provider LLM settings; activate=true also switches the active runtime model.
async function saveLLMSettings(options = {}) {
    const activate = options.activate !== false;
    const provider = document.getElementById('setting-llm-provider').value;
    const model = document.getElementById('setting-llm-model').value.trim();
    const endpoint = document.getElementById('setting-llm-endpoint').value.trim();
    const apiKey = document.getElementById('setting-llm-apikey').value.trim();
    const btn = document.getElementById(activate ? 'ai-save-btn' : 'ai-save-provider-only-btn');
    const btnText = btn?.querySelector('span');
    const actionStatus = document.getElementById('ai-action-status');

    if (!provider || (activate && !model)) {
        if (actionStatus) {
            actionStatus.textContent = t('settings_provider_model_required');
            actionStatus.style.color = 'var(--accent-red)';
        }
        return;
    }

    const origText = btnText ? btnText.textContent : '';
    if (btn) btn.disabled = true;
    if (btnText) btnText.textContent = t('settings_saving');
    if (actionStatus) {
        actionStatus.textContent = t('settings_saving_llm');
        actionStatus.style.color = 'var(--text-secondary)';
    }

    try {
        const resp = await fetchWithAuth('/api/settings/llm/providers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider,
                model,
                endpoint,
                api_key: apiKey,
                reasoning_effort: reasoningEffort,
                activate
            })
        });
        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            throw new Error(err.message || `Save failed (${resp.status})`);
        }
        await loadLLMProvidersState({ selectProvider: provider });
        const msg = activate
            ? `${providerDisplayName(provider)} (${model}) 설정을 저장하고 기본 모델로 활성화했습니다.`
            : `${providerDisplayName(provider)} 설정을 저장했습니다. (현재 사용 중인 모델 유지)`;
        if (actionStatus) {
            actionStatus.textContent = msg;
            actionStatus.style.color = 'var(--accent-green)';
        }
        showToast(msg, 'success');
        await updateAIStatus();
        await loadLLMStatus();
    } catch (e) {
        if (actionStatus) {
            actionStatus.textContent = e.message || t('settings_save_failed');
            actionStatus.style.color = 'var(--accent-red)';
        }
        showToast(t('settings_save_failed'), 'error');
        console.error('Failed to save LLM settings:', e);
    } finally {
        if (btn) btn.disabled = false;
        if (btnText) btnText.textContent = origText;
    }
}

// Keep autoSaveLLMSettings for backward compatibility (other callers)
async function autoSaveLLMSettings() {
    debounceAutoSave('llm', async () => {
        try {
            const resp = await fetchWithAuth('/api/settings/llm', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    provider: document.getElementById('setting-llm-provider').value,
                    model: document.getElementById('setting-llm-model').value,
                    endpoint: document.getElementById('setting-llm-endpoint').value,
                    api_key: document.getElementById('setting-llm-apikey').value,
                    reasoning_effort: reasoningEffort
                })
            });
            if (resp.ok) {
                await updateAIStatus();
                await loadLLMStatus();
            }
        } catch (e) {
            console.error('Auto-save LLM settings failed:', e);
        }
    });
}

async function autoSaveAgentSettings() {
    debounceAutoSave('agent', async () => {
        try {
            const resp = await fetchWithAuth('/api/settings/agent', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    max_iterations: parseInt(document.getElementById('agent-max-iterations').value),
                    reasoning_effort: document.getElementById('agent-reasoning-effort').value,
                    temperature: parseInt(document.getElementById('agent-temperature').value) / 100,
                    max_tokens: parseInt(document.getElementById('agent-max-tokens').value)
                })
            });
            if (resp.ok) {
                showToast('Agent settings saved', 'success');
            }
        } catch (e) {
            console.error('Auto-save agent settings failed:', e);
        }
    });
}

async function autoSaveToolApprovalSettings() {
    debounceAutoSave('toolApproval', async () => {
        try {
            const payload = {
                auto_approve_read_only: document.getElementById('ta-auto-approve-ro').classList.contains('active'),
                require_approval_for_write: document.getElementById('ta-require-write').classList.contains('active'),
                block_dangerous: document.getElementById('ta-block-dangerous').classList.contains('active'),
                require_approval_for_unknown: document.getElementById('ta-require-unknown').classList.contains('active'),
                approval_timeout_seconds: parseInt(document.getElementById('ta-timeout').value),
                blocked_patterns: document.getElementById('ta-blocked-patterns').value.split('\n').filter(p => p.trim())
            };
            const resp = await fetchWithAuth('/api/settings/tool-approval', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (resp.ok) {
                if (typeof window.syncTopbarPolicyStatus === 'function') {
                    window.syncTopbarPolicyStatus(payload);
                }
                showToast('Tool approval settings saved', 'success');
            }
        } catch (e) {
            console.error('Auto-save tool approval settings failed:', e);
        }
    });
}

async function autoSavePrometheusSettings() {
    debounceAutoSave('prometheus', async () => {
        try {
            const resp = await fetchWithAuth('/api/prometheus/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    expose_metrics: document.getElementById('prometheus-expose-metrics').checked,
                    external_url: document.getElementById('prometheus-external-url').value,
                    username: document.getElementById('prometheus-username').value,
                    password: document.getElementById('prometheus-password').value,
                    collect_k8s_metrics: document.getElementById('prometheus-collect-k8s').checked,
                    collection_interval: parseInt(document.getElementById('prometheus-collection-interval').value),
                    metrics_retention_days: parseInt(document.getElementById('prometheus-retention-days').value)
                })
            });
            if (resp.ok) {
                showToast('Prometheus settings saved', 'success');
            }
        } catch (e) {
            console.error('Auto-save Prometheus settings failed:', e);
        }
    });
}

async function autoSaveGeneralSettings() {
    debounceAutoSave('general', async () => {
        try {
            const newTimezone = document.getElementById('setting-timezone')?.value || 'auto';
            const resp = await fetchWithAuth('/api/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    language: document.getElementById('setting-language').value,
                    log_level: document.getElementById('setting-log-level').value,
                    timezone: newTimezone
                })
            });
            if (resp.ok) {
                appTimezone = newTimezone;
                localStorage.setItem('k13d_timezone', appTimezone);
                currentLanguage = document.getElementById('setting-language').value;
                localStorage.setItem('k13d_language', currentLanguage);
                syncSettingsLangSeg();
                updateUILanguage();
                showToast(currentLanguage === 'en' ? 'Settings saved' : '설정을 저장했습니다.', 'success');
            }
        } catch (e) {
            console.error('Auto-save general settings failed:', e);
        }
    });
}

// Settings — mockup 설정 화면 (전체 화면 섹션 구성).
// #settings-modal 노드는 첫 진입 때 .content-wrapper 안으로 옮겨 다른
// custom view와 같은 방식으로 표시/숨김한다. 그래서 사이드바·상단바는
// 그대로 남고, 다른 화면으로 이동하면 hideAllCustomViews()가 설정을
// 숨긴다. 기존 설정 ID와 저장 로직은 변경하지 않는다.
const SETTINGS_PROVIDERS = [
    { id: 'upstage', name: 'Upstage', desc: 'Solar 계열' },
    { id: 'openai', name: 'OpenAI', desc: 'GPT 계열' },
    { id: 'anthropic', name: 'Anthropic', desc: 'Claude 계열' },
    { id: 'gemini', name: 'Gemini', desc: 'Google' },
    { id: 'ollama', name: 'Ollama', desc: '로컬 실행 · 데이터 외부 전송 없음' },
    { id: 'bedrock', name: 'Bedrock', desc: 'AWS' },
    { id: 'openrouter', name: 'OpenRouter', desc: '여러 모델 라우팅' },
    { id: 'litellm', name: 'LiteLLM', desc: '게이트웨이' },
    { id: 'azopenai', name: 'Azure OpenAI', desc: 'Microsoft Azure' }
];

function renderSettingsProviderGrid() {
    const grid = document.getElementById('settings-provider-grid');
    const select = document.getElementById('setting-llm-provider');
    if (!grid || !select) return;
    grid.innerHTML = SETTINGS_PROVIDERS.map(provider => {
        const saved = llmProvidersState.byProvider[provider.id];
        const isSelected = provider.id === select.value;
        const isActive = !!(saved && saved.is_active);
        const isConfigured = !!(saved && saved.configured);
        const statusBadge = isActive
            ? '<em class="provider-badge active">사용 중</em>'
            : (isConfigured ? '<em class="provider-badge configured">설정됨</em>' : '');
        const subText = (saved && saved.model)
            ? `${provider.desc} · ${saved.model}`
            : provider.desc;
        return `<button type="button" class="provider${isSelected ? ' selected' : ''}${isActive ? ' is-active' : ''}" ` +
            `data-provider="${provider.id}" aria-pressed="${isSelected}" ` +
            `onclick="selectSettingsProvider('${provider.id}')">` +
            `<span class="provider-head"><b>${provider.name}</b>${statusBadge}</span>` +
            `<span class="provider-sub" title="${escapeHtml(subText)}">${escapeHtml(subText)}</span></button>`;
    }).join('');
}

function selectSettingsProvider(providerId) {
    const select = document.getElementById('setting-llm-provider');
    if (!select || select.value === providerId) {
        renderSettingsProviderGrid();
        return;
    }
    select.value = providerId;
    onProviderChanged();
    renderSettingsProviderGrid();
}

function syncSettingsThemeSeg() {
    const theme = normalizeTheme(document.documentElement.getAttribute('data-theme'));
    document.querySelectorAll('#settings-theme-seg [data-theme-choice]').forEach(button => {
        const active = button.getAttribute('data-theme-choice') === theme;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
}

function prodWarnEnabled() {
    try {
        return localStorage.getItem('k13d_prod_warn') !== 'false';
    } catch (e) {
        return true;
    }
}

function syncSettingsLangSeg() {
    const seg = document.getElementById('settings-lang-seg');
    const lang = (typeof currentLanguage === 'string' && currentLanguage === 'en') ? 'en' : 'ko';
    if (seg) {
        seg.querySelectorAll('button[data-lang-choice]').forEach(btn => {
            const active = btn.getAttribute('data-lang-choice') === lang;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    }
    const sel = document.getElementById('setting-language');
    if (sel && sel.value !== lang) {
        sel.value = lang;
    }
}

async function applyLanguage(nextLang, options = {}) {
    const lang = nextLang === 'en' ? 'en' : 'ko';
    currentLanguage = lang;
    try {
        localStorage.setItem('k13d_language', lang);
    } catch (e) { /* storage unavailable */ }

    syncSettingsLangSeg();
    if (typeof updateUILanguage === 'function') {
        updateUILanguage();
    }

    if (!options.skipSave) {
        try {
            const resp = await fetchWithAuth('/api/settings', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    language: lang,
                    log_level: document.getElementById('setting-log-level')?.value || undefined,
                    timezone: document.getElementById('setting-timezone')?.value || appTimezone || 'auto'
                })
            });
            if (resp.ok && !options.silent) {
                showToast(lang === 'en' ? 'Language switched to English' : '언어를 한국어로 변경했습니다.', 'success');
            }
        } catch (e) {
            console.error('Failed to save language setting:', e);
        }
    }
}

function syncProdWarnSetting() {
    const enabled = prodWarnEnabled();
    const toggle = document.getElementById('setting-prod-warn');
    if (toggle) toggle.setAttribute('aria-checked', String(enabled));
    document.body.classList.toggle('prod-warn-off', !enabled);
    const badge = document.getElementById('cluster-prod-badge');
    if (badge && !enabled) badge.hidden = true;
    if (badge && enabled && typeof window.syncShellNav === 'function') window.syncShellNav();
}

function toggleProdWarnSetting() {
    try {
        localStorage.setItem('k13d_prod_warn', String(!prodWarnEnabled()));
    } catch (e) { /* storage unavailable: toggle still applies below via class */ }
    syncProdWarnSetting();
}

// 인증 섹션은 실제 세션(currentUser)과 서버가 알려준 인증 모드만 표시한다.
function renderSettingsAuthSummary() {
    const title = document.getElementById('settings-auth-mode-title');
    const desc = document.getElementById('settings-auth-mode-desc');
    const tag = document.getElementById('settings-auth-mode-tag');
    const ssoDesc = document.getElementById('settings-auth-sso-desc');
    const ssoTag = document.getElementById('settings-auth-sso-tag');
    if (!title || !desc || !tag) return;

    const mode = window.__AUTH_MODE__ || 'local';
    const titles = {
        local: '로컬 인증',
        token: '토큰 인증',
        oidc: 'OIDC 인증',
        ldap: 'LDAP 인증'
    };
    title.textContent = titles[mode] || '인증';
    if (currentUser && currentUser.username) {
        const role = currentUser.role === 'admin' ? '승인자 · cluster-admin' : (currentUser.role || '운영자');
        desc.textContent = mode === 'local'
            ? `admin 계정 · 터미널 출력 임시 비밀번호 방식. 현재 세션: ${currentUser.username} (${role})`
            : `현재 세션: ${currentUser.username} (${role})`;
        tag.textContent = '활성';
        tag.className = 'tag verify-ok';
    } else {
        desc.textContent = '로그인된 세션이 없습니다.';
        tag.textContent = '비활성';
        tag.className = 'tag';
    }

    const ssoActive = mode === 'oidc' || mode === 'ldap';
    if (ssoDesc) {
        ssoDesc.textContent = ssoActive
            ? '현재 세션이 이 방식으로 인증됐습니다. 상세 설정은 아래 관리자 섹션에서 확인하세요.'
            : '팀 단위 승인과 역할 분리를 위한 연동. 아직 Preview입니다.';
    }
    if (ssoTag) {
        ssoTag.textContent = ssoActive ? '활성' : 'PREVIEW';
        ssoTag.className = ssoActive ? 'tag verify-ok' : 'preview-badge';
    }
}

function ensureSettingsView() {
    const view = document.getElementById('settings-modal');
    if (!view) return null;
    const wrapper = document.querySelector('.content-wrapper');
    if (wrapper && view.parentNode !== wrapper) {
        const resizeHandle = document.getElementById('resize-handle');
        if (resizeHandle && resizeHandle.parentNode === wrapper) {
            wrapper.insertBefore(view, resizeHandle);
        } else {
            wrapper.appendChild(view);
        }
    }
    try {
        if (typeof customViewIds !== 'undefined' && Array.isArray(customViewIds) &&
            customViewIds.indexOf('settings-modal') === -1) {
            customViewIds.push('settings-modal');
        }
    } catch (e) { /* shared.js not loaded yet */ }
    return view;
}

function loadSettingsSectionData(tab) {
    if (tab === 'ai') {
        // setDefaults=false: never overwrite saved model/endpoint with hardcoded defaults
        updateEndpointPlaceholder(false);
        loadLLMSettingsIntoForm().then(renderSettingsProviderGrid);
        loadLLMStatus();
        onLLMTabOpened();
        loadToolApprovalSettings();
        loadAgentSettings();
    } else if (tab === 'mcp') {
        loadMCPProfiles();
        loadMCPServers();
        loadMCPTools();
    } else if (tab === 'admin') {
        if (currentUser && currentUser.role === 'admin') {
            loadAdminUsers();
            loadAuthStatus();
            loadRoles();
        }
    } else if (tab === 'security') {
        checkTrivyStatus();
        loadTrivyInstructions();
        loadSecurityPreferences();
    } else if (tab === 'metrics') {
        loadPrometheusSettings();
    } else if (tab === 'notifications') {
        loadNotificationSettings();
    } else if (tab === 'general') {
        const saved = normalizeTheme(localStorage.getItem('k13d_theme'));
        const sel = document.getElementById('setting-theme');
        if (sel) sel.value = saved;
        syncSettingsThemeSeg();
    }
}

function showSettings(tab) {
    const view = ensureSettingsView();
    if (!view) return;
    if (typeof window.closeMobileSidebar === 'function') window.closeMobileSidebar();

    if (typeof window.showCustomView === 'function') {
        window.showCustomView('settings-modal', 'mv-settings');
    } else {
        document.querySelectorAll('.custom-view-container').forEach(el => {
            el.style.display = 'none';
        });
        const mainPanel = document.getElementById('main-panel');
        if (mainPanel) mainPanel.style.display = 'none';
        try { currentResource = 'mv-settings'; } catch (e) { /* app.js not loaded */ }
        view.style.display = 'flex';
    }
    // 목업 설정 화면은 메인 영역 전체를 쓴다. AI 패널은 다른 화면으로
    // 이동할 때 hideOverviewPanel()이 저장된 선호대로 복원한다.
    const aiPanel = document.getElementById('ai-panel');
    const resizeHandle = document.getElementById('resize-handle');
    if (aiPanel) aiPanel.style.display = 'none';
    if (resizeHandle) resizeHandle.style.display = 'none';

    // 관리자 섹션은 관리자만 본다 (기존 Admin 탭과 같은 규칙).
    const adminSection = document.getElementById('settings-admin')?.closest('.settings-extra-section');
    if (adminSection) {
        adminSection.style.display = (currentUser && currentUser.role === 'admin') ? '' : 'none';
    }

    renderSettingsProviderGrid();
    syncSettingsLangSeg();
    syncSettingsThemeSeg();
    syncProdWarnSetting();
    renderSettingsAuthSummary();
    loadSettings().then(() => {
        renderSettingsProviderGrid();
        syncSettingsLangSeg();
    });
    loadVersionInfo();
    // 탭이 사라졌으므로 모든 섹션 데이터를 한 번에 불러온다.
    ['general', 'ai', 'mcp', 'security', 'metrics', 'notifications', 'admin']
        .forEach(loadSettingsSectionData);

    const scroll = view.querySelector('.settings-scroll');
    if (tab) {
        switchSettingsTab(tab);
    } else if (scroll) {
        scroll.scrollTop = 0;
    }
}

function closeSettings() {
    const view = document.getElementById('settings-modal');
    if (!view || view.style.display === 'none') return;
    view.style.display = 'none';
    if (typeof window.showOverviewPanel === 'function') {
        window.showOverviewPanel();
    }
}

// Settings Navigation
function openAIModelSettings() {
    showSettings('ai');
}

// 기존 호출부(showSettings('admin'), openAIModelSettings 등)를 위해
// 탭 이름은 해당 섹션으로 스크롤하는 앵커로 유지한다.
function switchSettingsTab(tab) {
    loadSettingsSectionData(tab);
    if (tab && tab !== 'ai') {
        const drawer = document.getElementById('settings-advanced-drawer');
        if (drawer) drawer.open = true;
    }
    const target = tab === 'ai'
        ? document.getElementById('setProviderTitle')
        : document.getElementById(`settings-${tab}-title`);
    if (target) {
        target.scrollIntoView({ block: 'start' });
    }
}

const SECURITY_PREFERENCES_STORAGE_KEY = 'k13d-security-preferences';

function loadSecurityPreferences() {
    let prefs = {
        scan_images: true,
        min_severity: 'HIGH'
    };

    try {
        const saved = localStorage.getItem(SECURITY_PREFERENCES_STORAGE_KEY);
        if (saved) {
            prefs = { ...prefs, ...JSON.parse(saved) };
        }
    } catch (e) {
        console.warn('Failed to load security preferences:', e);
    }

    const scanImages = document.getElementById('security-scan-images');
    const minSeverity = document.getElementById('security-min-severity');
    if (scanImages) scanImages.checked = prefs.scan_images !== false;
    if (minSeverity) minSeverity.value = prefs.min_severity || 'HIGH';
}

function saveSecurityPreferences() {
    const prefs = {
        scan_images: document.getElementById('security-scan-images')?.checked ?? true,
        min_severity: document.getElementById('security-min-severity')?.value || 'HIGH'
    };
    localStorage.setItem(SECURITY_PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
    showToast('Security preferences saved');
}

// Theme / Skin support
function applyTheme(theme) {
    theme = normalizeTheme(theme);
    const html = document.documentElement;
    html.setAttribute('data-theme', theme);
    localStorage.setItem('k13d_theme', theme);
    updateThemeIcon();
    // Sync settings dropdown + mockup theme seg
    const sel = document.getElementById('setting-theme');
    if (sel) sel.value = theme;
    if (typeof syncSettingsThemeSeg === 'function') syncSettingsThemeSeg();
}

// Apply saved theme on load
(function initSettingsTheme() {
    const saved = normalizeTheme(localStorage.getItem('k13d_theme'));
    applyTheme(saved);
})();

// ==========================================
// Trivy/Security Functions
// ==========================================
async function checkTrivyStatus() {
    const indicator = document.getElementById('trivy-status-indicator');
    const statusText = document.getElementById('trivy-status-text');
    const versionEl = document.getElementById('trivy-version');
    const pathEl = document.getElementById('trivy-path');
    const installBtn = document.getElementById('trivy-install-btn');
    const instructionsDiv = document.getElementById('trivy-instructions');

    try {
        const resp = await fetchWithAuth('/api/security/trivy/status');
        const status = await resp.json();

        if (status.installed) {
            indicator.style.background = 'var(--accent-green)';
            indicator.style.boxShadow = '0 0 8px var(--accent-green)';
            statusText.textContent = 'Installed';
            versionEl.textContent = status.version ? `Version: ${status.version}` : '';
            pathEl.textContent = status.path || '';
            installBtn.style.display = 'none';
            instructionsDiv.style.display = 'none';

            if (status.update_available) {
                versionEl.innerHTML += ` <span style="color:var(--accent-yellow);">(Update available: ${status.latest_version})</span>`;
            }
        } else {
            indicator.style.background = 'var(--accent-red)';
            indicator.style.boxShadow = '0 0 8px var(--accent-red)';
            statusText.textContent = 'Not Installed';
            versionEl.textContent = status.latest_version ? `Latest: ${status.latest_version}` : '';
            pathEl.textContent = '';
            installBtn.style.display = 'inline-block';
            instructionsDiv.style.display = 'block';
        }
    } catch (e) {
        indicator.style.background = 'var(--text-secondary)';
        statusText.textContent = 'Unknown';
        versionEl.textContent = '';
        pathEl.textContent = '';
        console.error('Failed to check Trivy status:', e);
    }
}

async function loadTrivyInstructions() {
    try {
        const resp = await fetchWithAuth('/api/security/trivy/instructions');
        const data = await resp.json();
        document.getElementById('trivy-install-commands').textContent = data.instructions || '';
    } catch (e) {
        console.error('Failed to load Trivy instructions:', e);
    }
}

async function installTrivy() {
    const btn = document.getElementById('trivy-install-btn');
    const progressDiv = document.getElementById('trivy-install-progress');
    const progressBar = document.getElementById('trivy-progress-bar');
    const progressText = document.getElementById('trivy-progress-text');

    btn.disabled = true;
    btn.textContent = 'Installing...';
    progressDiv.style.display = 'block';
    progressBar.style.width = '10%';
    progressText.textContent = 'Starting download...';

    try {
        const resp = await fetchWithAuth('/api/security/trivy/install', { method: 'POST' });
        const result = await resp.json();

        if (result.success) {
            progressBar.style.width = '100%';
            progressText.textContent = result.message;
            showToast('Trivy installed successfully', 'success');
            setTimeout(() => {
                checkTrivyStatus();
                progressDiv.style.display = 'none';
            }, 1500);
        } else {
            progressBar.style.background = 'var(--accent-red)';
            progressText.textContent = 'Error: ' + result.error;
            showToast('Failed to install Trivy: ' + result.error, 'error');
        }
    } catch (e) {
        progressBar.style.background = 'var(--accent-red)';
        progressText.textContent = 'Installation failed';
        showToast('Failed to install Trivy', 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Install Trivy';
    }
}

async function runSecurityScan() {
    const resultDiv = document.getElementById('security-scan-result');
    resultDiv.style.display = 'block';
    resultDiv.innerHTML = '<div style="color:var(--text-secondary);"><span class="loading-spinner"></span> Running full security scan...</div>';

    try {
        const resp = await fetchWithAuth('/api/security/scan', { method: 'POST' });
        const result = await resp.json();

        if (result.error) {
            resultDiv.innerHTML = `<div style="color:var(--accent-red);">Error: ${escapeHtml(result.error)}</div>`;
            return;
        }

        // Display summary
        const critical = result.image_vulns?.severity_counts?.CRITICAL || 0;
        const high = result.image_vulns?.severity_counts?.HIGH || 0;
        const podIssues = result.pod_security_issues?.length || 0;
        const rbacIssues = result.rbac_issues?.length || 0;

        resultDiv.innerHTML = `
                    <div style="padding:12px;background:var(--bg-primary);border-radius:8px;border:1px solid var(--border-color);">
                        <div style="font-weight:600;margin-bottom:8px;">Scan Complete</div>
                        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">
                            <div style="text-align:center;padding:8px;background:var(--bg-tertiary);border-radius:4px;">
                                <div style="font-size:18px;font-weight:600;color:var(--accent-red);">${critical}</div>
                                <div style="font-size:11px;color:var(--text-secondary);">Critical CVEs</div>
                            </div>
                            <div style="text-align:center;padding:8px;background:var(--bg-tertiary);border-radius:4px;">
                                <div style="font-size:18px;font-weight:600;color:var(--accent-yellow);">${high}</div>
                                <div style="font-size:11px;color:var(--text-secondary);">High CVEs</div>
                            </div>
                            <div style="text-align:center;padding:8px;background:var(--bg-tertiary);border-radius:4px;">
                                <div style="font-size:18px;font-weight:600;color:var(--accent-purple);">${podIssues}</div>
                                <div style="font-size:11px;color:var(--text-secondary);">Pod Issues</div>
                            </div>
                            <div style="text-align:center;padding:8px;background:var(--bg-tertiary);border-radius:4px;">
                                <div style="font-size:18px;font-weight:600;color:var(--accent-cyan);">${rbacIssues}</div>
                                <div style="font-size:11px;color:var(--text-secondary);">RBAC Issues</div>
                            </div>
                        </div>
                        <div style="margin-top:8px;font-size:11px;color:var(--text-secondary);">
                            Duration: ${result.duration || 'N/A'} | Score: ${(result.overall_score || 0).toFixed(1)}/100
                        </div>
                    </div>
                `;
        showToast('Security scan completed', 'success');
    } catch (e) {
        resultDiv.innerHTML = `<div style="color:var(--accent-red);">Failed to run security scan</div>`;
        showToast('Security scan failed', 'error');
    }
}

async function runQuickSecurityScan() {
    const resultDiv = document.getElementById('security-scan-result');
    resultDiv.style.display = 'block';
    resultDiv.innerHTML = '<div style="color:var(--text-secondary);"><span class="loading-spinner"></span> Running quick scan...</div>';

    try {
        const resp = await fetchWithAuth('/api/security/scan/quick', { method: 'POST' });
        const result = await resp.json();

        if (result.error) {
            resultDiv.innerHTML = `<div style="color:var(--accent-red);">Error: ${escapeHtml(result.error)}</div>`;
            return;
        }

        const podIssues = result.pod_security_issues?.length || 0;
        const rbacIssues = result.rbac_issues?.length || 0;
        const networkIssues = result.network_issues?.length || 0;

        resultDiv.innerHTML = `
                    <div style="padding:12px;background:var(--bg-primary);border-radius:8px;border:1px solid var(--border-color);">
                        <div style="font-weight:600;margin-bottom:8px;">Quick Scan Complete</div>
                        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
                            <div style="text-align:center;padding:8px;background:var(--bg-tertiary);border-radius:4px;">
                                <div style="font-size:18px;font-weight:600;color:var(--accent-purple);">${podIssues}</div>
                                <div style="font-size:11px;color:var(--text-secondary);">Pod Issues</div>
                            </div>
                            <div style="text-align:center;padding:8px;background:var(--bg-tertiary);border-radius:4px;">
                                <div style="font-size:18px;font-weight:600;color:var(--accent-cyan);">${rbacIssues}</div>
                                <div style="font-size:11px;color:var(--text-secondary);">RBAC Issues</div>
                            </div>
                            <div style="text-align:center;padding:8px;background:var(--bg-tertiary);border-radius:4px;">
                                <div style="font-size:18px;font-weight:600;color:var(--accent-yellow);">${networkIssues}</div>
                                <div style="font-size:11px;color:var(--text-secondary);">Network Issues</div>
                            </div>
                        </div>
                        <div style="margin-top:8px;font-size:11px;color:var(--text-secondary);">
                            Score: ${(result.overall_score || 0).toFixed(1)}/100
                        </div>
                    </div>
                `;
        showToast('Quick scan completed', 'success');
    } catch (e) {
        resultDiv.innerHTML = `<div style="color:var(--accent-red);">Failed to run quick scan</div>`;
        showToast('Quick scan failed', 'error');
    }
}

// LLM Connection Test Functions
// Last explicit connection test result (provider/model matched), so a fresh
// green/red state survives saveSettings and tab reloads instead of being
// replaced by a misleading "Connected" ping or an amber "Configured" state.
let lastLLMTestResult = null; // { ok, provider, model, detail, at }
const LLM_TEST_RESULT_TTL_MS = 5 * 60 * 1000;

function freshLLMTestResult(provider, model) {
    if (!lastLLMTestResult) return null;
    if (Date.now() - lastLLMTestResult.at > LLM_TEST_RESULT_TTL_MS) return null;
    if (provider && lastLLMTestResult.provider !== provider) return null;
    if (model && lastLLMTestResult.model !== model) return null;
    return lastLLMTestResult;
}

function renderLLMTestResult(result) {
    const indicator = document.getElementById('llm-status-indicator');
    const statusText = document.getElementById('llm-status-text');
    const statusDetail = document.getElementById('llm-status-detail');
    if (!indicator || !statusText || !statusDetail) return;

    if (result.ok) {
        indicator.style.background = '#10b981';
        indicator.style.boxShadow = '0 0 12px rgba(16,185,129,0.8)';
        indicator.style.animation = '';
        statusText.textContent = t('settings_connection_successful');
        statusText.style.color = 'var(--accent-green)';
        statusDetail.textContent = result.detail || '';
    } else {
        indicator.style.background = '#ef4444';
        indicator.style.boxShadow = '0 0 12px rgba(239,68,68,0.8)';
        indicator.style.animation = '';
        statusText.textContent = t('settings_connection_failed');
        statusText.style.color = 'var(--accent-red)';
        statusDetail.textContent = result.detail || '';
    }
}

async function testLLMConnection() {
    const btn = document.getElementById('ai-test-connection-btn');
    const btnText = document.getElementById('ai-test-btn-text');
    const indicator = document.getElementById('llm-status-indicator');
    const statusText = document.getElementById('llm-status-text');
    const statusDetail = document.getElementById('llm-status-detail');
    const actionStatus = document.getElementById('ai-action-status');

    const provider = document.getElementById('setting-llm-provider').value;
    const model = document.getElementById('setting-llm-model').value;
    const endpoint = document.getElementById('setting-llm-endpoint').value;
    const apiKey = document.getElementById('setting-llm-apikey').value;

    // Validate required fields
    if (!provider || !model) {
        if (actionStatus) {
            actionStatus.textContent = t('settings_provider_model_required');
            actionStatus.style.color = 'var(--accent-red)';
        }
        return;
    }

    const providerNeedsKey = !['ollama', 'bedrock', 'litellm'].includes(provider);
    const apiKeyInput = document.getElementById('setting-llm-apikey');
    const hasSavedKey = apiKeyInput && apiKeyInput.dataset.savedKey === '1';
    if (providerNeedsKey && !apiKey && !hasSavedKey) {
        if (actionStatus) {
            actionStatus.textContent = t('settings_api_key_required');
            actionStatus.style.color = 'var(--accent-red)';
        }
        return;
    }

    // Show testing state; supersede any in-flight saved-config ping
    llmStatusSeq++;
    if (btn) {
        btn.disabled = true;
        btnText.textContent = t('settings_testing_connection');
    }
    indicator.style.background = '#888';
    indicator.style.boxShadow = '0 0 8px rgba(136,136,136,0.5)';
    indicator.style.animation = 'pulse 1s infinite';
    if (statusText) {
        statusText.textContent = t('settings_testing_connection');
        statusText.style.color = 'var(--text-secondary)';
    }
    if (statusDetail) statusDetail.textContent = t('settings_please_wait');
    if (actionStatus) {
        actionStatus.textContent = t('settings_testing_connection');
        actionStatus.style.color = 'var(--text-secondary)';
    }

    const testConfig = {
        provider,
        model,
        endpoint,
        api_key: apiKey
    };

    try {
        const resp = await fetchWithAuth('/api/llm/test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(testConfig)
        });
        if (!resp.ok) {
            throw new Error(`Server error (${resp.status})`);
        }
        const status = await resp.json();

        if (status.connected) {
            const detail = `${status.provider} / ${status.model} - ${t('settings_response_time')}: ${status.response_time_ms}ms`
                + (status.warning ? ` - ${status.warning}` : '');
            lastLLMTestResult = { ok: true, provider, model, detail, at: Date.now() };
            renderLLMTestResult(lastLLMTestResult);

            if (actionStatus) {
                actionStatus.textContent = t('settings_connection_successful');
                actionStatus.style.color = 'var(--accent-green)';
            }
            showToast(`${t('settings_connection_successful')} - ${provider} / ${model}`, 'success');
        } else {
            indicator.style.background = '#ef4444';
            indicator.style.boxShadow = '0 0 12px rgba(239,68,68,0.8)';
            indicator.style.animation = '';

            let detail = status.error || 'Unknown error';
            if (status.message) detail += ' - ' + status.message;

            if (status.error === "tool calling 모델이 필요함") {
                if (statusText) {
                    statusText.textContent = provider === 'ollama'
                        ? t('settings_ollama_tools_required')
                        : t('settings_tool_calling_not_supported');
                    statusText.style.color = 'var(--accent-red)';
                }
                const extraNote = provider === 'ollama'
                    ? `<br>${escapeHtml(getOllamaToolSupportWarning(model))}`
                    : '';
                if (statusDetail) {
                    statusDetail.innerHTML = `<strong>${t('settings_tool_calling_required')}</strong><br>${escapeHtml(status.message || t('settings_tool_calling_hint'))}${extraNote}`;
                }
                detail = (statusText ? statusText.textContent : '') + ': ' + (status.message || t('settings_tool_calling_hint'));
            } else {
                if (statusText) {
                    statusText.textContent = t('settings_connection_failed');
                    statusText.style.color = 'var(--accent-red)';
                }
                if (statusDetail) statusDetail.textContent = detail;
            }
            if (actionStatus) {
                actionStatus.textContent = t('settings_connection_failed');
                actionStatus.style.color = 'var(--accent-red)';
            }
            lastLLMTestResult = { ok: false, provider, model, detail, at: Date.now() };
            showToast(t('settings_connection_failed'), 'error');
        }
    } catch (e) {
        indicator.style.background = '#ef4444';
        indicator.style.boxShadow = '0 0 12px rgba(239,68,68,0.8)';
        indicator.style.animation = '';
        if (statusText) {
            statusText.textContent = t('settings_connection_error');
            statusText.style.color = 'var(--accent-red)';
        }
        if (statusDetail) statusDetail.textContent = e.message || t('settings_connection_test_failed');
        if (actionStatus) {
            actionStatus.textContent = t('settings_connection_test_failed');
            actionStatus.style.color = 'var(--accent-red)';
        }
        lastLLMTestResult = { ok: false, provider, model, detail: e.message || t('settings_connection_test_failed'), at: Date.now() };
        showToast(t('settings_connection_test_failed'), 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btnText.textContent = t('settings_test_connection');
        }
    }
}

// Guards against an older status/ping response overwriting a newer one
// (tab re-opened, settings saved while a ping is in flight).
let llmStatusSeq = 0;

// Verifies the saved LLM config with a real (server-cached) provider round-trip
// and renders the result as connected / failed.
async function verifySavedLLMConnection(status, seq) {
    const indicator = document.getElementById('llm-status-indicator');
    const statusText = document.getElementById('llm-status-text');
    const statusDetail = document.getElementById('llm-status-detail');
    if (!indicator || !statusText || !statusDetail) return;

    indicator.style.background = '#888';
    indicator.style.boxShadow = '0 0 8px rgba(136,136,136,0.5)';
    indicator.style.animation = 'pulse 1s infinite';
    statusText.textContent = t('settings_checking_connection');
    statusText.style.color = 'var(--text-secondary)';
    statusDetail.textContent = `${status.provider} / ${status.model}`;

    let ok = false;
    let detail = '';
    try {
        const resp = await fetchWithAuth('/api/ai/ping');
        const data = await resp.json().catch(() => null);
        ok = resp.ok && data && data.status === 'ok';
        detail = (data && (data.detail || data.message)) || (resp.ok ? '' : `Server error (${resp.status})`);
    } catch (e) {
        detail = e.message || t('settings_connection_test_failed');
    }
    if (seq !== llmStatusSeq) return;

    renderLLMTestResult({
        ok,
        detail: ok
            ? `${status.provider} / ${status.model}`
            : `${status.provider} / ${status.model} - ${detail || t('settings_connection_failed')}`,
    });
}

async function loadLLMProvidersState(options = {}) {
    try {
        const resp = await fetchWithAuth('/api/settings/llm/providers', { silentErrors: true });
        if (!resp.ok) return false;
        const data = await resp.json();
        llmProvidersState.active = data.active || {};
        llmProvidersState.byProvider = {};
        (data.providers || []).forEach(item => {
            if (item && item.provider) {
                llmProvidersState.byProvider[item.provider] = item;
            }
        });
        llmProvidersState.loaded = true;

        const providerSelect = document.getElementById('setting-llm-provider');
        const targetProvider = options.selectProvider
            || (llmProvidersState.active && llmProvidersState.active.provider)
            || (providerSelect && providerSelect.value)
            || 'upstage';
        if (providerSelect) {
            providerSelect.value = targetProvider;
        }
        renderActiveLLMBar();
        renderSettingsProviderGrid();
        populateFormForProvider(targetProvider);
        return true;
    } catch (e) {
        console.error('Failed to load per-provider LLM settings:', e);
        return false;
    }
}

// Load saved LLM settings into the form when the AI settings tab is opened
async function loadLLMSettingsIntoForm() {
    const ok = await loadLLMProvidersState();
    if (ok) return;
    try {
        const resp = await fetchWithAuth('/api/settings');
        if (!resp.ok) return;
        const data = await resp.json();
        const llm = data.llm;
        if (!llm) return;

        const providerSelect = document.getElementById('setting-llm-provider');
        if (providerSelect && llm.provider) {
            providerSelect.value = llm.provider;
        }
        llmProvidersState.active = {
            provider: llm.provider || '',
            model: llm.model || '',
            endpoint: llm.endpoint || '',
            has_api_key: !!llm.has_api_key,
            ready: false
        };
        if (llm.provider) {
            llmProvidersState.byProvider[llm.provider] = {
                provider: llm.provider,
                model: llm.model || '',
                endpoint: llm.endpoint || '',
                has_api_key: !!llm.has_api_key,
                reasoning_effort: llm.reasoning_effort || '',
                configured: !!(llm.model && (llm.has_api_key || ['ollama', 'bedrock', 'litellm'].includes(llm.provider))),
                is_active: true
            };
        }
        renderActiveLLMBar();
        renderSettingsProviderGrid();
        populateFormForProvider(llm.provider || 'upstage');
    } catch (e) {
        console.error('Failed to load LLM settings into form:', e);
    }
}

async function loadLLMStatus() {
    const seq = ++llmStatusSeq;
    try {
        const resp = await fetchWithAuth('/api/llm/status');
        const status = await resp.json();
        if (seq !== llmStatusSeq) return;

        // A recent explicit connection test (same provider/model) is the most
        // trustworthy signal — keep it visible instead of downgrading to amber.
        const freshTest = freshLLMTestResult(status.provider, status.model);
        if (freshTest) {
            renderLLMTestResult(freshTest);
            return;
        }

        const indicator = document.getElementById('llm-status-indicator');
        const statusText = document.getElementById('llm-status-text');
        const statusDetail = document.getElementById('llm-status-detail');

        indicator.style.animation = '';
        if (status.configured && status.ready) {
            await verifySavedLLMConnection(status, seq);
        } else if (status.provider && status.model) {
            // Saved configuration exists (provider + model) but AI client may
            // not be initialized on the server yet. Attempt a real connection
            // test so the status reflects the actual provider state.
            await verifySavedLLMConnection(status, seq);
        } else if (!status.configured) {
            indicator.style.background = '#888';
            indicator.style.boxShadow = '0 0 8px rgba(136,136,136,0.5)';
            statusText.textContent = t('settings_llm_not_configured');
            statusText.style.color = 'var(--text-secondary)';
            statusDetail.textContent = t('settings_configure_below');
        } else {
            indicator.style.background = '#888';
            indicator.style.boxShadow = '0 0 8px rgba(136,136,136,0.5)';
            statusText.textContent = t('settings_llm_config_incomplete');
            statusText.style.color = 'var(--text-secondary)';
            const missing = [];
            const providerNeedsAPIKey = !['ollama', 'bedrock', 'litellm'].includes(status.provider);
            if (providerNeedsAPIKey && !status.has_api_key) missing.push('API key');
            if (!status.endpoint && !status.default_endpoint) missing.push('endpoint');
            statusDetail.textContent = missing.length > 0
                ? t('settings_missing_prefix') + missing.join(', ')
                : t('settings_check_configuration');
        }
    } catch (e) {
        console.error('Failed to load LLM status:', e);
    }
}

function updateEndpointPlaceholder(setDefaults = true) {
    const provider = document.getElementById('setting-llm-provider').value;
    const endpointInput = document.getElementById('setting-llm-endpoint');
    const hint = document.getElementById('endpoint-hint');

    const defaults = {
        'upstage': { placeholder: 'https://api.upstage.ai/v1', hint: '(Default: Upstage Solar API)', model: 'solar-pro2', apiKeyHint: 'up_...' },
        'openai': { placeholder: 'https://api.openai.com/v1', hint: '(Default: OpenAI API)', model: 'gpt-4o', apiKeyHint: 'sk-...' },
        'openrouter': { placeholder: 'https://openrouter.ai/api/v1', hint: '(Default: OpenRouter API)', model: 'anthropic/claude-3.5-sonnet', apiKeyHint: 'sk-or-...' },
        'litellm': { placeholder: 'http://localhost:4000', hint: '(Default: LiteLLM proxy)', model: 'gpt-4o-mini', apiKeyHint: 'master key (optional)' },
        'ollama': { placeholder: 'http://localhost:11434', hint: '(Required for Ollama)', model: 'gpt-oss:20b', apiKeyHint: '' },
        'gemini': { placeholder: 'https://generativelanguage.googleapis.com/v1beta', hint: '(Default: Gemini API)', model: 'gemini-2.5-flash', apiKeyHint: 'AIza...' },
        'anthropic': { placeholder: 'https://api.anthropic.com', hint: '(Default: Anthropic API)', model: 'claude-sonnet-4-6', apiKeyHint: 'sk-ant-...' },
        'bedrock': { placeholder: '', hint: '(Uses AWS credentials)', model: '', apiKeyHint: '' },
        'azopenai': { placeholder: 'https://your-resource.openai.azure.com', hint: '(Azure resource endpoint required)', model: '', apiKeyHint: '' }
    };

    const config = defaults[provider] || { placeholder: '', hint: '', model: '', apiKeyHint: '' };
    endpointInput.placeholder = config.placeholder;
    if (hint) hint.textContent = config.hint;

    // Update model placeholder; only overwrite value when user switches provider
    const modelInput = document.getElementById('setting-llm-model');
    if (modelInput) {
        modelInput.placeholder = config.model || '';
        if (setDefaults && config.model) {
            modelInput.value = config.model;
        }
    }

    // Only overwrite endpoint value when user switches provider
    if (setDefaults && config.placeholder) {
        endpointInput.value = config.placeholder;
    }

    // Update API key placeholder
    const apiKeyInput = document.getElementById('setting-llm-apikey');
    if (apiKeyInput) {
        if (!apiKeyInput.value && apiKeyInput.dataset.savedKey === '1') {
            apiKeyInput.placeholder = '•••••••• (saved)';
        } else if (config.apiKeyHint) {
            apiKeyInput.placeholder = config.apiKeyHint;
        }
    }

    // Update API key link based on provider
    const linkContainer = document.getElementById('ai-apikey-link-container');
    if (linkContainer) {
        linkContainer.innerHTML = '';

        const links = {
            'upstage': { url: 'https://console.upstage.ai/api-keys', textKey: 'settings_api_key_link_upstage' },
            'openai': { url: 'https://platform.openai.com/api-keys', textKey: 'settings_api_key_link_openai' },
            'openrouter': { url: 'https://openrouter.ai/keys', textKey: 'settings_api_key_link_openrouter' },
            'anthropic': { url: 'https://console.anthropic.com/settings/keys', textKey: 'settings_api_key_link_anthropic' },
            'gemini': { url: 'https://aistudio.google.com/app/apikey', textKey: 'settings_api_key_link_gemini' },
            'bedrock': { url: 'https://us-east-1.console.aws.amazon.com/bedrock/home', textKey: 'settings_api_key_link_bedrock' },
            'azopenai': { url: 'https://portal.azure.com/#view/Microsoft_Azure_OpenAI/OpenAIMenuBlade', textKey: 'settings_api_key_link_azopenai' },
            'litellm': { url: 'https://docs.litellm.ai/docs/proxy/quick_start', textKey: 'settings_api_key_link_litellm' }
        };

        if (links[provider]) {
            const link = document.createElement('a');
            link.href = links[provider].url;
            link.target = '_blank';
            link.style.cssText = 'font-size:11px;color:var(--accent-blue);margin-left:4px;';
            link.textContent = t(links[provider].textKey);
            linkContainer.appendChild(link);
        }
    }

    // Update reasoning effort UI visibility (only for Solar)
    updateReasoningEffortUI();

    // Always show "Fetch Models" button; backend handles provider-specific logic.
    const fetchBtn = document.getElementById('fetch-models-btn');
    if (fetchBtn) {
        fetchBtn.style.display = 'inline';
    }
    // Hide model select and clear when switching providers
    const modelSelect2 = document.getElementById('setting-llm-model-select');
    if (modelSelect2) {
        modelSelect2.style.display = 'none';
        modelSelect2.innerHTML = '';
    }

    updateLLMToolSupportWarning();
}

function getOllamaToolSupportWarning(model) {
    const trimmed = (model || '').trim();
    const subject = trimmed
        ? `Ollama model "${trimmed}"`
        : 'This Ollama model';

    return `${subject} must support tools/function calling. Text-only models may connect, but the k13d AI Assistant will not work correctly. Recommended: gpt-oss:20b or another Ollama model whose card explicitly lists tools support.`;
}

function updateOllamaToolSupportWarning(targetId, provider, model) {
    const notice = document.getElementById(targetId);
    if (!notice) return;

    const show = provider === 'ollama';
    notice.style.display = show ? 'block' : 'none';
    notice.textContent = show ? getOllamaToolSupportWarning(model) : '';
}

function updateLLMToolSupportWarning() {
    updateOllamaToolSupportWarning(
        'llm-tool-support-warning',
        document.getElementById('setting-llm-provider')?.value,
        document.getElementById('setting-llm-model')?.value
    );
}

async function fetchAvailableModels(options = {}) {
    const overwrite = options.overwrite !== false;
    const provider = document.getElementById('setting-llm-provider').value;
    const apiKey = document.getElementById('setting-llm-apikey').value;
    const endpoint = document.getElementById('setting-llm-endpoint').value;
    const status = document.getElementById('fetch-models-status');
    const modelSelect = document.getElementById('setting-llm-model-select');
    const modelInput = document.getElementById('setting-llm-model');
    const btn = document.getElementById('fetch-models-btn');

    // Validate: need API key for providers that require it
    const providerNeedsKey = !['ollama', 'bedrock', 'litellm'].includes(provider);
    const apiKeyInput = document.getElementById('setting-llm-apikey');
    const hasSavedKey = apiKeyInput && apiKeyInput.dataset.savedKey === '1';
    if (providerNeedsKey && !apiKey && !hasSavedKey) {
        if (status) {
            status.textContent = t('settings_api_key_required');
            status.style.color = 'var(--accent-red)';
        }
        return;
    }

    // Gemini API keys start with "AIza" — warn if format looks wrong
    if (provider === 'gemini' && apiKey && !apiKey.startsWith('AIza')) {
        if (status) {
            status.textContent = t('settings_gemini_key_format');
            status.style.color = 'var(--accent-yellow)';
        }
    }

    btn.disabled = true;
    if (status) {
        status.textContent = t('settings_fetching_models');
        status.style.color = 'var(--text-secondary)';
    }

    try {
        const resp = await fetchWithAuth('/api/llm/available-models', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider, api_key: apiKey, endpoint })
        });
        if (!resp.ok) {
            if (status) {
                let msg = `${t('settings_failed_fetch')} (${resp.status})`;
                if (resp.status === 401) msg = t('settings_invalid_api_key');
                else if (resp.status === 403) msg = t('settings_api_key_forbidden');
                status.textContent = msg;
                status.style.color = 'var(--accent-red)';
            }
            return;
        }
        const data = await resp.json();

        if (data.error) {
            if (status) {
                let msg = data.error;
                // Surface status code hints from backend
                if (data.status === 401) msg = t('settings_invalid_api_key');
                else if (data.status === 403) msg = t('settings_api_key_forbidden');
                status.textContent = msg;
                status.style.color = 'var(--accent-red)';
            }
            return;
        }

        const models = data.models || [];
        if (models.length === 0) {
            if (status) {
                status.textContent = t('settings_no_models');
                status.style.color = 'var(--accent-yellow)';
            }
            return;
        }

        // Cache fetched models per provider and populate select box
        llmProvidersState.fetchedModelsByProvider[provider] = models;
        const currentModel = modelInput.value;
        const sortedModels = [...models].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
        modelSelect.innerHTML = sortedModels.map(m => {
            const escaped = escapeHtml(m);
            const selected = m === currentModel ? ' selected' : '';
            return `<option value="${escaped}"${selected}>${escaped}</option>`;
        }).join('');
        modelSelect.style.display = 'block';

        if (models.includes(currentModel)) {
            modelSelect.value = currentModel;
        } else if (!currentModel || overwrite) {
            modelSelect.value = models[0];
            modelInput.value = models[0];
            updateLLMToolSupportWarning();
        } else {
            const escaped = escapeHtml(currentModel);
            modelSelect.insertAdjacentHTML('beforeend', `<option value="${escaped}" selected>${escaped}</option>`);
            modelSelect.value = currentModel;
        }

        if (status) {
            status.textContent = t('settings_models_available').replace('{n}', models.length);
            status.style.color = 'var(--accent-green)';
        }
    } catch (e) {
        if (status) {
            status.textContent = t('settings_failed_fetch');
            status.style.color = 'var(--accent-red)';
        }
    } finally {
        btn.disabled = false;
    }
}

// Debounced auto-fetch of the model list when the user enters an API key
let llmAutoFetchTimer = null;
function onLLMAutoFetchModels() {
    clearTimeout(llmAutoFetchTimer);
    llmAutoFetchTimer = setTimeout(() => {
        const provider = document.getElementById('setting-llm-provider')?.value;
        if (!provider || ['bedrock', 'azopenai'].includes(provider)) return;
        const apiKeyInput = document.getElementById('setting-llm-apikey');
        const apiKey = apiKeyInput?.value || '';
        const hasKey = apiKey
            || (apiKeyInput && apiKeyInput.dataset.savedKey === '1')
            || ['ollama', 'litellm'].includes(provider);
        if (!hasKey) return;
        // For Gemini, only auto-fetch once the key looks valid (starts with "AIza")
        if (provider === 'gemini' && apiKey && !apiKey.startsWith('AIza')) return;
        fetchAvailableModels({ overwrite: false });
    }, 700);
}

// MCP Management Functions
// MCP Management Functions
let mcpCache = [];
let editingMCPServerName = null;

async function loadMCPServers() {
    try {
        const resp = await fetchWithAuth('/api/mcp/servers');
        const data = await resp.json();
        const container = document.getElementById('mcp-servers-list');
        mcpCache = data.servers || [];

        if (mcpCache.length === 0) {
            container.innerHTML = '<p style="color:var(--text-secondary);">No MCP servers configured.</p>';
            return;
        }

        container.innerHTML = mcpCache.map(s => {
            const argsStr = s.args ? s.args.join(', ') : '';
            return `
                    <div class="settings-row" style="background:var(--bg-primary);padding:12px;border-radius:8px;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;">
                        <div style="flex:1;">
                            <div style="font-weight:bold;display:flex;align-items:center;gap:8px;">
                                <span>${escapeHtml(s.name)}</span>
                                ${s.connected ? '<span style="background:var(--accent-green);color:var(--bg-primary);padding:2px 8px;border-radius:4px;font-size:10px;">CONNECTED</span>' : s.enabled ? '<span style="background:var(--accent-yellow);color:var(--bg-primary);padding:2px 8px;border-radius:4px;font-size:10px;">DISCONNECTED</span>' : '<span style="background:var(--bg-tertiary);padding:2px 8px;border-radius:4px;font-size:10px;">DISABLED</span>'}
                            </div>
                            ${s.description ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${escapeHtml(s.description)}</div>` : ''}
                        </div>
                        <div style="display:flex;gap:4px;align-items:center;">
                            ${s.enabled ? `<button class="btn btn-secondary" onclick="toggleMCPServer('${escapeHtml(s.name)}', 'disable')" style="padding:4px 12px;font-size:12px;">Disable</button>` : `<button class="btn btn-secondary" onclick="toggleMCPServer('${escapeHtml(s.name)}', 'enable')" style="padding:4px 12px;font-size:12px;">Enable</button>`}
                            ${s.enabled ? `<button class="btn btn-secondary" onclick="toggleMCPServer('${escapeHtml(s.name)}', 'reconnect')" style="padding:4px 12px;font-size:12px;">Reconnect</button>` : ''}
                            <button class="btn btn-icon" onclick="editMCPServer('${escapeHtml(s.name)}')" title="Edit MCP Server" style="color:var(--text-secondary);cursor:pointer;margin-left:4px;">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-pencil"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
                            </button>
                            <button class="btn btn-icon" onclick="deleteMCPServer('${escapeHtml(s.name)}')" title="Delete MCP Server" style="color:var(--accent-red);cursor:pointer;">
                                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-trash-2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
                            </button>
                        </div>
                    </div>
                `;
        }).join('');
    } catch (e) {
        console.error('Failed to load MCP servers:', e);
    }
}

function showAddMCPForm() {
    editingMCPServerName = null;
    document.getElementById('add-mcp-form-header').textContent = 'Add MCP Server';
    document.getElementById('add-mcp-form-btn').textContent = 'Add Server';

    // Clear form
    document.getElementById('new-mcp-name').value = '';
    document.getElementById('new-mcp-command').value = '';
    document.getElementById('new-mcp-args').value = '';
    document.getElementById('new-mcp-description').value = '';
    document.getElementById('new-mcp-enabled').checked = true;

    document.getElementById('add-mcp-form').style.display = 'block';
    
    // Hide edit form if shown (though we're moving to single form)
    const editForm = document.getElementById('edit-mcp-form');
    if (editForm) editForm.style.display = 'none';
}

function editMCPServer(name) {
    const server = mcpCache.find(s => s.name === name);
    if (!server) return;

    editingMCPServerName = name;
    
    const header = document.getElementById('add-mcp-form-header');
    const btn = document.getElementById('add-mcp-form-btn');
    if (header) header.textContent = 'Edit MCP Server';
    if (btn) btn.textContent = 'Update Server';

    // Populate the add-mcp-form (reusing it)
    document.getElementById('new-mcp-name').value = server.name;
    document.getElementById('new-mcp-command').value = server.command;
    document.getElementById('new-mcp-args').value = server.args ? server.args.join(', ') : '';
    document.getElementById('new-mcp-description').value = server.description || '';
    document.getElementById('new-mcp-enabled').checked = server.enabled !== false;

    document.getElementById('add-mcp-form').style.display = 'block';
    document.getElementById('add-mcp-form').scrollIntoView({ behavior: 'smooth' });
}

function showEditMCPForm(name, command, args, description) {
    // Legacy support for any direct calls, just route to editMCPServer
    editMCPServer(name);
}

function hideEditMCPForm() {
    // This function is now deprecated as add/edit are consolidated
    // but keeping it to avoid breaking external calls if any.
    // The add-mcp-form is hidden by hideAddMCPForm.
}

async function updateMCPServer() {
    // This function is now deprecated as add/edit are consolidated into addMCPServer
    // The logic has been moved to addMCPServer.
}

async function loadMCPTools() {
    try {
        const resp = await fetchWithAuth('/api/mcp/tools');
        const data = await resp.json();
        const container = document.getElementById('mcp-tools-list');

        let html = '';

        if (data.builtin_tools && data.builtin_tools.length > 0) {
            html += '<div style="margin-bottom:12px;"><strong>Built-in Tools:</strong></div>';
            html += data.builtin_tools.map(t => `
                        <div style="background:var(--bg-primary);padding:8px 12px;border-radius:4px;margin-bottom:4px;font-size:12px;">
                            <span style="color:var(--accent-blue);">${t.name}</span>
                            <span style="color:var(--text-secondary);margin-left:8px;">${t.description || ''}</span>
                        </div>
                    `).join('');
        }

        if (data.mcp_tools && data.mcp_tools.length > 0) {
            html += '<div style="margin:12px 0;"><strong>MCP Tools:</strong></div>';
            html += data.mcp_tools.map(t => `
                        <div style="background:var(--bg-primary);padding:8px 12px;border-radius:4px;margin-bottom:4px;font-size:12px;">
                            <span style="color:var(--accent-purple);">${t.name}</span>
                            <span style="color:var(--text-secondary);margin-left:8px;">${t.description || ''}</span>
                            <span style="color:var(--accent-cyan);margin-left:8px;font-size:10px;">[${t.server}]</span>
                        </div>
                    `).join('');
        }

        if (!html) {
            html = '<p style="color:var(--text-secondary);">No tools available.</p>';
        }

        container.innerHTML = html;
    } catch (e) {
        console.error('Failed to load MCP tools:', e);
    }
}

async function toggleMCPServer(name, action) {
    try {
        await fetchWithAuth('/api/mcp/servers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, action })
        });
        loadMCPServers();
        loadMCPTools();
    } catch (e) {
        alert('Failed to ' + action + ' MCP server: ' + e.message);
    }
}

async function deleteMCPServer(name) {
    if (!confirm('Delete MCP server "' + name + '"?')) return;
    try {
        await fetchWithAuth('/api/mcp/servers?name=' + encodeURIComponent(name), {
            method: 'DELETE'
        });
        loadMCPServers();
        loadMCPTools();
    } catch (e) {
        alert('Failed to delete MCP server: ' + e.message);
    }
}

// showAddMCPForm is now the unified form for add/edit
// function showAddMCPForm() { ... } (defined above)

function hideAddMCPForm() {
    document.getElementById('add-mcp-form').style.display = 'none';
    // Clear form
    document.getElementById('new-mcp-name').value = '';
    document.getElementById('new-mcp-command').value = '';
    document.getElementById('new-mcp-args').value = '';
    document.getElementById('new-mcp-description').value = '';
    document.getElementById('new-mcp-enabled').checked = true;
    editingMCPServerName = null; // Reset editing state
}

async function addMCPServer() {
    const server = {
        name: document.getElementById('new-mcp-name').value.trim(),
        command: document.getElementById('new-mcp-command').value.trim(),
        args: document.getElementById('new-mcp-args').value.split(',').map(a => a.trim()).filter(a => a),
        description: document.getElementById('new-mcp-description').value.trim(),
        enabled: document.getElementById('new-mcp-enabled').checked
    };

    if (!server.name || !server.command) {
        showToast('Name and command are required', 'error');
        return;
    }

    // If editing, use the update (PUT) endpoint
    if (editingMCPServerName) {
        try {
            const resp = await fetchWithAuth('/api/mcp/servers', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: editingMCPServerName,
                    action: 'update',
                    new_name: server.name,
                    command: server.command,
                    args: server.args,
                    description: server.description
                })
            });

            if (!resp.ok) {
                const data = await resp.json().catch(() => ({}));
                showToast(data.error || 'Failed to update MCP server', 'error');
                return;
            }

            hideAddMCPForm();
            loadMCPServers();
            showToast('Updated MCP server: ' + server.name, 'success');
            return;
        } catch (e) {
            showToast('Failed to update MCP server: ' + e.message, 'error');
            return;
        }
    }

    try {
        const resp = await fetchWithAuth('/api/mcp/servers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(server)
        });
        const data = await resp.json();
        hideAddMCPForm();
        loadMCPServers();
        loadMCPTools();
        if (data.warning) {
            alert(data.warning);
        }
    } catch (e) {
        alert('Failed to add MCP server: ' + e.message);
    }
}

// === Feature Permissions ===
let userPermissions = {};

async function loadUserPermissions() {
    try {
        const resp = await fetchWithAuth('/api/auth/permissions');
        if (resp.ok) {
            const data = await resp.json();
            userPermissions = data.features || {};
            applyFeaturePermissions();
        }
    } catch (e) {
        console.warn('Failed to load permissions:', e);
    }
}

function hasFeature(name) {
    if (!userPermissions || Object.keys(userPermissions).length === 0) return true;
    return userPermissions[name] === true;
}

function applyFeaturePermissions() {
    const featureMap = {
        'topology': 'topology',
        'reports': 'reports',
        'helm': 'helm',
        'security': 'security_scanning',
    };
    document.querySelectorAll('.sidebar-item[data-view]').forEach(item => {
        const view = item.getAttribute('data-view');
        const feature = featureMap[view];
        if (feature && !hasFeature(feature)) {
            item.style.display = 'none';
        }
    });
}

// === Roles Management ===
async function loadRoles() {
    try {
        const resp = await fetchWithAuth('/api/roles');
        if (!resp.ok) return;
        const roles = await resp.json();
        const container = document.getElementById('roles-list-container');
        if (!container) return;

        let html = '<table class="data-table" style="width:100%;"><thead><tr><th>Role</th><th>Type</th><th>Features</th><th>Actions</th></tr></thead><tbody>';
        for (const role of roles) {
            const type = role.is_custom ? '<span style="color:var(--accent-color);">Custom</span>' : 'Built-in';
            const featureCount = role.allowed_features ? (role.allowed_features.includes('*') ? 'All' : role.allowed_features.length) : 0;
            const actions = role.is_custom ? `<button class="btn btn-sm" onclick="editRole('${escapeHtml(role.name)}')">Edit</button> <button class="btn btn-sm btn-danger" onclick="deleteRole('${escapeHtml(role.name)}')">Delete</button>` : '<span style="color:var(--text-secondary);">Protected</span>';
            html += `<tr><td><strong>${escapeHtml(role.name)}</strong></td><td>${type}</td><td>${featureCount}</td><td>${actions}</td></tr>`;
        }
        html += '</tbody></table>';
        container.innerHTML = html;
    } catch (e) {
        console.error('Failed to load roles:', e);
    }
}

function closeRoleModal() {
    document.getElementById('role-editor-modal')?.remove();
}

function buildRoleFeatureCheckboxes(selectedFeatures = []) {
    const allFeatures = ['dashboard', 'topology', 'reports', 'metrics', 'helm', 'terminal', 'rbac_viewer', 'network_policy', 'event_timeline', 'ai_assistant', 'security_scanning', 'audit_logs', 'settings_general', 'settings_ai', 'settings_metrics', 'settings_mcp', 'settings_notifications'];
    const selectAll = selectedFeatures.includes('*');
    return allFeatures.map(f => {
        const checked = selectAll || selectedFeatures.includes(f) ? 'checked' : '';
        return `<label style="display:block;margin:4px 0;"><input type="checkbox" value="${f}" ${checked}> ${f.replace(/_/g, ' ')}</label>`;
    }).join('');
}

function showRoleModal(options = {}) {
    const {
        title = 'Create Custom Role',
        name = '',
        description = '',
        selectedFeatures = [],
        submitLabel = 'Create',
        submitAction = "createRole()"
    } = options;

    closeRoleModal();

    const modal = document.createElement('div');
    modal.id = 'role-editor-modal';
    modal.className = 'modal-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `<div class="modal" style="max-width:500px;">
                <div class="modal-header">
                    <h2>${escapeHtml(title)}</h2>
                    <button class="modal-close" onclick="closeRoleModal()" aria-label="Close">&times;</button>
                </div>
                <div class="modal-body" style="max-height:60vh;overflow-y:auto;">
                    <div class="form-group"><label>Role Name</label><input type="text" id="new-role-name" class="form-control" placeholder="e.g., developer" value="${escapeHtml(name)}" ${name ? 'readonly' : ''}></div>
                    <div class="form-group"><label>Description</label><input type="text" id="new-role-desc" class="form-control" placeholder="e.g., Developer with limited access" value="${escapeHtml(description)}"></div>
                    <div class="form-group"><label>Allowed Features</label><div id="new-role-features" style="max-height:300px;overflow-y:auto;border:1px solid var(--border-color);padding:8px;border-radius:4px;">${buildRoleFeatureCheckboxes(selectedFeatures)}</div></div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="closeRoleModal()">Cancel</button>
                    <button class="btn btn-primary" onclick="${submitAction}">${escapeHtml(submitLabel)}</button>
                </div>
            </div>`;
    document.body.appendChild(modal);
    modal.classList.add('active');
}

async function showCreateRoleModal() {
    showRoleModal({
        title: 'Create Custom Role',
        selectedFeatures: ['dashboard', 'topology', 'reports', 'metrics', 'helm', 'terminal', 'rbac_viewer', 'network_policy', 'event_timeline', 'ai_assistant', 'security_scanning', 'audit_logs', 'settings_general', 'settings_ai', 'settings_metrics', 'settings_mcp', 'settings_notifications'],
        submitLabel: 'Create',
        submitAction: 'createRole()'
    });
}

async function createRole() {
    const name = document.getElementById('new-role-name').value.trim();
    const desc = document.getElementById('new-role-desc').value.trim();
    if (!name) { showToast('Role name is required', 'error'); return; }

    const features = [];
    document.querySelectorAll('#new-role-features input:checked').forEach(cb => features.push(cb.value));

    try {
        const resp = await fetchWithAuth('/api/roles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, description: desc, allowed_features: features, is_custom: true })
        });
        if (resp.ok) {
            showToast('Role created successfully');
            closeRoleModal();
            loadRoles();
        } else {
            const err = await resp.text();
            showToast(err, 'error');
        }
    } catch (e) {
        showToast('Failed to create role', 'error');
    }
}

async function editRole(name) {
    try {
        const resp = await fetchWithAuth('/api/roles/' + encodeURIComponent(name));
        if (!resp.ok) {
            showToast('Failed to load role', 'error');
            return;
        }
        const role = await resp.json();
        showRoleModal({
            title: `Edit Role: ${name}`,
            name,
            description: role.description || '',
            selectedFeatures: role.allowed_features || [],
            submitLabel: 'Save',
            submitAction: `updateRole(${JSON.stringify(name)})`
        });
    } catch (e) {
        showToast('Failed to load role', 'error');
    }
}

async function updateRole(name) {
    const desc = document.getElementById('new-role-desc').value.trim();
    const features = [];
    document.querySelectorAll('#new-role-features input:checked').forEach(cb => features.push(cb.value));

    try {
        const resp = await fetchWithAuth('/api/roles/' + encodeURIComponent(name), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ description: desc, allowed_features: features, is_custom: true })
        });
        if (resp.ok) {
            showToast('Role updated successfully');
            closeRoleModal();
            loadRoles();
        } else {
            showToast(await resp.text(), 'error');
        }
    } catch (e) {
        showToast('Failed to update role', 'error');
    }
}

async function deleteRole(name) {
    if (!confirm(`Delete role "${name}"?`)) return;
    try {
        const resp = await fetchWithAuth(`/api/roles/${name}`, { method: 'DELETE' });
        if (resp.ok) {
            showToast('Role deleted');
            loadRoles();
        } else {
            showToast(await resp.text(), 'error');
        }
    } catch (e) {
        showToast('Failed to delete role', 'error');
    }
}

// === Tool Approval Settings ===
async function loadToolApprovalSettings() {
    try {
        const resp = await fetchWithAuth('/api/settings/tool-approval');
        if (!resp.ok) return;
        const policy = await resp.json();

        const setToggle = (id, active) => {
            const el = document.getElementById(id);
            if (el) el.classList.toggle('active', active);
        };
        setToggle('ta-auto-approve-ro', policy.auto_approve_read_only === true);
        setToggle('ta-require-write', policy.require_approval_for_write !== false);
        setToggle('ta-block-dangerous', policy.block_dangerous === true);
        setToggle('ta-require-unknown', policy.require_approval_for_unknown !== false);

        const timeout = document.getElementById('ta-timeout');
        if (timeout) timeout.value = policy.approval_timeout_seconds || 60;

        const patterns = document.getElementById('ta-blocked-patterns');
        if (patterns) patterns.value = (policy.blocked_patterns || []).join('\n');
    } catch (e) {
        console.error('Failed to load tool approval settings:', e);
    }
}

function toggleToolApproval(el) {
    el.classList.toggle('active');
    autoSaveToolApprovalSettings();
}

async function saveToolApprovalSettings() {
    const policy = {
        auto_approve_read_only: document.getElementById('ta-auto-approve-ro')?.classList.contains('active') ?? false,
        require_approval_for_write: document.getElementById('ta-require-write')?.classList.contains('active') ?? true,
        block_dangerous: document.getElementById('ta-block-dangerous')?.classList.contains('active') ?? false,
        require_approval_for_unknown: document.getElementById('ta-require-unknown')?.classList.contains('active') ?? true,
        approval_timeout_seconds: parseInt(document.getElementById('ta-timeout')?.value) || 60,
        blocked_patterns: (document.getElementById('ta-blocked-patterns')?.value || '').split('\n').filter(l => l.trim()),
    };
    try {
        const resp = await fetchWithAuth('/api/settings/tool-approval', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(policy)
        });
        if (resp.ok) showToast('Tool approval settings saved');
        else showToast('Failed to save settings', 'error');
    } catch (e) {
        showToast('Failed to save settings', 'error');
    }
}

// === Agent Settings ===
async function loadAgentSettings() {
    try {
        const resp = await fetchWithAuth('/api/settings/agent');
        if (!resp.ok) return;
        const data = await resp.json();

        const maxIter = document.getElementById('agent-max-iterations');
        if (maxIter) { maxIter.value = data.max_iterations || 10; document.getElementById('agent-max-iter-val').textContent = maxIter.value; }

        const effort = document.getElementById('agent-reasoning-effort');
        if (effort) effort.value = data.reasoning_effort || 'medium';

        const temp = document.getElementById('agent-temperature');
        if (temp) { temp.value = Math.round((data.temperature || 0.7) * 100); document.getElementById('agent-temp-val').textContent = (temp.value / 100).toFixed(1); }

        const tokens = document.getElementById('agent-max-tokens');
        if (tokens) tokens.value = data.max_tokens || 4096;
    } catch (e) {
        console.error('Failed to load agent settings:', e);
    }
}

async function saveAgentSettings() {
    const settings = {
        max_iterations: parseInt(document.getElementById('agent-max-iterations')?.value) || 10,
        reasoning_effort: document.getElementById('agent-reasoning-effort')?.value || 'medium',
        temperature: parseInt(document.getElementById('agent-temperature')?.value || '70') / 100,
        max_tokens: parseInt(document.getElementById('agent-max-tokens')?.value) || 4096,
    };
    try {
        const resp = await fetchWithAuth('/api/settings/agent', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings)
        });
        if (resp.ok) {
            showToast('Agent settings saved');
        } else {
            const errData = await resp.json().catch(() => ({}));
            const errMsg = errData.message || errData.error || `Failed to save settings (${resp.status})`;
            showToast(errMsg, 'error');
        }
    } catch (e) {
        showToast('Failed to save settings', 'error');
    }
}

// Admin User Management Functions
async function loadAdminUsers() {
    try {
        const resp = await fetchWithAuth('/api/admin/users');
        if (!resp.ok) {
            if (resp.status === 403) {
                document.getElementById('admin-users-list').innerHTML = '<p style="color:var(--accent-red);">Access denied. Admin role required.</p>';
                return;
            }
            throw new Error('Failed to load users');
        }
        const data = await resp.json();
        const container = document.getElementById('admin-users-list');

        if (!data.users || data.users.length === 0) {
            container.innerHTML = '<p style="color:var(--text-secondary);">No users found.</p>';
            return;
        }

        container.innerHTML = data.users.map(u => {
            const isMe = currentUser && currentUser.username === u.username;
            return `
                    <div class="settings-row" style="background:var(--bg-primary);padding:12px;border-radius:8px;margin-bottom:8px;">
                        <div style="flex:1;">
                            <div style="font-weight:bold;display:flex;align-items:center;gap:8px;">
                                ${escapeHtml(u.username)}
                                <span style="background:${u.role === 'admin' ? 'var(--accent-red)' : u.role === 'user' ? 'var(--accent-blue)' : 'var(--bg-tertiary)'};color:${u.role === 'admin' || u.role === 'user' ? '#fff' : 'var(--text-primary)'};padding:2px 8px;border-radius:4px;font-size:10px;text-transform:uppercase;">${u.role}</span>
                                <span style="background:var(--bg-tertiary);padding:2px 8px;border-radius:4px;font-size:10px;">${u.source || 'local'}</span>
                                ${isMe ? '<span style="background:var(--bg-secondary);color:var(--text-secondary);padding:2px 8px;border-radius:4px;font-size:9px;">(YOU)</span>' : ''}
                            </div>
                            <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">
                                ${u.email ? escapeHtml(u.email) + ' · ' : ''}Last login: ${u.last_login ? formatDateTime(u.last_login) : 'Never'}
                            </div>
                        </div>
                        <div style="display:flex;gap:8px;align-items:center;">
                            ${u.source === 'local' ? `
                                <button class="btn btn-secondary" onclick="showResetPasswordModal(this.dataset.username)" data-username="${escapeHtml(u.username)}" style="padding:4px 12px;font-size:12px;">Reset Password</button>
                                ${!isMe ? `
                                <button class="btn btn-icon" onclick="deleteUser(this.dataset.username)" data-username="${escapeHtml(u.username)}" title="Delete User" style="color:var(--accent-red);cursor:pointer;padding:4px;">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-trash-2"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>
                                </button>` : ''}
                            ` : '<span style="font-size:11px;color:var(--text-secondary);">External user</span>'}
                        </div>
                    </div>
                `;
        }).join('');
    } catch (e) {
        console.error('Failed to load admin users:', e);
        document.getElementById('admin-users-list').innerHTML = '<p style="color:var(--accent-red);">Failed to load users.</p>';
    }
}

async function loadAuthStatus() {
    try {
        const resp = await fetchWithAuth('/api/admin/status');
        if (!resp.ok) return;
        const data = await resp.json();

        // Update current auth mode display
        const currentModeEl = document.getElementById('current-auth-mode');
        if (currentModeEl) {
            const modeLabels = {
                'local': 'Local (Username/Password)',
                'token': 'Kubernetes Token',
                'oidc': 'OIDC/OAuth SSO',
                'ldap': 'LDAP/Active Directory'
            };
            currentModeEl.textContent = modeLabels[data.auth_mode] || data.auth_mode || 'Unknown';
        }

        // Set the auth mode select to current value
        const authModeSelect = document.getElementById('auth-mode');
        if (authModeSelect && data.auth_mode) {
            authModeSelect.value = data.auth_mode;
            onAuthModeChange(data.auth_mode);
        }

        const redirectURI = document.getElementById('oidc-redirect-uri');
        if (redirectURI && !redirectURI.value) {
            redirectURI.value = `${window.location.origin}/api/auth/oidc/callback`;
        }

        if (data.oidc_configured) {
            try {
                const oidcResp = await fetchWithAuth('/api/auth/oidc/status');
                if (oidcResp.ok) {
                    const oidc = await oidcResp.json();
                    if (document.getElementById('oidc-provider-name')) {
                        document.getElementById('oidc-provider-name').value = oidc.provider_name || '';
                    }
                    if (document.getElementById('oidc-provider-url')) {
                        document.getElementById('oidc-provider-url').value = oidc.provider_url || '';
                    }
                    if (document.getElementById('oidc-client-id')) {
                        document.getElementById('oidc-client-id').value = oidc.client_id || '';
                    }
                    if (document.getElementById('oidc-scopes')) {
                        document.getElementById('oidc-scopes').value = oidc.scopes || 'openid email profile';
                    }
                    if (document.getElementById('oidc-redirect-uri')) {
                        document.getElementById('oidc-redirect-uri').value = oidc.redirect_uri || `${window.location.origin}/api/auth/oidc/callback`;
                    }
                    if (document.getElementById('oauth-admin-roles')) {
                        document.getElementById('oauth-admin-roles').value = (oidc.admin_roles || []).join(', ');
                    }
                    if (document.getElementById('oauth-roles-claim')) {
                        document.getElementById('oauth-roles-claim').value = 'roles';
                    }
                }
            } catch (configErr) {
                console.log('OIDC status not available:', configErr);
            }
        }

        if (data.ldap_enabled) {
            try {
                const ldapResp = await fetchWithAuth('/api/auth/ldap/status');
                if (ldapResp.ok) {
                    const ldapStatus = await ldapResp.json();
                    const ldap = ldapStatus.config || ldapStatus;
                    const ldapScheme = ldap.use_tls ? 'ldaps' : 'ldap';

                    if (document.getElementById('ldap-server-url')) {
                        document.getElementById('ldap-server-url').value = ldap.host ? `${ldapScheme}://${ldap.host}:${ldap.port || ''}` : '';
                    }
                    if (document.getElementById('ldap-bind-dn')) {
                        document.getElementById('ldap-bind-dn').value = ldap.bind_dn || '';
                    }
                    if (document.getElementById('ldap-user-search-base')) {
                        document.getElementById('ldap-user-search-base').value = ldap.user_search_base || ldap.base_dn || '';
                    }
                    if (document.getElementById('ldap-user-search-filter')) {
                        document.getElementById('ldap-user-search-filter').value = ldap.user_search_filter || '(uid=%s)';
                    }
                    if (document.getElementById('ldap-group-search-base')) {
                        document.getElementById('ldap-group-search-base').value = ldap.group_search_base || '';
                    }
                    if (document.getElementById('ldap-group-search-filter')) {
                        document.getElementById('ldap-group-search-filter').value = ldap.group_search_filter || '';
                    }
                    if (document.getElementById('ldap-admin-group')) {
                        document.getElementById('ldap-admin-group').value = (ldap.admin_groups || []).join(', ');
                    }
                }
            } catch (configErr) {
                console.log('LDAP status not available:', configErr);
            }
        }

        setAuthSettingsRuntimeOnly(
            'Authentication provider settings are loaded at server startup and are read-only in the current Web UI. Update startup configuration, then restart k13d.',
            { allowLDAPTest: data.auth_mode === 'ldap' && data.ldap_enabled }
        );
    } catch (e) {
        console.error('Failed to load auth status:', e);
    }
}

function showAddUserForm() {
    document.getElementById('add-user-form').style.display = 'block';
}

function hideAddUserForm() {
    document.getElementById('add-user-form').style.display = 'none';
    document.getElementById('new-user-username').value = '';
    document.getElementById('new-user-password').value = '';
    document.getElementById('new-user-email').value = '';
    document.getElementById('new-user-role').value = 'viewer';
}

async function addUser() {
    const user = {
        username: document.getElementById('new-user-username').value.trim(),
        password: document.getElementById('new-user-password').value,
        email: document.getElementById('new-user-email').value.trim(),
        role: document.getElementById('new-user-role').value
    };

    if (!user.username || !user.password) {
        alert('Username and password are required');
        return;
    }

    try {
        const resp = await fetchWithAuth('/api/admin/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(user)
        });

        if (!resp.ok) {
            let errorMsg = 'Failed to create user';
            try {
                const data = await resp.json();
                errorMsg = data.detail || data.message || errorMsg;
            } catch (e) {
                const text = await resp.text();
                errorMsg = text || errorMsg;
            }
            throw new Error(errorMsg);
        }

        hideAddUserForm();
        await loadAdminUsers();
        alert('User created successfully');
    } catch (e) {
        alert('Failed to create user: ' + e.message);
    }
}

async function deleteUser(username) {
    if (!confirm('Delete user "' + username + '"? This action cannot be undone.')) return;

    try {
        const resp = await fetchWithAuth('/api/admin/users/' + encodeURIComponent(username), {
            method: 'DELETE'
        });

        if (!resp.ok) {
            let errorMsg = 'Failed to delete user';
            try {
                const data = await resp.json();
                errorMsg = data.detail || data.message || errorMsg;
            } catch (e) {
                const text = await resp.text();
                errorMsg = text || errorMsg;
            }
            throw new Error(errorMsg);
        }

        await loadAdminUsers();
        alert('User deleted successfully');
    } catch (e) {
        alert('Failed to delete user: ' + e.message);
    }
}

let resetPasswordUsername = '';

function showResetPasswordModal(username) {
    if (!username) return;
    resetPasswordUsername = username;
    document.getElementById('reset-password-label').textContent = `New password for user: ${username}`;
    document.getElementById('reset-password-input').value = '';
    document.getElementById('reset-password-modal').classList.add('active');
    document.getElementById('reset-password-input').focus();
}

function closeResetPasswordModal() {
    document.getElementById('reset-password-modal').classList.remove('active');
    resetPasswordUsername = '';
}

function submitResetPassword() {
    const newPassword = document.getElementById('reset-password-input').value;
    if (!newPassword) {
        alert('Please enter a new password.');
        return;
    }

    if (newPassword.length < 12) {
        alert('Password must be at least 12 characters long.');
        return;
    }

    const username = resetPasswordUsername;
    closeResetPasswordModal();
    resetUserPassword(username, newPassword);
}

async function resetUserPassword(username, newPassword) {
    try {
        const resp = await fetchWithAuth('/api/admin/reset-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, new_password: newPassword })
        });

        if (!resp.ok) {
            let errorMsg = 'Failed to reset password';
            try {
                const data = await resp.json();
                errorMsg = data.detail || data.message || errorMsg;
            } catch (e) {
                const text = await resp.text();
                errorMsg = text || errorMsg;
            }
            throw new Error(errorMsg);
        }

        alert('Password reset successfully');
    } catch (e) {
        alert('Failed to reset password: ' + e.message);
    }
}

async function loadSettings() {
    try {
        const resp = await fetchWithAuth('/api/settings');
        const data = await resp.json();
        currentLanguage = data.language || 'ko';
        localStorage.setItem('k13d_language', currentLanguage);
        document.getElementById('setting-language').value = currentLanguage;
        syncSettingsLangSeg();
        document.getElementById('setting-log-level').value = data.log_level || 'info';
        // Load timezone setting
        if (data.timezone) {
            appTimezone = data.timezone;
            localStorage.setItem('k13d_timezone', appTimezone);
        }
        const tzSelect = document.getElementById('setting-timezone');
        if (tzSelect) tzSelect.value = appTimezone || 'auto';
        if (data.llm) {
            const provider = data.llm.provider || 'upstage';
            document.getElementById('setting-llm-provider').value = provider;

            // Set model and endpoint with defaults based on provider
            const defaults = {
                'upstage': { model: 'solar-pro2', endpoint: 'https://api.upstage.ai/v1' },
                'openai': { model: 'gpt-4o', endpoint: 'https://api.openai.com/v1' },
                'litellm': { model: 'gpt-4o-mini', endpoint: 'http://localhost:4000' },
                'ollama': { model: 'gpt-oss:20b', endpoint: 'http://localhost:11434' },
                'gemini': { model: 'gemini-2.5-flash', endpoint: 'https://generativelanguage.googleapis.com/v1beta' },
                'anthropic': { model: 'claude-sonnet-4-6', endpoint: 'https://api.anthropic.com' }
            };
            const providerDefaults = defaults[provider] || { model: '', endpoint: '' };

            document.getElementById('setting-llm-model').value = data.llm.model || providerDefaults.model;
            document.getElementById('setting-llm-endpoint').value = data.llm.endpoint || providerDefaults.endpoint;
            // The raw API key is intentionally not returned by the server.
            // An empty field means "keep the stored key" on save (backend preserves it).
            const apiKeyInput = document.getElementById('setting-llm-apikey');
            apiKeyInput.value = data.llm.api_key || '';
            apiKeyInput.dataset.savedKey = (data.llm.has_api_key || data.llm.api_key) ? '1' : '';
            currentLLMModel = data.llm.model || providerDefaults.model;

            // Load reasoning effort setting
            if (data.llm.reasoning_effort) {
                reasoningEffort = data.llm.reasoning_effort;
                localStorage.setItem('k13d_reasoning_effort', reasoningEffort);
            }
        } else {
            // No LLM config from server, set Upstage defaults
            document.getElementById('setting-llm-provider').value = 'upstage';
            document.getElementById('setting-llm-model').value = 'solar-pro2';
            document.getElementById('setting-llm-endpoint').value = 'https://api.upstage.ai/v1';
            const apiKeyInput = document.getElementById('setting-llm-apikey');
            apiKeyInput.value = '';
            apiKeyInput.dataset.savedKey = '';
            currentLLMModel = 'solar-pro2';
        }
        // Update endpoint placeholder/hints without overwriting loaded values
        updateEndpointPlaceholder(false);
        updateLLMToolSupportWarning();
        // Load local settings
        updateSettingsUI();
        // Update AI panel status
        updateAIStatus();
        // Update UI language based on loaded settings
        updateUILanguage();
        // Load Prometheus settings
        loadPrometheusSettings();
    } catch (e) {
        console.error('Failed to load settings:', e);
    }
}

// Prometheus Settings Functions
async function loadPrometheusSettings() {
    try {
        const resp = await fetchWithAuth('/api/prometheus/settings');
        const data = await resp.json();

        document.getElementById('prometheus-expose-metrics').checked = data.expose_metrics || false;
        document.getElementById('prometheus-external-url').value = data.external_url || '';
        document.getElementById('prometheus-collect-k8s').checked = data.collect_k8s_metrics !== false;
        document.getElementById('prometheus-collection-interval').value = data.collection_interval || 60;
        document.getElementById('prometheus-retention-days').value = data.metrics_retention_days || 30;

        updatePrometheusExposeInfo();
        updatePrometheusStatus(data.expose_metrics, data.external_url);
        updateMetricsStorageInfo();
    } catch (e) {
        console.error('Failed to load Prometheus settings:', e);
    }
}

function updateMetricsStorageInfo() {
    const info = document.getElementById('metrics-storage-info');
    const retention = parseInt(document.getElementById('prometheus-retention-days')?.value || '30', 10);
    if (!info) return;
    info.textContent = `Metrics are stored in local SQLite and retained for ${retention} day${retention === 1 ? '' : 's'}.`;
}

function updatePrometheusExposeInfo() {
    const isChecked = document.getElementById('prometheus-expose-metrics').checked;
    document.getElementById('prometheus-expose-info').style.display = isChecked ? 'block' : 'none';
}

function updatePrometheusStatus(exposeEnabled, externalUrl) {
    const statusEl = document.getElementById('prometheus-status');
    if (!statusEl) return;

    if (externalUrl) {
        statusEl.classList.add('connected');
        statusEl.classList.remove('disconnected');
        statusEl.querySelector('span').textContent = 'Prometheus Connected';
    } else if (exposeEnabled) {
        statusEl.classList.remove('connected', 'disconnected');
        statusEl.querySelector('span').textContent = 'Prometheus: Exposing';
    } else {
        statusEl.classList.remove('connected');
        statusEl.classList.add('disconnected');
        statusEl.querySelector('span').textContent = 'Metrics Source';
    }

    // Check metrics-server availability
    fetchWithAuth('/api/metrics/nodes').then(resp => resp.json()).then(data => {
        if (!data.error && data.items && data.items.length > 0) {
            // Check if real CPU/Memory data exists
            const hasMetrics = data.items.some(n => (n.cpu || 0) > 0 || (n.memory || 0) > 0);
            if (hasMetrics) {
                statusEl.classList.add('connected');
                statusEl.classList.remove('disconnected');
                const currentText = statusEl.querySelector('span').textContent;
                if (!currentText.includes('Prometheus')) {
                    statusEl.querySelector('span').textContent = 'metrics-server: Connected';
                }
            } else {
                if (!statusEl.classList.contains('connected')) {
                    statusEl.querySelector('span').textContent = 'metrics-server: N/A';
                }
            }
        }
    }).catch(() => { });
}

async function testPrometheusConnection() {
    const url = document.getElementById('prometheus-external-url').value;
    const username = document.getElementById('prometheus-username').value;
    const password = document.getElementById('prometheus-password').value;
    const resultEl = document.getElementById('prometheus-test-result');

    if (!url) {
        resultEl.style.display = 'block';
        resultEl.style.background = 'rgba(247, 118, 142, 0.1)';
        resultEl.style.color = 'var(--accent-red)';
        resultEl.innerHTML = 'Please enter a Prometheus URL';
        return;
    }

    resultEl.style.display = 'block';
    resultEl.style.background = 'var(--bg-primary)';
    resultEl.style.color = 'var(--text-secondary)';
    resultEl.innerHTML = 'Testing connection...';

    try {
        const resp = await fetchWithAuth('/api/prometheus/test', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, username, password })
        });
        const data = await resp.json();

        if (data.success) {
            resultEl.style.background = 'rgba(158, 206, 106, 0.1)';
            resultEl.style.color = 'var(--accent-green)';
            resultEl.innerHTML = `✓ Connected successfully! Prometheus version: ${data.version || 'unknown'}`;
        } else {
            resultEl.style.background = 'rgba(247, 118, 142, 0.1)';
            resultEl.style.color = 'var(--accent-red)';
            resultEl.innerHTML = `✗ Connection failed: ${data.error}`;
        }
    } catch (e) {
        resultEl.style.background = 'rgba(247, 118, 142, 0.1)';
        resultEl.style.color = 'var(--accent-red)';
        resultEl.innerHTML = `✗ Error: ${e.message}`;
    }
}

async function savePrometheusSettings() {
    const settings = {
        expose_metrics: document.getElementById('prometheus-expose-metrics').checked,
        external_url: document.getElementById('prometheus-external-url').value,
        username: document.getElementById('prometheus-username').value,
        password: document.getElementById('prometheus-password').value,
        collect_k8s_metrics: document.getElementById('prometheus-collect-k8s').checked,
        collection_interval: parseInt(document.getElementById('prometheus-collection-interval').value),
        metrics_retention_days: parseInt(document.getElementById('prometheus-retention-days').value)
    };

    try {
        const resp = await fetchWithAuth('/api/prometheus/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(settings)
        });
        if (!resp.ok) {
            const errData = await resp.json().catch(() => ({}));
            const errMsg = errData.message || errData.error || `Failed to save Prometheus settings (${resp.status})`;
            showToast(errMsg, 'error');
            return;
        }
        showToast(t('msg_settings_saved') || 'Settings saved');
        updatePrometheusStatus(settings.expose_metrics, settings.external_url);
        updateMetricsStorageInfo();
    } catch (e) {
        showToast('Failed to save Prometheus settings', 'error');
    }
}

async function cleanupOldMetrics() {
    try {
        await fetchWithAuth('/api/metrics/collect', { method: 'POST' });
        showToast('Metrics cleanup initiated');
    } catch (e) {
        showToast('Failed to cleanup metrics', 'error');
    }
}

function toggleMetricsAutoRefresh() {
    const checkbox = document.getElementById('metrics-auto-refresh');
    if (checkbox.checked) {
        if (!metricsInterval) {
            metricsInterval = setInterval(loadMetrics, 30000);
        }
    } else {
        if (metricsInterval) {
            clearInterval(metricsInterval);
            metricsInterval = null;
        }
    }
}

// Load version info for About page
async function loadVersionInfo() {
    try {
        const resp = await fetchWithAuth('/api/version', { silentErrors: true });
        const data = await resp.json();

        const versionEl = document.getElementById('about-version');
        const buildTimeEl = document.getElementById('about-build-time');
        const gitCommitEl = document.getElementById('about-git-commit');

        if (versionEl) {
            versionEl.textContent = data.version || 'dev';
            // Add badge for dev version
            if (data.version === 'dev') {
                versionEl.innerHTML = '<span style="color: var(--accent-yellow);">dev</span> <span style="font-size: 10px; color: var(--text-muted);">(development build)</span>';
            }
        }
        if (buildTimeEl) {
            if (data.build_time && data.build_time !== 'unknown') {
                // Format the date nicely
                const date = new Date(data.build_time);
                if (!isNaN(date.getTime())) {
                    buildTimeEl.textContent = formatDateTime(date);
                } else {
                    buildTimeEl.textContent = data.build_time;
                }
            } else {
                buildTimeEl.textContent = '-';
            }
        }
        if (gitCommitEl) {
            if (data.git_commit && data.git_commit !== 'unknown') {
                // Show shortened commit hash
                const shortCommit = data.git_commit.substring(0, 7);
                gitCommitEl.textContent = shortCommit;
                gitCommitEl.title = data.git_commit;
            } else {
                gitCommitEl.textContent = '-';
            }
        }
    } catch (e) {
        console.error('Failed to load version info:', e);
    }
}

// Update AI Assistant panel with model name and connection status
async function updateAIStatus() {
    const statusDot = document.getElementById('ai-status-dot');
    const modelBadge = document.getElementById('ai-model-badge');

    if (!statusDot || !modelBadge) return;

    // Show checking state
    statusDot.className = 'ai-status-dot checking';
    statusDot.title = 'Checking connection...';

    try {
        // Get LLM settings to display model name
        const settingsResp = await fetchWithAuth('/api/settings');
        const settings = await settingsResp.json();

        if (settings.llm && settings.llm.model) {
            currentLLMModel = settings.llm.model;
            modelBadge.textContent = currentLLMModel;
            modelBadge.title = `${settings.llm.provider || 'openai'}: ${currentLLMModel}`;
        } else {
            modelBadge.textContent = 'Not configured';
            modelBadge.title = 'AI model not configured';
            statusDot.className = 'ai-status-dot disconnected';
            statusDot.title = 'AI not configured';
            llmConnected = false;
            return;
        }

        // Real ping: the server performs (and caches) a minimal provider
        // round-trip, so status "ok" means an actual connection succeeded.
        const pingResp = await fetchWithAuth('/api/ai/ping');
        const pingData = pingResp.ok ? await pingResp.json().catch(() => null) : null;
        if (pingResp.ok && pingData && pingData.status === 'ok') {
            statusDot.className = 'ai-status-dot connected';
            statusDot.title = 'Connected';
            llmConnected = true;
        } else {
            statusDot.className = 'ai-status-dot disconnected';
            statusDot.title = pingData && pingData.detail ? `Connection failed: ${pingData.detail}` : 'Connection failed';
            llmConnected = false;
        }
    } catch (e) {
        console.error('Failed to check AI status:', e);
        statusDot.className = 'ai-status-dot disconnected';
        statusDot.title = 'Connection error';
        modelBadge.textContent = 'Error';
        llmConnected = false;
    }
}

function updateSettingsUI() {
    const streamingToggle = document.getElementById('setting-streaming');
    const autoRefreshToggle = document.getElementById('setting-auto-refresh');
    const intervalSelect = document.getElementById('setting-refresh-interval');

    if (streamingToggle) {
        streamingToggle.classList.toggle('active', useStreaming);
    }
    if (autoRefreshToggle) {
        autoRefreshToggle.classList.toggle('active', autoRefreshEnabled);
    }
    if (intervalSelect) {
        intervalSelect.value = autoRefreshInterval;
    }
}

function toggleStreamingSetting() {
    useStreaming = !useStreaming;
    localStorage.setItem('k13d_use_streaming', useStreaming);
    updateSettingsUI();
}

function toggleAutoRefreshSetting() {
    toggleAutoRefresh();
    updateSettingsUI();
}

function setAutoRefreshIntervalSetting(value) {
    setAutoRefreshInterval(parseInt(value));
    updateSettingsUI();
}

function toggleReasoningEffort() {
    reasoningEffort = reasoningEffort === 'minimal' ? 'high' : 'minimal';
    localStorage.setItem('k13d_reasoning_effort', reasoningEffort);
    updateReasoningEffortUI();
    // Save to server config
    saveReasoningEffortToServer();
}

function updateReasoningEffortUI() {
    const toggle = document.getElementById('reasoning-effort-toggle');
    const status = document.getElementById('reasoning-effort-status');
    const section = document.getElementById('reasoning-effort-section');
    const provider = document.getElementById('setting-llm-provider')?.value;

    // Show/hide section based on provider (only for upstage)
    if (section) {
        section.style.display = (provider === 'upstage') ? 'block' : 'none';
    }

    if (toggle) {
        toggle.classList.toggle('active', reasoningEffort === 'high');
    }
    if (status) {
        status.textContent = reasoningEffort === 'high'
            ? 'Current: high (deeper reasoning enabled)'
            : 'Current: minimal (default)';
    }
}

async function saveReasoningEffortToServer() {
    const provider = document.getElementById('setting-llm-provider')?.value;
    const model = document.getElementById('setting-llm-model')?.value;
    const endpoint = document.getElementById('setting-llm-endpoint')?.value || '';

    if (!provider || !model) {
        return;
    }

    const isActive = !!(llmProvidersState.active && llmProvidersState.active.provider === provider);
    try {
        const resp = await fetchWithAuth('/api/settings/llm/providers', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider,
                model,
                endpoint,
                reasoning_effort: reasoningEffort,
                activate: isActive
            })
        });

        if (!resp.ok) {
            throw new Error(`Failed to save reasoning effort (${resp.status})`);
        }
        await loadLLMProvidersState({ selectProvider: provider });
    } catch (e) {
        console.error('Failed to save reasoning effort:', e);
    }
}

// SSO/Authentication settings handlers
const AUTH_RUNTIME_INPUT_IDS = [
    'auth-mode',
    'oidc-provider-name',
    'oidc-provider-url',
    'oidc-client-id',
    'oidc-client-secret',
    'oidc-scopes',
    'oidc-redirect-uri',
    'oauth-roles-claim',
    'oauth-admin-roles',
    'oauth-allowed-roles',
    'ldap-server-url',
    'ldap-bind-dn',
    'ldap-bind-password',
    'ldap-user-search-base',
    'ldap-user-search-filter',
    'ldap-group-search-base',
    'ldap-group-search-filter',
    'ldap-admin-group'
];

const AUTH_RUNTIME_TOGGLE_IDS = [
    'allow-password-login',
    'enable-signup',
    'oauth-signup',
    'oauth-merge-email',
    'oauth-role-mgmt'
];

function setAuthSettingsRuntimeOnly(note, options = {}) {
    const noteEl = document.getElementById('auth-runtime-note');
    if (noteEl) {
        noteEl.textContent = note;
    }

    AUTH_RUNTIME_INPUT_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.disabled = true;
        }
    });

    AUTH_RUNTIME_TOGGLE_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.dataset.disabled = 'true';
        el.style.pointerEvents = 'none';
        el.style.opacity = '0.5';
    });

    const saveBtn = document.getElementById('auth-save-btn');
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.title = 'Authentication provider settings are configured at startup in the current build.';
    }

    const testBtn = document.getElementById('auth-ldap-test-btn');
    if (testBtn) {
        const allowLDAPTest = !!options.allowLDAPTest;
        testBtn.disabled = !allowLDAPTest;
        testBtn.title = allowLDAPTest
            ? 'Test the configured runtime LDAP connection'
            : 'LDAP test is only available when the server is already running with LDAP configured';
    }
}

function onAuthModeChange(mode) {
    const oidcSection = document.getElementById('oidc-settings');
    const ldapSection = document.getElementById('ldap-settings');
    const oauthRoleSection = document.getElementById('oauth-role-settings');

    // Hide all sections first
    if (oidcSection) oidcSection.style.display = 'none';
    if (ldapSection) ldapSection.style.display = 'none';
    if (oauthRoleSection) oauthRoleSection.style.display = 'none';

    // Show relevant section based on mode
    if (mode === 'oidc') {
        if (oidcSection) oidcSection.style.display = 'block';
        if (oauthRoleSection) oauthRoleSection.style.display = 'block';
    } else if (mode === 'ldap') {
        if (ldapSection) ldapSection.style.display = 'block';
    }
}

function toggleAllowPasswordLogin() {
    const toggle = document.getElementById('allow-password-login');
    if (toggle && toggle.dataset.disabled !== 'true') {
        toggle.classList.toggle('active');
    }
}

function toggleEnableSignup() {
    const toggle = document.getElementById('enable-signup');
    if (toggle && toggle.dataset.disabled !== 'true') {
        toggle.classList.toggle('active');
    }
}

async function testLDAPConnection() {
    const btn = document.getElementById('auth-ldap-test-btn') || event?.target;
    if (!btn || btn.disabled) return;

    const authMode = document.getElementById('auth-mode')?.value;
    if (authMode !== 'ldap') {
        alert('LDAP test is only available when the server is already running in LDAP mode.');
        return;
    }

    const originalText = btn.textContent;
    btn.textContent = 'Testing...';
    btn.disabled = true;

    try {
        const resp = await fetchWithAuth('/api/auth/ldap/test', {
            method: 'POST'
        });

        const result = await resp.json();
        if (resp.ok && result.status === 'ok') {
            const serverURL = document.getElementById('ldap-server-url')?.value || 'configured server';
            alert('Configured LDAP connection successful.\n\nServer: ' + serverURL);
        } else {
            alert('LDAP connection failed:\n' + (result.error || 'Unknown error'));
        }
    } catch (e) {
        alert('LDAP connection test failed:\n' + e.message);
    } finally {
        btn.textContent = originalText;
        btn.disabled = false;
    }
}

function getAuthSettings() {
    const mode = document.getElementById('auth-mode')?.value || 'local';
    const settings = { mode };

    if (mode === 'oidc') {
        settings.oidc = {
            provider_url: document.getElementById('oidc-provider-url')?.value || '',
            client_id: document.getElementById('oidc-client-id')?.value || '',
            client_secret: document.getElementById('oidc-client-secret')?.value || '',
            scopes: document.getElementById('oidc-scopes')?.value || 'openid profile email',
            redirect_uri: document.getElementById('oidc-redirect-uri')?.value || ''
        };
        settings.oauth_roles = {
            roles_claim: document.getElementById('oauth-roles-claim')?.value || 'roles',
            admin_roles: document.getElementById('oauth-admin-roles')?.value || '',
            allowed_roles: document.getElementById('oauth-allowed-roles')?.value || ''
        };
        settings.allow_password_login = document.getElementById('allow-password-login')?.classList.contains('active') || false;
        settings.enable_signup = document.getElementById('enable-signup')?.classList.contains('active') || false;
    } else if (mode === 'ldap') {
        settings.ldap = {
            server_url: document.getElementById('ldap-server-url')?.value || '',
            bind_dn: document.getElementById('ldap-bind-dn')?.value || '',
            bind_password: document.getElementById('ldap-bind-password')?.value || '',
            user_search_base: document.getElementById('ldap-user-search-base')?.value || '',
            user_search_filter: document.getElementById('ldap-user-search-filter')?.value || '(uid={{username}})',
            group_search_base: document.getElementById('ldap-group-search-base')?.value || '',
            group_search_filter: document.getElementById('ldap-group-search-filter')?.value || '',
            admin_group: document.getElementById('ldap-admin-group')?.value || ''
        };
    }

    return settings;
}

async function saveAuthSettings() {
    alert(
        'Authentication provider settings are startup-configured in the current build.\n\n' +
        'Use --auth-mode plus your startup configuration, then restart k13d.\n' +
        'See the Security / Configuration docs for LDAP, OIDC, and SAML guidance.'
    );
}

async function saveSettings() {
    try {
        // Save general settings (including timezone)
        const newTimezone = document.getElementById('setting-timezone')?.value || 'auto';
        const settingsResp = await fetchWithAuth('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                language: document.getElementById('setting-language').value,
                log_level: document.getElementById('setting-log-level').value,
                timezone: newTimezone
            })
        });

        if (!settingsResp.ok) {
            const errData = await settingsResp.json().catch(() => ({}));
            const errMsg = errData.message || errData.error || `General settings error (${settingsResp.status})`;
            showToast(errMsg, 'error');
            return;
        }
        // Apply timezone immediately
        appTimezone = newTimezone;
        localStorage.setItem('k13d_timezone', appTimezone);

        // Save LLM settings
        const apiKey = document.getElementById('setting-llm-apikey').value;
        const llmResp = await fetchWithAuth('/api/settings/llm', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                provider: document.getElementById('setting-llm-provider').value,
                model: document.getElementById('setting-llm-model').value,
                endpoint: document.getElementById('setting-llm-endpoint').value,
                api_key: apiKey,
                reasoning_effort: reasoningEffort
            })
        });

        if (!llmResp.ok) {
            const errData = await llmResp.json().catch(() => ({}));
            const errMsg = errData.message || errData.error || `LLM settings error (${llmResp.status})`;
            showToast(errMsg, 'error');
            return;
        }

        // Update current language for AI responses
        currentLanguage = document.getElementById('setting-language').value;
        localStorage.setItem('k13d_language', currentLanguage);
        updateUILanguage();

        // Update AI status (model name and connection status)
        await updateAIStatus();

        showToast(t('msg_settings_saved'), 'success');

        // Refresh the connection status card honestly: keep a fresh explicit
        // test result, otherwise show the configured/not-configured state.
        // (Never display "Connected" based on the client-exists-only ping.)
        const statusIndicator = document.getElementById('llm-status-indicator');
        if (statusIndicator) {
            const freshTest = freshLLMTestResult(
                document.getElementById('setting-llm-provider')?.value,
                document.getElementById('setting-llm-model')?.value
            );
            if (freshTest) {
                renderLLMTestResult(freshTest);
            } else {
                await loadLLMStatus();
            }
        }
    } catch (e) {
        alert('Failed to save settings');
    }
}

async function loadMCPProfiles() {
    try {
        const resp = await fetchWithAuth('/api/mcp/profiles');
        if (!resp.ok) return;
        const data = await resp.json();
        const container = document.getElementById('mcp-profiles-list');
        if (!container) return;

        const profiles = data.profiles || [];
        if (profiles.length === 0) {
            container.innerHTML = '<p style="color:var(--text-secondary);">No MCP profiles available.</p>';
            return;
        }

        container.innerHTML = profiles.map(p => {
            const tagsHtml = p.tags ? p.tags.map(t => `<span class="context-chip" style="font-size:10px;margin-right:4px;padding:2px 6px;border-radius:9999px;background:var(--bg-tertiary);color:var(--text-secondary);">${escapeHtml(t)}</span>`).join('') : '';
            const btnClass = p.installed ? 'btn btn-secondary' : 'btn btn-primary';
            const btnText = p.installed ? 'Uninstall' : 'Install';
            const action = p.installed ? 'uninstall' : 'install';
            const btnOnClick = `toggleMCPProfile('${escapeHtml(p.id)}', '${action}')`;

            return `
                <div class="overview-card" style="display:flex; flex-direction:column; justify-content:space-between; padding:16px; border:1px solid var(--border-color); border-radius:12px; background:var(--bg-secondary); min-height:160px; box-shadow:var(--shadow-sm);">
                    <div>
                        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
                            <span style="font-weight:600; font-size:15px; color:var(--text-primary);">${escapeHtml(p.name)}</span>
                            <span style="font-size:11px; text-transform:uppercase; color:var(--accent-cyan); font-weight:500;">${escapeHtml(p.category)}</span>
                        </div>
                        <p style="font-size:12px; color:var(--text-secondary); line-height:1.4; margin:0 0 12px 0;">${escapeHtml(p.description)}</p>
                    </div>
                    <div>
                        <div style="margin-bottom:12px; display:flex; flex-wrap:wrap; gap:4px;">
                            ${tagsHtml}
                        </div>
                        <button class="${btnClass}" onclick="${btnOnClick}" style="width:100%; font-size:12px; padding:6px 12px; border-radius:9999px;">${btnText}</button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (e) {
        console.error('Failed to load MCP profiles:', e);
    }
}

async function toggleMCPProfile(profileId, action) {
    if (action === 'uninstall' && !confirm(`Are you sure you want to uninstall the "${profileId}" profile?`)) {
        return;
    }
    
    // Find the button and show loading state
    const btn = event.currentTarget || event.target;
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = action === 'install' ? 'Installing...' : 'Uninstalling...';

    try {
        const resp = await fetchWithAuth('/api/mcp/profiles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ profile_id: profileId, action: action })
        });
        if (!resp.ok) {
            const errData = await resp.json().catch(() => ({}));
            showToast(errData.error || `Failed to ${action} profile`, 'error');
            btn.disabled = false;
            btn.textContent = originalText;
            return;
        }
        
        showToast(`Successfully ${action === 'install' ? 'installed' : 'uninstalled'} profile: ${profileId}`, 'success');
        
        // Reload all MCP components
        await Promise.all([
            loadMCPProfiles(),
            loadMCPServers(),
            loadMCPTools()
        ]);
    } catch (e) {
        showToast(`Failed to ${action} profile: ` + e.message, 'error');
        btn.disabled = false;
        btn.textContent = originalText;
    }
}

