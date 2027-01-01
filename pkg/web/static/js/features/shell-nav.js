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
 *    operator row and the PROD badge.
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
            var show = isClusterScreen(key);
            subnav.classList.toggle('subnav-hidden', !show);
            subnav.setAttribute('aria-hidden', show ? 'false' : 'true');
        }
        // Settings modal / AI panel sit on top of the current screen;
        // while either is open its nav entry wins, and closing it falls
        // back to the screen underneath via the observers below.
        if (settingsOpen()) { setActiveNav('settings'); return; }
        if (chatNavLatched && aiPanelOpen()) { setActiveNav('chat'); return; }
        var view = navViewFor(key);
        if (view) setActiveNav(view);
    }

    // AI 대화 only claims the active state when opened from the mockup
    // nav; the panel is also open by default next to resource screens,
    // where 리소스 must stay active.
    var chatNavLatched = false;

    window.shellNavResources = function () {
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

    window.shellNavChat = function () {
        // toggleAIPanel() has no force-open argument: only toggle when
        // closed, otherwise just claim the active state and focus.
        if (!aiPanelOpen() && typeof window.toggleAIPanel === 'function') {
            window.toggleAIPanel();
        }
        chatNavLatched = aiPanelOpen();
        syncShellNav();
        var input = document.getElementById('ai-input');
        if (input && chatNavLatched) input.focus();
    };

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
                var result = original.apply(this, arguments);
                if (name !== 'toggleAIPanel') chatNavLatched = false;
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

    function init() {
        applyMockupDefaultTheme();
        wrapNavigation();
        syncShellNav();
        syncOperator();
        syncProdBadge();
        syncClusterMenuAria();
        observe(document.getElementById('cluster-dropdown'),
            { attributes: true, attributeFilter: ['class'] }, syncClusterMenuAria);

        observe(document.getElementById('settings-modal'),
            { attributes: true, attributeFilter: ['class', 'style'] }, syncShellNav);
        observe(document.getElementById('ai-panel'),
            { attributes: true, attributeFilter: ['class', 'style'] }, function () {
                if (!aiPanelOpen()) chatNavLatched = false;
                syncShellNav();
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
