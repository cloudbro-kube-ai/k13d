/**
 * Shell navigation — mockup sidebar (brand / 주 메뉴 / operator) wiring.
 *
 * The sidebar in index.html is the full-screen mockup's nav verbatim:
 *   홈 · [운영 게이트] 승인 대기/인시던트/정책/감사 로그 ·
 *   [클러스터] 리소스/토폴로지/MCP 연결/AI 대화 · [시스템] 설정
 * The former sidebar menu groups (WORKLOADS/NETWORK/.../CRD/
 * Visualization/Monitoring) live on as #resource-subnav inside
 * .content-wrapper, in front of the main panel, with their original
 * .menu-item / data-resource / onclick / count ids / data-experimental
 * attributes untouched, so switchResource, the command palette and the
 * experimental flags keep working against the same DOM.
 *
 * This file only:
 *  - shows #resource-subnav on cluster screens (resource kinds, CRDs,
 *    topology and the custom views) and hides it on home / 운영 게이트 /
 *    MCP / settings;
 *  - keeps the mockup .nav-item active state in sync with whatever
 *    screen the existing navigation functions opened (they only toggle
 *    .menu-item.active, which now lives in the subnav);
 *  - provides shellNavResources() / shellNavChat() for the two nav
 *    entries that have no single existing entry point;
 *  - mirrors the topbar user badge / cluster name into the sidebar
 *    operator row and the PROD badge;
 *  - shellNavChat() opens the mockup AI 대화 full-screen view: the
 *    existing #ai-panel (streaming sendMessage, approval modal, chat
 *    history, guardrails, context chips, debug/TUI) is stretched over
 *    the content area with a mockup page-head (real model tag mirrored
 *    from #ai-model-badge), 820px chat column, msg avatar/name
 *    decoration, suggestion chips that send real questions, and the
 *    mockup input row. The screen underneath is only hidden by the
 *    body.chat-fullview CSS class, so leaving the view (any wrapped
 *    navigation, or toggleAIPanel closing the panel) restores it
 *    untouched. Opening the panel any other way (incident screen's
 *    "AI에게 더 묻기", sidebar toggle, resource screens) keeps the
 *    side-panel behavior exactly as before.
 *
 * Sync strategy: wrap the existing global navigation functions (they
 * are function declarations / window assignments, so internal bare-name
 * calls resolve through window and hit the wrapper) and re-derive the
 * shell state from currentResource after each call. Settings is a modal
 * and AI 대화 is a panel, so those two are tracked with
 * MutationObservers instead of currentResource.
 */
