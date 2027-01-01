/**
 * Command Palette (#151)
 * Cmd+K (macOS) / Ctrl+K (Windows·Linux) opens a fuzzy-search palette
 * for screen/resource navigation and common actions, from any screen.
 *
 * Navigation commands are built from the resource subnav .menu-item
 * elements (#resource-subnav, the former sidebar menu groups) plus the
 * mockup sidebar nav entries that have no subnav item (운영 게이트 /
 * MCP 연결 / AI 대화), so new menus (including dynamic CRD items)
 * appear here automatically and reuse the exact same click handlers.
 * Subnav items are read from the DOM even while the subnav is hidden
 * on non-cluster screens; clicking one navigates and shell-nav.js
 * reveals the subnav again.
 */
(function () {
    'use strict';

    var RECENT_KEY = 'k13d_palette_recent';
    var RECENT_LIMIT = 5;

    var overlay = null;
    var input = null;
    var listEl = null;
    var commands = [];
    var filtered = [];
    var selectedIndex = 0;
    var lastFocused = null;

    function isEditable(el) {
        if (!el) return false;
        var tag = (el.tagName || '').toLowerCase();
        return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    }

    function loadRecent() {
        try {
            var raw = localStorage.getItem(RECENT_KEY);
            var parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function saveRecent(id) {
        try {
            var recent = loadRecent().filter(function (r) { return r !== id; });
            recent.unshift(id);
            localStorage.setItem(RECENT_KEY, JSON.stringify(recent.slice(0, RECENT_LIMIT)));
        } catch (e) { /* localStorage unavailable: recent list is best-effort */ }
    }

    function groupTitleOf(item) {
        var group = item.closest ? item.closest('.menu-group') : null;
        if (!group) return '클러스터 리소스';
        var title = group.querySelector('.menu-group-title-text');
        var text = title ? title.textContent.trim().toUpperCase() : '';
        var map = {
            WORKLOADS: '워크로드',
            NETWORK: '네트워크',
            'CONFIG & STORAGE': '설정 · 스토리지',
            CLUSTER: '클러스터',
            'CUSTOM RESOURCES': '커스텀 리소스',
            VISUALIZATION: '시각화',
            MONITORING: '모니터링'
        };
        return map[text] || '클러스터 리소스';
    }

    function buildCommands() {
        var cmds = [];

        var SCREEN_KEYWORDS = {
            dashboard: 'home overview dashboard today cluster 홈 오늘 대시보드',
            approvals: 'approval inbox pending approve 승인 대기 인박스',
            incident: 'incident alert warning event 인시던트 장애 이상징후',
            policy: 'policy gate rules allow ask deny 정책 게이트 규칙',
            audit: 'audit log replay history 감사 로그 이력',
            resources: 'resources pods deployments services 리소스 파드 디플로이먼트',
            topology: 'topology graph map flow 토폴로지 그래프 흐름',
            mcp: 'mcp server tools claude cursor codex 연결 도구',
            chat: 'ai chat assistant llm 대화 질문 어시스턴트',
            settings: 'settings config preferences theme provider 설정 환경 테마'
        };

        document.querySelectorAll('#mainNav .nav-item').forEach(function (item) {
            var view = item.getAttribute('data-view');
            if (!view) return;
            var labelEl = item.querySelector('.nav-text');
            var label = (labelEl ? labelEl.textContent : item.textContent).trim();
            if (!label) return;
            cmds.push({
                id: 'nav:screen:' + view,
                label: label,
                group: '화면 이동',
                keywords: SCREEN_KEYWORDS[view] || view,
                run: function () { item.click(); }
            });
        });

        document.querySelectorAll('#resource-subnav .menu-item').forEach(function (item) {
            if (item.style.display === 'none' || item.hidden) return;
            var labelEl = item.querySelector('.menu-item-text');
            var label = (labelEl ? labelEl.textContent : item.textContent).trim();
            if (!label) return;
            var resource = item.getAttribute('data-resource') || label.toLowerCase();
            if (resource === 'topology') return;
            cmds.push({
                id: 'nav:' + resource,
                label: label,
                group: groupTitleOf(item),
                keywords: resource.replace(/[-_]/g, ' ') + ' 리소스',
                run: function () { item.click(); }
            });
        });

        // Include currently loaded cluster resource instances (top 30) so users can jump straight to a Pod/Deployment.
        try {
            if (typeof allData !== 'undefined' && Array.isArray(allData) && typeof currentResource !== 'undefined') {
                allData.slice(0, 30).forEach(function (res) {
                    if (!res || !res.name) return;
                    var ns = res.namespace ? res.namespace + '/' : '';
                    cmds.push({
                        id: 'item:' + currentResource + ':' + ns + res.name,
                        label: ns + res.name,
                        group: '현재 리소스 (' + currentResource + ')',
                        keywords: [res.name, res.namespace, res.status, currentResource].filter(Boolean).join(' '),
                        run: function () {
                            if (typeof window.selectResourceContext === 'function') {
                                window.selectResourceContext(res);
                            } else if (typeof window.showResourceDetail === 'function') {
                                window.showResourceDetail(res);
                            }
                        }
                    });
                });
            }
        } catch (e) { /* best-effort live items */ }

        cmds.push({
            id: 'action:theme',
            label: '테마 전환 (라이트 / 다크)',
            group: '빠른 실행',
            keywords: 'theme dark light mode appearance 테마 다크 라이트',
            run: function () {
                if (typeof applyTheme !== 'function') return;
                var current = document.documentElement.getAttribute('data-theme');
                applyTheme(current === 'dark' ? 'light' : 'dark');
            }
        });
        cmds.push({
            id: 'action:refresh',
            label: '클러스터 데이터 새로고침',
            group: '빠른 실행',
            keywords: 'refresh reload update 새로고침 갱신',
            run: function () {
                if (typeof manualRefresh === 'function') manualRefresh();
                else if (typeof refreshData === 'function') refreshData();
            }
        });
        cmds.push({
            id: 'action:chat',
            label: 'AI 대화 열기',
            group: '빠른 실행',
            keywords: 'ai chat question assistant llm 질문 대화',
            run: function () {
                if (typeof window.shellNavChat === 'function') {
                    window.shellNavChat();
                } else {
                    var aiInput = document.getElementById('ai-input');
                    if (aiInput) aiInput.focus();
                }
            }
        });
        cmds.push({
            id: 'action:settings',
            label: '설정 열기',
            group: '빠른 실행',
            keywords: 'settings preferences config 설정',
            run: function () { if (typeof showSettings === 'function') showSettings(); }
        });

        return cmds;
    }

    // Subsequence fuzzy match; returns score (higher is better) or -1.
    function fuzzyScore(query, text) {
        if (!query) return 0;
        var q = query.toLowerCase();
        var t = text.toLowerCase();
        var ti = 0;
        var score = 0;
        var streak = 0;
        for (var qi = 0; qi < q.length; qi++) {
            var found = -1;
            for (var i = ti; i < t.length; i++) {
                if (t[i] === q[qi]) { found = i; break; }
            }
            if (found === -1) return -1;
            if (found === ti) { streak++; score += 2 + streak; }
            else { streak = 0; score += 1; }
            if (found === 0 || t[found - 1] === ' ' || t[found - 1] === '-') score += 3;
            ti = found + 1;
        }
        return score;
    }

    function filterCommands(query) {
        var recent = loadRecent();
        if (!query.trim()) {
            var byId = {};
            commands.forEach(function (c) { byId[c.id] = c; });
            var recentCmds = recent
                .map(function (id) { return byId[id]; })
                .filter(Boolean)
                .map(function (c) { return { cmd: c, recent: true }; });
            var rest = commands
                .filter(function (c) { return recent.indexOf(c.id) === -1; })
                .map(function (c) { return { cmd: c, recent: false }; });
            return recentCmds.concat(rest);
        }
        return commands
            .map(function (c) {
                var score = Math.max(
                    fuzzyScore(query, c.label),
                    fuzzyScore(query, c.group + ' ' + c.keywords) - 2
                );
                return { cmd: c, recent: false, score: score };
            })
            .filter(function (r) { return r.score >= 0; })
            .sort(function (a, b) { return b.score - a.score; });
    }

    function ensureDom() {
        if (overlay) return;
        overlay = document.createElement('div');
        overlay.className = 'cmdk-overlay';
        overlay.hidden = true;
        overlay.innerHTML =
            '<div class="cmdk-dialog" role="dialog" aria-modal="true" aria-label="명령 팔레트">' +
            '  <input class="cmdk-input" type="text" placeholder="화면 이동, 리소스 검색, 작업 실행…"' +
            '         role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list" />' +
            '  <ul class="cmdk-list" id="cmdk-list" role="listbox"></ul>' +
            '  <div class="cmdk-footer"><span><kbd>↑↓</kbd> 이동</span><span><kbd>Enter</kbd> 실행</span><span><kbd>Esc</kbd> 닫기</span></div>' +
            '</div>';
        document.body.appendChild(overlay);
        input = overlay.querySelector('.cmdk-input');
        listEl = overlay.querySelector('.cmdk-list');

        overlay.addEventListener('mousedown', function (e) {
            if (e.target === overlay) closePalette();
        });
        input.addEventListener('input', function () { render(input.value); });
        input.addEventListener('keydown', onInputKeydown);
    }

    function render(query) {
        filtered = filterCommands(query);
        selectedIndex = 0;
        listEl.innerHTML = '';

        if (!filtered.length) {
            var empty = document.createElement('li');
            empty.className = 'cmdk-empty';
            empty.textContent = '일치하는 항목이 없습니다';
            listEl.appendChild(empty);
            return;
        }

        var lastGroup = null;
        filtered.forEach(function (entry, idx) {
            var groupLabel = entry.recent ? '최근 사용' : entry.cmd.group;
            if (groupLabel !== lastGroup) {
                lastGroup = groupLabel;
                var header = document.createElement('li');
                header.className = 'cmdk-group';
                header.textContent = groupLabel;
                header.setAttribute('aria-hidden', 'true');
                listEl.appendChild(header);
            }
            var li = document.createElement('li');
            li.className = 'cmdk-item' + (idx === selectedIndex ? ' selected' : '');
            li.setAttribute('role', 'option');
            li.setAttribute('aria-selected', idx === selectedIndex ? 'true' : 'false');
            li.dataset.index = String(idx);

            var label = document.createElement('span');
            label.className = 'cmdk-item-label';
            label.textContent = entry.cmd.label;
            var group = document.createElement('span');
            group.className = 'cmdk-item-group';
            group.textContent = entry.cmd.group;
            li.appendChild(label);
            li.appendChild(group);

            li.addEventListener('mouseenter', function () { select(idx); });
            li.addEventListener('click', function () { runSelected(idx); });
            listEl.appendChild(li);
        });
    }

    function select(idx) {
        selectedIndex = idx;
        listEl.querySelectorAll('.cmdk-item').forEach(function (li) {
            var active = Number(li.dataset.index) === idx;
            li.classList.toggle('selected', active);
            li.setAttribute('aria-selected', active ? 'true' : 'false');
            if (active) li.scrollIntoView({ block: 'nearest' });
        });
    }

    function move(delta) {
        if (!filtered.length) return;
        var next = (selectedIndex + delta + filtered.length) % filtered.length;
        select(next);
    }

    function runSelected(idx) {
        var entry = filtered[idx];
        if (!entry) return;
        saveRecent(entry.cmd.id);
        closePalette();
        entry.cmd.run();
    }

    function onInputKeydown(e) {
        if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        else if (e.key === 'Enter') { e.preventDefault(); runSelected(selectedIndex); }
        else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
    }

    function openPalette() {
        ensureDom();
        commands = buildCommands();
        lastFocused = document.activeElement;
        overlay.hidden = false;
        input.value = '';
        render('');
        input.focus();
    }

    function closePalette() {
        if (!overlay || overlay.hidden) return;
        overlay.hidden = true;
        if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
    }

    function isOpen() {
        return !!overlay && !overlay.hidden;
    }

    document.addEventListener('keydown', function (e) {
        var mod = e.metaKey || e.ctrlKey;
        if (mod && !e.altKey && (e.key === 'k' || e.key === 'K')) {
            // Do not hijack the shortcut while typing in a field
            // (the palette's own input toggles it closed instead).
            if (isEditable(e.target) && e.target !== input) return;
            e.preventDefault();
            if (isOpen()) closePalette(); else openPalette();
        } else if (e.key === 'Escape' && isOpen()) {
            e.preventDefault();
            closePalette();
        }
    });

    window.openCommandPalette = openPalette;
    window.closeCommandPalette = closePalette;
})();
