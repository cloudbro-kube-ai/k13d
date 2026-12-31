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
        if (!group) return 'Navigation';
        var title = group.querySelector('.menu-group-title-text');
        var text = title ? title.textContent.trim() : '';
        return text || 'Navigation';
    }

    function buildCommands() {
        var cmds = [];

        cmds.push({
            id: 'nav:overview',
            label: "Today's Cluster (Home)",
            group: 'Navigation',
            keywords: 'home overview dashboard today cluster',
            run: function () { if (typeof showOverviewPanel === 'function') showOverviewPanel(); }
        });

        document.querySelectorAll('#resource-subnav .menu-item').forEach(function (item) {
            var labelEl = item.querySelector('.menu-item-text');
            var label = (labelEl ? labelEl.textContent : item.textContent).trim();
            if (!label) return;
            var resource = item.getAttribute('data-resource') || label.toLowerCase();
            cmds.push({
                id: 'nav:' + resource,
                label: label,
                group: groupTitleOf(item),
                keywords: resource.replace(/[-_]/g, ' '),
                run: function () { item.click(); }
            });
        });

        document.querySelectorAll('#mainNav .nav-item').forEach(function (item) {
            var view = item.getAttribute('data-view');
            // 홈/리소스/토폴로지/설정 already have commands above or below.
            if (['approvals', 'incident', 'policy', 'audit', 'mcp', 'chat'].indexOf(view) === -1) return;
            var labelEl = item.querySelector('.nav-text');
            var label = (labelEl ? labelEl.textContent : item.textContent).trim();
            if (!label) return;
            cmds.push({
                id: 'nav:mv-' + view,
                label: label,
                group: view === 'mcp' || view === 'chat' ? '클러스터' : '운영 게이트',
                keywords: view,
                run: function () { item.click(); }
            });
        });

        cmds.push({
            id: 'action:theme',
            label: 'Toggle Theme (Light/Dark)',
            group: 'Actions',
            keywords: 'theme dark light mode appearance',
            run: function () {
                if (typeof applyTheme !== 'function') return;
                var current = document.documentElement.getAttribute('data-theme');
                applyTheme(current === 'dark' ? 'light' : 'dark');
            }
        });
        cmds.push({
            id: 'action:settings',
            label: 'Open Settings',
            group: 'Actions',
            keywords: 'settings preferences config',
            run: function () { if (typeof showSettings === 'function') showSettings(); }
        });
        cmds.push({
            id: 'action:refresh',
            label: 'Refresh Data',
            group: 'Actions',
            keywords: 'refresh reload update',
            run: function () { if (typeof refreshData === 'function') refreshData(); }
        });
        cmds.push({
            id: 'action:sidebar',
            label: 'Toggle Sidebar',
            group: 'Actions',
            keywords: 'sidebar menu navigation panel',
            run: function () { if (typeof toggleSidebar === 'function') toggleSidebar(); }
        });
        cmds.push({
            id: 'action:ai',
            label: 'Ask AI',
            group: 'Actions',
            keywords: 'ai chat question assistant llm',
            run: function () {
                var aiInput = document.getElementById('ai-input');
                if (aiInput) aiInput.focus();
            }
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
            '<div class="cmdk-dialog" role="dialog" aria-modal="true" aria-label="Command palette">' +
            '  <input class="cmdk-input" type="text" placeholder="Search screens, resources, actions..."' +
            '         role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-autocomplete="list" />' +
            '  <ul class="cmdk-list" id="cmdk-list" role="listbox"></ul>' +
            '  <div class="cmdk-footer"><span>↑↓ navigate</span><span>Enter run</span><span>Esc close</span></div>' +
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
            empty.textContent = 'No matching commands';
            listEl.appendChild(empty);
            return;
        }

        var lastGroup = null;
        filtered.forEach(function (entry, idx) {
            var groupLabel = entry.recent ? 'Recent' : entry.cmd.group;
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