(function () {
    'use strict';

    // Custom views that belong to the cluster area: the subnav stays
    // visible and the mockup "리소스" entry is active (토폴로지 has its
    // own entry). Values are the data-resource / currentResource keys
    // the existing show* functions set.
    var CLUSTER_CUSTOM_VIEWS = [
        'applications', 'rbac-viz', 'netpol-viz', 'timeline',
        'cluster-viz', 'metrics', 'helm', 'gitops', 'topology-tree'
    ];

    var MOCKUP_VIEWS = {
        'mv-approvals': 'approvals',
        'mv-incident': 'incident',
        'mv-policy': 'policy',
        'mv-audit': 'audit',
        'mv-mcp': 'mcp',
        'mv-settings': 'settings'
    };

    function currentResourceKey() {
        try {
            return typeof currentResource !== 'undefined' ? String(currentResource) : '';
        } catch (e) {
            return '';
        }
    }

    function isResourceKind(key) {
        try {
            if (typeof allResources !== 'undefined' && Array.isArray(allResources)) {
                return allResources.indexOf(key) !== -1;
            }
        } catch (e) { /* fall through to the static list */ }
        return [
            'pods', 'deployments', 'daemonsets', 'statefulsets', 'replicasets',
            'jobs', 'cronjobs', 'services', 'ingresses', 'networkpolicies',
            'configmaps', 'secrets', 'serviceaccounts', 'persistentvolumes',
            'persistentvolumeclaims', 'nodes', 'namespaces', 'events', 'roles',
            'rolebindings', 'clusterroles', 'clusterrolebindings'
        ].indexOf(key) !== -1;
    }

    function isClusterScreen(key) {
        return isResourceKind(key) ||
            key.indexOf('crd:') === 0 ||
            key === 'topology' ||
            CLUSTER_CUSTOM_VIEWS.indexOf(key) !== -1;
    }

    // Which mockup nav entry a screen belongs to (null = leave as-is,
    // e.g. the reports modal opened from the subnav).
    function navViewFor(key) {
        if (key === 'overview') return 'dashboard';
        if (MOCKUP_VIEWS[key]) return MOCKUP_VIEWS[key];
        if (key === 'topology') return 'topology';
        if (isClusterScreen(key)) return 'resources';
        return null;
    }

    function setActiveNav(view) {
        document.querySelectorAll('#mainNav .nav-item').forEach(function (item) {
            var active = item.dataset.view === view;
            item.classList.toggle('active', active);
            if (active) item.setAttribute('aria-current', 'page');
            else item.removeAttribute('aria-current');
        });
    }

    function settingsOpen() {
        // Settings is a full-screen view now, not a modal: it is open
        // while #settings-modal is displayed inside .content-wrapper.
        var view = document.getElementById('settings-modal');
        return !!view && view.style.display !== 'none' &&
            getComputedStyle(view).display !== 'none';
    }

    function aiPanelOpen() {
        var panel = document.getElementById('ai-panel');
        if (!panel) return false;
        if (window.innerWidth <= 768) return panel.classList.contains('mobile-open');
        return panel.style.display !== 'none' &&
            getComputedStyle(panel).display !== 'none';
    }

    function syncShellNav() {
        var key = currentResourceKey();
        var subnav = document.getElementById('resource-subnav');
        if (subnav) {
            // Mockup Resources screen exposes all 22+ K8s resources via the
            // inline "더보기 ▾" tab dropdown inside #main-panel, so the extra
            // second sidebar (#resource-subnav) stays collapsed to match the
            // mockup's clean 1-sidebar + [table | context] layout.
            subnav.classList.add('subnav-hidden');
            subnav.setAttribute('aria-hidden', 'true');
        }
        // Settings modal / AI panel sit on top of the current screen;
        // while either is open its nav entry wins, and closing it falls
        // back to the screen underneath via the observers below.
        if (settingsOpen()) { setActiveNav('settings'); return; }
        if (chatFullView || (chatNavLatched && aiPanelOpen())) {
            setActiveNav('chat');
            return;
        }
        var view = navViewFor(key);
        if (view) setActiveNav(view);
    }

    // AI 대화 only claims the active state when opened from the mockup
    // nav; the panel is also open by default next to resource screens,
    // where 리소스 must stay active.
    var chatNavLatched = false;
    var chatFullView = false;

    window.shellNavResources = function () {
        exitChatFullView();
        chatNavLatched = false;
        var key = currentResourceKey();
        // Keep the resource kind the user was already looking at;
        // from any non-resource screen land on Pods, like the old
        // sidebar's first entry.
        var target = isResourceKind(key) || key.indexOf('crd:') === 0 ? key : 'pods';
        if (target.indexOf('crd:') === 0 && typeof window.switchToCRD === 'function') {
            // switchToCRD only swaps the table; clear the screen we came
            // from the way switchResource does.
            if (typeof window.hideTopologyView === 'function') window.hideTopologyView();
            if (typeof window.hideAllCustomViews === 'function') window.hideAllCustomViews();
            if (typeof window.hideOverviewPanel === 'function') window.hideOverviewPanel();
            var mainPanel = document.getElementById('main-panel');
            if (mainPanel) mainPanel.style.display = '';
            window.switchToCRD(target.slice(4));
        } else if (typeof window.switchResource === 'function') {
            window.switchResource(target);
        }
        syncShellNav();
    };

    /* -------- AI 대화 full-screen view (mockup #view-chat) -------- */

    // Dynamic cluster-aware suggestions (fallback to real-cluster Korean prompts)
    var DEFAULT_CHAT_SUGGESTIONS = [
        '현재 비정상 상태인 파드와 원인을 알려줘',
        '최근 Warning 이벤트를 중요도 순으로 요약해줘',
        '클러스터 노드 리소스 여유 상태를 점검해줘',
        '지금 승인 대기 중인 작업이 있는지 확인해줘',
        '네임스페이스별 파드 분포를 요약해줘'
    ];
    var CHAT_PLACEHOLDER =
        '클러스터에 대해 질문하세요 — 예: 현재 비정상 파드의 원인을 분석해줘';

    function renderChatSuggestions(items) {
        var suggest = document.getElementById('chat-suggest');
        if (!suggest) return;
        var list = (Array.isArray(items) && items.length) ? items : DEFAULT_CHAT_SUGGESTIONS;
        suggest.innerHTML = '';
        list.slice(0, 5).forEach(function (text) {
            var chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'suggest-chip';
            chip.textContent = text;
            chip.addEventListener('click', function () {
                var input = document.getElementById('ai-input');
                if (!input || typeof window.sendMessage !== 'function') return;
                input.value = typeof window.k13dTranslateText === 'function'
                    ? window.k13dTranslateText(text)
                    : text;
                window.sendMessage();
            });
            suggest.appendChild(chip);
        });
    }

    function refreshDynamicChatSuggestions() {
        if (typeof window.fetchWithAuth !== 'function') return;
        window.fetchWithAuth('/api/k8s/events?namespace=', { silentErrors: true })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (data) {
                var items = (data && data.items) || [];
                var dynamic = [];
                var seen = {};
                items.filter(function (evt) {
                    return String(evt.type || '').toLowerCase() === 'warning';
                }).forEach(function (evt) {
                    var name = evt.objectName || (evt.involvedObject && evt.involvedObject.name) || '';
                    var reason = evt.reason || 'Warning';
                    if (!name || seen[name]) return;
                    seen[name] = true;
                    dynamic.push('왜 ' + name + '에서 ' + reason + ' 이벤트가 발생했어?');
                });
                var combined = dynamic.slice(0, 3).concat(DEFAULT_CHAT_SUGGESTIONS).slice(0, 5);
                renderChatSuggestions(combined);
            })
            .catch(function () { /* keep defaults */ });
    }

    var chatMovedNodes = []; // {node, placeholder} moved into the page-head
    var chatSavedInput = null; // placeholder/rows/send label before full view
    var chatSavedPanel = null; // panel display/mobile-open before full view

    // Real configured model, mirrored from #ai-model-badge (updated by
    // updateAIStatus() from /api/settings). Badge text is the model,
    // its title is "provider: model"; the mockup tag reads
    // "Provider · model". Never invent a value: before the status
    // check lands the badge says "Loading..." and so does the tag.
    function chatModelText() {
        var badge = document.getElementById('ai-model-badge');
        if (!badge) return '';
        var model = badge.textContent.trim();
        var title = (badge.getAttribute('title') || '').trim();
        var sep = title.indexOf(': ');
        if (sep > 0 && title.slice(sep + 2).trim() === model) {
            var provider = title.slice(0, sep).trim();
            provider = provider.charAt(0).toUpperCase() + provider.slice(1);
            return provider + ' · ' + model;
        }
        return model;
    }

    function chatUserName() {
        var el = document.getElementById('operator-name') ||
            document.getElementById('user-badge');
        var name = el ? el.textContent.trim() : '';
        return name || '사용자';
    }

    function syncChatModelTag() {
        var tag = document.getElementById('chat-model-tag');
        if (tag) tag.textContent = chatModelText();
        var sub = chatModelText();
        document.querySelectorAll('.msg-name-sub').forEach(function (el) {
            el.textContent = sub;
        });
    }

    // Mockup .msg decoration: who avatar (26px) + msg-name (+sub) in
    // front of the existing .message-content. The content node itself
    // is never reparented: streaming and showToolExecution() hold a
    // reference to it and insert tool rows before it inside the
    // message div. CSS indents content/tool rows by avatar+gap
    // instead of a .msg-body wrapper. Decoration nodes are hidden
    // outside the full-screen view, so the side panel is unchanged.
    function decorateChatMessages() {
        document.querySelectorAll(
            '#ai-messages .message:not([data-chat-decorated])'
        ).forEach(function (msg) {
            msg.setAttribute('data-chat-decorated', '1');
            var isUser = msg.classList.contains('user');
            var name = isUser ? chatUserName() : 'k13d 어시스턴트';
            var who = document.createElement('span');
            who.className = 'who';
            who.setAttribute('aria-hidden', 'true');
            who.textContent = isUser ? name.charAt(0) : 'AI';
            var nameEl = document.createElement('div');
            nameEl.className = 'msg-name';
            nameEl.textContent = name;
            if (!isUser) {
                var sub = document.createElement('span');
                sub.className = 'msg-name-sub';
                sub.textContent = chatModelText();
                nameEl.appendChild(sub);
            }
            msg.insertBefore(nameEl, msg.firstChild);
            msg.insertBefore(who, nameEl);
        });
        // Tool rows get the mockup gate-pill. The real verdict is not
        // in the DOM; what is known is whether the tool ran or
        // errored, so the pill says exactly that.
        document.querySelectorAll(
            '#ai-messages .tool-execution:not([data-chat-decorated])'
        ).forEach(function (row) {
            row.setAttribute('data-chat-decorated', '1');
            var header = row.querySelector('.tool-header');
            if (!header) return;
            var failed = header.textContent.indexOf('❌') !== -1;
            var pill = document.createElement('span');
            pill.className = 'chat-gate-pill ' + (failed ? 'deny' : 'allow');
            pill.textContent = failed ? '오류' : '실행됨';
            header.appendChild(pill);
        });
    }

    function autoGrowChatInput() {
        var input = document.getElementById('ai-input');
        if (!input || !chatFullView) return;
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 160) + 'px';
    }

    // Page-head + suggestion chips, injected once into #ai-panel.
    // Both are display:none unless body.chat-fullview (mockup-screens.css).
    function ensureChatChrome() {
        var panel = document.getElementById('ai-panel');
        if (!panel) return false;
        if (!document.getElementById('chat-page-head')) {
            var head = document.createElement('div');
            head.className = 'chat-page-head';
            head.id = 'chat-page-head';
            head.innerHTML =
                '<div><h1>AI 대화</h1>' +
                '<p class="chat-page-desc">내장 어시스턴트 · 답변은 채팅이 ' +
                '아니라 근거 카드로, 변경은 승인 버튼으로</p></div>' +
                '<span class="chat-spacer"></span>' +
                '<span class="chat-head-tools" id="chat-head-tools"></span>' +
                '<button type="button" class="chat-model-tag" ' +
                'id="chat-model-tag" title="모델 설정 열기"></button>';
            var header = panel.querySelector('.ai-header');
            if (header) panel.insertBefore(head, header);
            else panel.insertBefore(head, panel.firstChild);
            document.getElementById('chat-model-tag')
                .addEventListener('click', function () {
                    if (typeof window.openAIModelSettings === 'function') {
                        window.openAIModelSettings();
                    }
                });
            var tools = document.getElementById('chat-head-tools');
            var newChat = document.createElement('button');
            newChat.type = 'button';
            newChat.className = 'chat-new-btn';
            newChat.textContent = '새 채팅';
            newChat.addEventListener('click', function () {
                if (typeof window.createNewChat === 'function') {
                    window.createNewChat();
                }
            });
            tools.appendChild(newChat);
        }
        if (!document.getElementById('chat-suggest')) {
            var suggest = document.createElement('div');
            suggest.className = 'chat-suggest';
            suggest.id = 'chat-suggest';
            var inputContainer = document.getElementById('ai-input-container');
            if (inputContainer) panel.insertBefore(suggest, inputContainer);
            else panel.appendChild(suggest);
            renderChatSuggestions(DEFAULT_CHAT_SUGGESTIONS);
        }
        var input = document.getElementById('ai-input');
        if (input && !input.__chatAutoGrow) {
            input.__chatAutoGrow = true;
            input.addEventListener('input', autoGrowChatInput);
        }
        syncChatModelTag();
        decorateChatMessages();
        return true;
    }

    // Existing header controls (Chat/TUI mode, status dot, clear /
    // history / debug / close) move into the page-head's right side
    // as small buttons; placeholders mark where they return to.
    function moveChatHeadTools() {
        var tools = document.getElementById('chat-head-tools');
        if (!tools || chatMovedNodes.length) return;
        ['ai-mode-selector', 'ai-status-dot'].forEach(function (id) {
            var node = document.getElementById(id);
            if (!node || !node.parentNode) return;
            var placeholder = document.createComment('chat-head:' + id);
            node.parentNode.insertBefore(placeholder, node);
            tools.insertBefore(node, tools.firstChild);
            chatMovedNodes.push({ node: node, placeholder: placeholder });
        });
        var actions = document.querySelector('#ai-panel .ai-header-actions');
        if (actions && actions.parentNode) {
            // Expand-to-fullscreen is meaningless inside the full
            // view; CSS hides it there and only there.
            actions.querySelectorAll('button').forEach(function (btn) {
                if ((btn.getAttribute('onclick') || '')
                    .indexOf('toggleAiExpand') !== -1) {
                    btn.classList.add('chat-fullview-hide');
                }
            });
            var placeholder = document.createComment('chat-head:actions');
            actions.parentNode.insertBefore(placeholder, actions);
            tools.appendChild(actions);
            chatMovedNodes.push({ node: actions, placeholder: placeholder });
        }
    }

    function restoreChatHeadTools() {
        chatMovedNodes.forEach(function (entry) {
            if (entry.placeholder.parentNode) {
                entry.placeholder.parentNode
                    .insertBefore(entry.node, entry.placeholder);
                entry.placeholder.remove();
            }
        });
        chatMovedNodes = [];
    }

    function enterChatFullView() {
        if (chatFullView) return;
        if (!ensureChatChrome()) return;
        chatFullView = true;
        chatNavLatched = true;
        document.body.classList.add('chat-fullview');
        var panel = document.getElementById('ai-panel');
        chatSavedPanel = {
            display: panel.style.display,
            mobileOpen: panel.classList.contains('mobile-open')
        };
        if (window.innerWidth <= 768) {
            panel.classList.add('mobile-open');
        } else {
            panel.style.display = 'flex';
        }
        moveChatHeadTools();
        refreshDynamicChatSuggestions();
        var input = document.getElementById('ai-input');
        var sendBtn = document.getElementById('send-btn');
        if (input && !chatSavedInput) {
            chatSavedInput = {
                placeholder: input.getAttribute('placeholder'),
                rows: input.getAttribute('rows'),
                sendLabel: sendBtn ? sendBtn.textContent : null
            };
            input.setAttribute('placeholder', CHAT_PLACEHOLDER);
            input.setAttribute('rows', '1');
            input.setAttribute('aria-label', 'AI에게 질문');
            if (sendBtn) sendBtn.textContent = '보내기';
        }
        autoGrowChatInput();
        decorateChatMessages();
        syncChatModelTag();
        syncShellNav();
    }

    // forToggle: the wrapped toggleAIPanel() runs right after and
    // flips the panel from open to closed, so leave it open here.
    // Otherwise restore the panel state from before the full view;
    // the navigation that follows may still override it (overview
    // hides the panel, resource screens restore it per preference).
    function exitChatFullView(forToggle) {
        if (!chatFullView) return;
        chatFullView = false;
        chatNavLatched = false;
        document.body.classList.remove('chat-fullview');
        restoreChatHeadTools();
        var input = document.getElementById('ai-input');
        var sendBtn = document.getElementById('send-btn');
        if (input && chatSavedInput) {
            if (chatSavedInput.placeholder === null) {
                input.removeAttribute('placeholder');
            } else {
                input.setAttribute('placeholder', chatSavedInput.placeholder);
            }
            if (chatSavedInput.rows === null) input.removeAttribute('rows');
            else input.setAttribute('rows', chatSavedInput.rows);
            input.removeAttribute('aria-label');
            input.style.height = '';
            if (sendBtn && chatSavedInput.sendLabel !== null) {
                sendBtn.textContent = chatSavedInput.sendLabel;
            }
            chatSavedInput = null;
        }
        var panel = document.getElementById('ai-panel');
        if (panel && chatSavedPanel && !forToggle) {
            panel.style.display = chatSavedPanel.display;
            panel.classList.toggle('mobile-open', chatSavedPanel.mobileOpen);
        }
        chatSavedPanel = null;
        syncShellNav();
    }

    window.shellNavChat = function () {
        if (typeof window.closeMobileSidebar === 'function') {
            window.closeMobileSidebar();
        }
        enterChatFullView();
        var input = document.getElementById('ai-input');
        if (input && chatFullView) input.focus();
    };
    window.exitChatFullView = exitChatFullView;

    window.syncShellNav = syncShellNav;

    // Wrap the existing navigation entry points so every path into a
    // screen (nav clicks, command palette, search, deep links inside
    // views) re-syncs the shell. Originals run first and untouched.
    var WRAPPED = [
        'showOverviewPanel', 'switchResource', 'switchToCRD', 'showTopology',
        'showCustomView', 'showMockupView', 'showAuditLogs',
        'showSettings', 'closeSettings', 'toggleAIPanel'
    ];

    function wrapNavigation() {
        WRAPPED.forEach(function (name) {
            var original = window[name];
            if (typeof original !== 'function' || original.__shellNavWrapped) return;
            var wrapped = function () {
                // Leaving for another screen exits the chat full view
                // first (CSS-only hiding, so the target screen's own
                // show/hide logic then runs on untouched inline
                // styles). Settings is a modal over the chat and
                // keeps it; toggleAIPanel from inside the full view
                // (header close, sidebar toggle) exits and then
                // closes the panel as it always did. Opening the
                // panel from elsewhere (incident "AI에게 더 묻기")
                // never enters the full view.
                if (chatFullView && name !== 'showSettings' &&
                    name !== 'closeSettings') {
                    exitChatFullView(name === 'toggleAIPanel');
                }
                var result = original.apply(this, arguments);
                if (name !== 'toggleAIPanel' && name !== 'showSettings' &&
                    name !== 'closeSettings') {
                    chatNavLatched = false;
                }
                syncShellNav();
                if (name === 'showAuditLogs') {
                    // Legacy audit container: no currentResource of its
                    // own, but it is the 감사 로그 screen.
                    var subnav = document.getElementById('resource-subnav');
                    if (subnav) subnav.classList.add('subnav-hidden');
                    setActiveNav('audit');
                }
                return result;
            };
            wrapped.__shellNavWrapped = true;
            window[name] = wrapped;
        });
    }

    /* -------- sidebar operator row + PROD badge mirrors -------- */

    function syncOperator() {
        var badge = document.getElementById('user-badge');
        var name = badge ? badge.textContent.trim() : '';
        if (!name) return;
        var nameEl = document.getElementById('operator-name');
        var avatarEl = document.getElementById('operator-avatar');
        var roleEl = document.getElementById('operator-role');
        if (nameEl) nameEl.textContent = name;
        if (avatarEl) avatarEl.textContent = name.charAt(0);
        var role = '';
        try {
            if (typeof currentUser !== 'undefined' && currentUser) role = currentUser.role || '';
        } catch (e) { /* not logged in yet */ }
        if (roleEl) roleEl.textContent = role === 'admin' ? '승인자 · cluster-admin' : '운영자';
    }

    function syncProdBadge() {
        var nameEl = document.getElementById('cluster-name');
        var badge = document.getElementById('cluster-prod-badge');
        if (!nameEl || !badge) return;
        // Same prod-context heuristic as isProdContextName in app.js.
        // 설정 > 화면 > 프로덕션 경고 표시를 끄면 배지도 숨긴다.
        var prodWarnOff = false;
        try { prodWarnOff = localStorage.getItem('k13d_prod_warn') === 'false'; } catch (e) { /* ignore */ }
        badge.hidden = prodWarnOff ||
            !/(^|[-_/])(prod|production)([-_/]|$)/i.test(nameEl.textContent.trim());
    }

    function observe(el, options, callback) {
        if (!el || typeof MutationObserver === 'undefined') return;
        new MutationObserver(callback).observe(el, options);
    }

    // The mockup is dark-first (html[data-theme="dark"]); app.js
    // initTheme() defaults to light when nothing is saved, which made
    // the whole shell read as a different design from the mockup.
    // Respect an explicit saved choice, otherwise start dark.
    function applyMockupDefaultTheme() {
        try {
            if (localStorage.getItem('k13d_theme')) return;
        } catch (e) { /* storage unavailable: still default dark */ }
        document.documentElement.setAttribute('data-theme', 'dark');
        if (typeof window.updateThemeIcon === 'function') window.updateThemeIcon();
    }

    function syncClusterMenuAria() {
        var btn = document.getElementById('cluster-btn');
        var menu = document.getElementById('cluster-dropdown');
        if (btn && menu) {
            btn.setAttribute('aria-expanded',
                menu.classList.contains('active') ? 'true' : 'false');
        }
    }

    function syncTopbarPolicyStatus(policy) {
        var btn = document.getElementById('policy-status-btn');
        if (!btn) return;
        var span = btn.querySelector('span');
        var dot = btn.querySelector('.dot');
        if (!span) return;
        if (!policy) return;
        var mode = policy.require_approval_for_write ? 'ask 모드' : 'allow 모드';
        var stateLabel = policy.block_dangerous ? '활성' : '완화';
        span.innerHTML = '정책 게이트 <strong>' + stateLabel + '</strong> · ' + mode;
        if (dot) {
            dot.className = 'dot ' + (policy.require_approval_for_write ? 'green' : 'amber');
        }
    }

    function fetchInitialPolicyStatus() {
        if (typeof window.fetchWithAuth !== 'function') return;
        window.fetchWithAuth('/api/settings/tool-approval', { silentErrors: true })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (data) { if (data) syncTopbarPolicyStatus(data); })
            .catch(function () { /* ignore before login */ });
    }

    window.syncTopbarPolicyStatus = syncTopbarPolicyStatus;

    function init() {
        applyMockupDefaultTheme();
        wrapNavigation();
        syncShellNav();
        syncOperator();
        syncProdBadge();
        syncClusterMenuAria();
        fetchInitialPolicyStatus();
        observe(document.getElementById('cluster-dropdown'),
            { attributes: true, attributeFilter: ['class'] }, syncClusterMenuAria);

        observe(document.getElementById('settings-modal'),
            { attributes: true, attributeFilter: ['class', 'style'] }, syncShellNav);
        observe(document.getElementById('ai-panel'),
            { attributes: true, attributeFilter: ['class', 'style'] }, function () {
                if (!aiPanelOpen()) {
                    chatNavLatched = false;
                    // Panel closed by a path that bypassed the wrapped
                    // navigation: never leave a blank full view behind.
                    if (chatFullView) exitChatFullView();
                }
                syncShellNav();
            });
        ensureChatChrome();
        observe(document.getElementById('ai-messages'),
            { childList: true, subtree: true }, decorateChatMessages);
        observe(document.getElementById('ai-model-badge'),
            { childList: true, characterData: true, subtree: true,
              attributes: true, attributeFilter: ['title'] },
            syncChatModelTag);
        // TUI mode hides the input row (setAIMode); hide the chips too.
        observe(document.getElementById('ai-tui-panel'),
            { attributes: true, attributeFilter: ['style'] }, function () {
                var tui = document.getElementById('ai-tui-panel');
                var panel = document.getElementById('ai-panel');
                if (tui && panel) {
                    panel.classList.toggle('chat-tui-mode',
                        tui.style.display !== 'none' && tui.style.display !== '');
                }
            });
        observe(document.getElementById('user-badge'),
            { childList: true, characterData: true, subtree: true }, syncOperator);
        observe(document.getElementById('cluster-name'),
            { childList: true, characterData: true, subtree: true }, syncProdBadge);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
