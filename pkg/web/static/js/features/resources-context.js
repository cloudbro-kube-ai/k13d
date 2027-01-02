/**
 * Resources View — Mockup 3-tab bar (Pods / Deployments / Services) +
 * "더보기 ▾" dropdown for all 22+ K8s resources & CRDs + sticky inline
 * right Context Panel (#resource-context-panel) wired to real K8s APIs
 * (events, pod logs, YAML detail modal, AI chat, Incident view).
 */
(function () {
    'use strict';

    var PRIMARY_TABS = ['pods', 'deployments', 'services'];
    var ctxReqSeq = 0;
    var activeItem = null;

    var GROUP_LABELS = {
        WORKLOADS: '워크로드',
        NETWORK: '네트워크',
        'CONFIG & STORAGE': '설정 · 스토리지',
        CLUSTER: '클러스터 · RBAC',
        'CUSTOM RESOURCES': '커스텀 리소스 (CRD)',
        VISUALIZATION: '추가 시각화',
        MONITORING: '모니터링'
    };

    function esc(v) {
        if (typeof escapeHtml === 'function') return escapeHtml(String(v == null ? '' : v));
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function currentKey() {
        try {
            return typeof currentResource !== 'undefined' ? String(currentResource || '') : 'pods';
        } catch (e) {
            return 'pods';
        }
    }

    function prettyResourceTitle(key) {
        if (!key) return '리소스';
        if (key.indexOf('crd:') === 0) return key.slice(4);
        var item = document.querySelector('#resource-subnav .menu-item[data-resource="' + key + '"] .menu-item-text');
        if (item && item.textContent.trim()) return item.textContent.trim();
        return key.charAt(0).toUpperCase() + key.slice(1);
    }

    /* ---------------- More dropdown (all 22+ K8s resources + CRDs) ---------------- */

    function buildMoreMenu() {
        var menu = document.getElementById('res-more-menu');
        var subnav = document.getElementById('resource-subnav');
        if (!menu || !subnav) return;

        var activeKey = currentKey();
        var html = '';
        subnav.querySelectorAll('.menu-group').forEach(function (group) {
            var titleEl = group.querySelector('.menu-group-title-text');
            var rawTitle = titleEl ? titleEl.textContent.trim().toUpperCase() : '';
            var groupLabel = GROUP_LABELS[rawTitle] || rawTitle || '기타';
            var items = [];

            group.querySelectorAll('.menu-item').forEach(function (item) {
                if (item.style.display === 'none' || item.hidden) return;
                // Skip experimental items if hidden by CSS
                var cs = window.getComputedStyle ? getComputedStyle(item) : null;
                if (cs && cs.display === 'none') return;

                var res = item.getAttribute('data-resource') || '';
                if (PRIMARY_TABS.indexOf(res) !== -1 || res === 'topology') return;

                var textEl = item.querySelector('.menu-item-text');
                var label = (textEl ? textEl.textContent : item.textContent).trim();
                if (!label) return;
                var countEl = item.querySelector('.menu-item-count');
                var count = countEl ? countEl.textContent.trim() : '';
                var isActive = (res && res === activeKey) ||
                    (activeKey.indexOf('crd:') === 0 && label === activeKey.slice(4));

                items.push({
                    label: label,
                    count: count,
                    active: isActive,
                    sourceEl: item
                });
            });

            if (!items.length) return;
            html += '<div class="res-more-group"><div class="res-more-group-title">' + esc(groupLabel) + '</div><div class="res-more-grid">';
            items.forEach(function (entry, idx) {
                html += '<button type="button" class="res-more-item' + (entry.active ? ' active' : '') + '" role="menuitem" data-group-idx="' + esc(groupLabel) + '" data-item-label="' + esc(entry.label) + '">' +
                    '<span class="res-more-item-name">' + esc(entry.label) + '</span>' +
                    (entry.count && entry.count !== '0' ? '<span class="res-more-item-count">' + esc(entry.count) + '</span>' : '') +
                    '</button>';
            });
            html += '</div></div>';
        });

        menu.innerHTML = html || '<div class="res-more-empty">추가 리소스가 없습니다.</div>';

        // Wire click handlers directly to the underlying #resource-subnav .menu-item
        var subnavItems = Array.prototype.slice.call(subnav.querySelectorAll('.menu-item'));
        menu.querySelectorAll('.res-more-item').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var targetLabel = btn.getAttribute('data-item-label');
                var match = subnavItems.find(function (el) {
                    var t = el.querySelector('.menu-item-text');
                    return ((t ? t.textContent : el.textContent) || '').trim() === targetLabel;
                });
                closeResourceMoreMenu();
                if (match) match.click();
            });
        });
    }

    function closeResourceMoreMenu() {
        var menu = document.getElementById('res-more-menu');
        var btn = document.getElementById('res-more-btn');
        if (menu) menu.hidden = true;
        if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    window.toggleResourceMoreMenu = function (event) {
        if (event) event.stopPropagation();
        var menu = document.getElementById('res-more-menu');
        var btn = document.getElementById('res-more-btn');
        if (!menu || !btn) return;
        var willOpen = menu.hidden;
        if (willOpen) {
            buildMoreMenu();
            menu.hidden = false;
            btn.setAttribute('aria-expanded', 'true');
        } else {
            closeResourceMoreMenu();
        }
    };

    document.addEventListener('click', function (e) {
        var wrap = document.getElementById('res-more-wrap');
        if (wrap && !wrap.contains(e.target)) {
            closeResourceMoreMenu();
        }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeResourceMoreMenu();
    });

    function syncTabs() {
        var key = currentKey();
        var isPrimary = PRIMARY_TABS.indexOf(key) !== -1;

        document.querySelectorAll('#res-tabs-bar [data-res-tab]').forEach(function (btn) {
            var active = btn.getAttribute('data-res-tab') === key;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });

        var moreBtn = document.getElementById('res-more-btn');
        var moreLabel = document.getElementById('res-more-label');
        if (moreBtn && moreLabel) {
            moreBtn.classList.toggle('active', !isPrimary);
            moreLabel.textContent = isPrimary ? '더보기' : prettyResourceTitle(key);
        }

        // Mirror counts from subnav
        PRIMARY_TABS.forEach(function (res) {
            var src = document.getElementById(res + '-count');
            var dst = document.getElementById('tab-count-' + res);
            if (src && dst) {
                var val = src.textContent.trim();
                dst.textContent = val && val !== '0' ? val : '';
            }
        });

        var kindEl = document.getElementById('res-ctx-kind');
        if (kindEl) kindEl.textContent = prettyResourceTitle(key);
    }

    /* ---------------- Sticky Right Context Panel (#resource-context-panel) ---------------- */

    function inferStatusMeta(item) {
        var raw = String(item.status || item.phase || item.state || '').trim();
        var lower = raw.toLowerCase();
        if (!raw) {
            if (typeof item.ready === 'string' && item.ready.indexOf('/') !== -1) {
                var parts = item.ready.split('/');
                if (parts[0] === parts[1] && Number(parts[1]) > 0) return { cls: 'ok', text: '정상 (' + item.ready + ')' };
                return { cls: 'warn', text: '준비 중 (' + item.ready + ')' };
            }
            return { cls: 'ok', text: '활성' };
        }
        if (/crash|oom|error|fail|notready|backoff|evict|unhealthy|invalid|terminated/.test(lower)) {
            return { cls: 'bad', text: raw };
        }
        if (/pending|creating|terminating|warn|progress|unknown|waiting/.test(lower)) {
            return { cls: 'warn', text: raw };
        }
        return { cls: 'ok', text: raw };
    }

    function buildKeyValues(resource, item) {
        var pairs = [];
        var add = function (k, v) {
            if (v === undefined || v === null || v === '' || v === '-') return;
            pairs.push([k, String(v)]);
        };
        add('네임스페이스', item.namespace || '클러스터 범위');
        add('상태', item.status || item.phase);
        add('Ready', item.ready);
        if (item.restarts !== undefined && item.restarts !== null) add('재시작', item.restarts + '회');
        add('노드', item.node);
        add('IP', item.ip || item.clusterIP || item.externalIP);
        add('타입', item.type);
        add('포트', item.ports);
        add('이미지', item.images || item.image);
        add('셀렉터', item.selector);
        add('경과 시간', item.age);
        return pairs.slice(0, 8);
    }

    function buildAiSummaryText(resource, item, statusMeta) {
        var name = item.name || '리소스';
        if (statusMeta.cls === 'bad') {
            return name + ' 리소스가 비정상(' + statusMeta.text + ') 상태입니다. 아래 이벤트와 로그를 확인하거나 AI에게 원인 분석을 요청하세요.';
        }
        if (statusMeta.cls === 'warn') {
            return name + ' 리소스가 주의(' + statusMeta.text + ') 상태입니다. 스케줄링 또는 롤아웃 진행 상황을 확인해 보세요.';
        }
        if (Number(item.restarts) > 0) {
            return '현재 실행 중이지만 재시작 이력(' + item.restarts + '회)이 있습니다. 최근 로그로 이전 종료 원인을 점검할 수 있습니다.';
        }
        return '정상 범위로 동작 중입니다. 상세 YAML이나 연결된 리소스는 아래 상세 버튼으로 확인할 수 있습니다.';
    }

    function openContextAskAI() {
        if (!activeItem) return;
        var res = prettyResourceTitle(currentKey());
        var ns = activeItem.namespace ? activeItem.namespace + ' 네임스페이스의 ' : '';
        var prompt = ns + res + ' "' + activeItem.name + '" 상태를 분석하고 이상 징후나 개선할 점이 있는지 알려줘.';
        if (typeof window.shellNavChat === 'function') {
            window.shellNavChat();
        }
        var input = document.getElementById('ai-input');
        if (input) {
            input.value = typeof window.k13dTranslateText === 'function'
                ? window.k13dTranslateText(prompt)
                : prompt;
            input.focus();
        }
    }

    function openContextIncident() {
        if (!activeItem) return;
        if (typeof window.showMockupView === 'function') {
            window.showMockupView('incident');
            if (typeof window.selectMockupIncidentByResource === 'function') {
                setTimeout(function () {
                    window.selectMockupIncidentByResource(activeItem.name, activeItem.namespace || '', '');
                }, 250);
            }
        }
    }

    window.selectResourceContext = function (item) {
        activeItem = item;
        var body = document.getElementById('res-ctx-body');
        var kindEl = document.getElementById('res-ctx-kind');
        if (!body) return;
        var resKey = currentKey();
        if (kindEl) kindEl.textContent = prettyResourceTitle(resKey);

        if (!item) {
            body.innerHTML = '<div class="res-ctx-empty">목록에서 리소스를 선택하면 상태, 이벤트, 최근 로그가 여기에 표시됩니다.</div>';
            return;
        }

        var seq = ++ctxReqSeq;
        var st = inferStatusMeta(item);
        var kvs = buildKeyValues(resKey, item);
        var summary = buildAiSummaryText(resKey, item, st);
        var isPod = resKey === 'pods';

        body.innerHTML =
            '<div class="res-ctx-card">' +
            '  <div class="res-ctx-top">' +
            '    <span class="res-ctx-pill ' + st.cls + '"><span class="res-dot ' + st.cls + '"></span>' + esc(st.text) + '</span>' +
            (item.age ? '<span class="res-ctx-age">' + esc(item.age) + '</span>' : '') +
            '  </div>' +
            '  <div class="res-ctx-title" title="' + esc(item.name) + '">' + esc(item.name) + '</div>' +
            '  <div class="res-ctx-sub">' + esc(item.namespace ? item.namespace + ' 네임스페이스' : '클러스터 범위') + ' · ' + esc(prettyResourceTitle(resKey)) + '</div>' +
            '  <div class="res-ctx-block">' +
            '    <div class="res-ctx-label">상태 요약</div>' +
            '    <div class="res-ctx-kv">' +
            kvs.map(function (kv) {
                return '<div class="res-kv-row"><span>' + esc(kv[0]) + '</span><code>' + esc(kv[1]) + '</code></div>';
            }).join('') +
            '    </div>' +
            '  </div>' +
            '  <div class="res-ctx-block">' +
            '    <div class="res-ctx-label">AI 진단 가이드</div>' +
            '    <p class="res-ctx-text">' + esc(summary) + '</p>' +
            '  </div>' +
            '  <div class="res-ctx-block">' +
            '    <div class="res-ctx-label">최근 이벤트</div>' +
            '    <div class="res-ctx-events" id="res-ctx-events"><span class="res-ctx-muted">이벤트를 불러오는 중…</span></div>' +
            '  </div>' +
            (isPod ? (
                '  <div class="res-ctx-block">' +
                '    <div class="res-ctx-label">최근 로그 (15줄)</div>' +
                '    <pre class="res-ctx-logbox" id="res-ctx-logs">로그를 불러오는 중…</pre>' +
                '  </div>'
            ) : '') +
            '  <div class="res-ctx-actions">' +
            '    <button type="button" class="btn small approve" id="res-ctx-ask-ai">AI에게 묻기</button>' +
            '    <button type="button" class="btn small" id="res-ctx-open-detail">상세 · YAML</button>' +
            '    <button type="button" class="btn small" id="res-ctx-open-incident">인시던트</button>' +
            '  </div>' +
            '</div>';

        var askBtn = document.getElementById('res-ctx-ask-ai');
        if (askBtn) askBtn.addEventListener('click', openContextAskAI);
        var detailBtn = document.getElementById('res-ctx-open-detail');
        if (detailBtn) detailBtn.addEventListener('click', function () {
            if (typeof window.showResourceDetail === 'function') window.showResourceDetail(item);
        });
        var incBtn = document.getElementById('res-ctx-open-incident');
        if (incBtn) incBtn.addEventListener('click', openContextIncident);

        // Fetch live K8s events
        if (typeof fetchWithAuth === 'function') {
            var nsParam = encodeURIComponent(item.namespace || '');
            fetchWithAuth('/api/k8s/events?namespace=' + nsParam, { silentErrors: true })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (data) {
                    if (seq !== ctxReqSeq) return;
                    var evEl = document.getElementById('res-ctx-events');
                    if (!evEl) return;
                    var all = (data && data.items) || [];
                    var related = typeof getRelatedEvents === 'function'
                        ? getRelatedEvents(all, resKey, item)
                        : all.filter(function (e) {
                            return (e.objectName || e.involvedObject?.name || '').indexOf(item.name) !== -1;
                        });
                    if (!related.length) {
                        evEl.innerHTML = '<span class="res-ctx-muted">최근 이벤트가 없습니다.</span>';
                        return;
                    }
                    evEl.innerHTML = related.slice(0, 5).map(function (ev) {
                        var isWarn = String(ev.type || '').toLowerCase() === 'warning';
                        return '<div class="res-ctx-ev ' + (isWarn ? 'warn' : 'ok') + '">' +
                            '<div class="res-ctx-ev-head"><strong>' + esc(ev.reason || ev.type || 'Event') + '</strong><span>' + esc(ev.lastSeen || ev.age || '') + '</span></div>' +
                            '<div class="res-ctx-ev-msg">' + esc(ev.message || '') + '</div></div>';
                    }).join('');
                })
                .catch(function () {
                    if (seq !== ctxReqSeq) return;
                    var evEl = document.getElementById('res-ctx-events');
                    if (evEl) evEl.innerHTML = '<span class="res-ctx-muted">이벤트를 불러오지 못했습니다.</span>';
                });

            if (isPod && item.namespace && item.name) {
                var logUrl = '/api/pods/' + encodeURIComponent(item.namespace) + '/' +
                    encodeURIComponent(item.name) + '/logs?tailLines=15&follow=false';
                fetchWithAuth(logUrl, { silentErrors: true })
                    .then(function (r) { return r.ok ? r.text() : ''; })
                    .then(function (text) {
                        if (seq !== ctxReqSeq) return;
                        var logEl = document.getElementById('res-ctx-logs');
                        if (!logEl) return;
                        var trimmed = (text || '').trim();
                        logEl.textContent = trimmed ? trimmed : '(출력된 로그가 없습니다)';
                    })
                    .catch(function () {
                        if (seq !== ctxReqSeq) return;
                        var logEl = document.getElementById('res-ctx-logs');
                        if (logEl) logEl.textContent = '(로그를 불러오지 못했습니다)';
                    });
            }
        }
    };

    function autoSelectFirstRow() {
        var tbody = document.getElementById('table-body');
        if (!tbody) return;
        var rows = tbody.querySelectorAll('tr[data-index]');
        if (!rows.length) {
            window.selectResourceContext(null);
            return;
        }
        // Keep current selection if still in table
        var existingSelected = tbody.querySelector('tr.selected[data-index]');
        var targetRow = existingSelected || rows[0];
        if (!existingSelected && typeof cachedData !== 'undefined' && Array.isArray(cachedData)) {
            // Prefer first abnormal resource like mockup
            for (var i = 0; i < rows.length; i++) {
                var idx = parseInt(rows[i].dataset.index || '', 10);
                var candidate = !Number.isNaN(idx) ? cachedData[idx] : null;
                if (candidate && inferStatusMeta(candidate).cls !== 'ok') {
                    targetRow = rows[i];
                    break;
                }
            }
        }
        var targetIdx = parseInt(targetRow.dataset.index || '', 10);
        var item = (typeof cachedData !== 'undefined' && Array.isArray(cachedData) && !Number.isNaN(targetIdx))
            ? cachedData[targetIdx] : null;
        if (item) {
            if (!existingSelected) targetRow.classList.add('selected');
            if (!activeItem || activeItem.name !== item.name || activeItem.namespace !== item.namespace) {
                window.selectResourceContext(item);
            }
        }
    }

    function init() {
        syncTabs();
        if (typeof window.switchResource === 'function' && !window.switchResource.__resTabsWrapped) {
            var origSwitch = window.switchResource;
            var wrapped = function () {
                var ret = origSwitch.apply(this, arguments);
                activeItem = null;
                syncTabs();
                return ret;
            };
            wrapped.__resTabsWrapped = true;
            window.switchResource = wrapped;
        }
        if (typeof window.switchToCRD === 'function' && !window.switchToCRD.__resTabsWrapped) {
            var origCRD = window.switchToCRD;
            var wrappedCRD = function () {
                var ret = origCRD.apply(this, arguments);
                activeItem = null;
                syncTabs();
                return ret;
            };
            wrappedCRD.__resTabsWrapped = true;
            window.switchToCRD = wrappedCRD;
        }

        // Observe count updates & table renders
        if (typeof MutationObserver !== 'undefined') {
            var subnav = document.getElementById('resource-subnav');
            if (subnav) {
                new MutationObserver(syncTabs).observe(subnav, { childList: true, subtree: true, characterData: true });
            }
            var tbody = document.getElementById('table-body');
            if (tbody) {
                var autoTimer = null;
                new MutationObserver(function () {
                    clearTimeout(autoTimer);
                    autoTimer = setTimeout(autoSelectFirstRow, 60);
                }).observe(tbody, { childList: true });
            }
        }
    }

    window.syncResourceTabs = syncTabs;
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
