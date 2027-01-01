/**
 * Mockup views — 승인 대기 / 인시던트 / 정책 / 감사 로그 / MCP 연결
 *
 * Adds the five screens that only existed in the full-screen mockup to the
 * real app:
 *  - entry points are the mockup sidebar nav items in index.html
 *    (승인 대기/인시던트/정책/감사 로그/MCP 연결, badge #mv-approvals-badge);
 *    shell-nav.js keeps their active state in sync
 *  - a single .custom-view-container (#mockup-view-container) is injected
 *    into .content-wrapper and registered in customViewIds (shared.js),
 *    so existing navigation (switchResource / showOverviewPanel /
 *    showCustomView / showTopology / showAuditLogs) hides it like every
 *    other custom view.
 *
 * Data wiring:
 *  - 승인 대기: GET /api/approvals + GET /api/access/requests,
 *    POST /api/tool/approve, POST /api/access/approve|deny/{id}
 *    (same endpoints as features/home.js)
 *  - 인시던트: GET /api/k8s/events (Warning) + GET /api/overview
 *  - 감사 로그: GET /api/audit (only_llm / only_errors), 403 -> 빈 상태
 *  - 정책 / MCP 연결: no backend yet. Mockup layout only, clearly marked
 *    "백엔드 연결 예정 (v1.3)"; example content is labelled 예시 and no
 *    control pretends to change real state.
 */
(function () {
    'use strict';

    var CONTAINER_ID = 'mockup-view-container';
    var VIEWS = [
        { key: 'approvals', label: '승인 대기', resource: 'mv-approvals' },
        { key: 'incident', label: '인시던트', resource: 'mv-incident' },
        { key: 'policy', label: '정책', resource: 'mv-policy' },
        { key: 'audit', label: '감사 로그', resource: 'mv-audit' },
        { key: 'mcp', label: 'MCP 연결', resource: 'mv-mcp' }
    ];

    var state = {
        current: null,
        loadSeq: 0,
        approvals: {
            filter: 'pending', // pending | done | all
            items: [],         // normalized pending items
            decided: [],       // decisions made in this session (no history API)
            selectedKey: null,
            deciding: false,
            error: null
        },
        incident: { items: [], overview: null, selectedKey: null, error: null },
        audit: { logs: [], mode: 'all', source: '', query: '', forbidden: false, error: null }
    };

    /* ---------------- helpers ---------------- */

    // Quote-safe escaper (global escapeHtml does not escape quotes, which
    // matters inside attribute values).
    function esc(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function mvFetch(url, options) {
        var opts = options || {};
        if (typeof window.fetchWithAuth === 'function') {
            return window.fetchWithAuth(url, Object.assign({ silentErrors: true }, opts));
        }
        return fetch(url, opts);
    }

    function fmtTime(value) {
        if (!value) return '';
        var d = new Date(value);
        if (Number.isNaN(d.getTime())) return String(value);
        return d.toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function relTime(value) {
        if (!value) return '';
        var d = new Date(value);
        if (Number.isNaN(d.getTime())) return String(value);
        var sec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
        if (sec < 60) return '방금 전';
        if (sec < 3600) return Math.floor(sec / 60) + '분 전';
        if (sec < 86400) return Math.floor(sec / 3600) + '시간 전';
        return Math.floor(sec / 86400) + '일 전';
    }

    function toast(message, type) {
        if (typeof window.showToast === 'function') window.showToast(message, type);
    }

    function copyText(text, message) {
        function done() { toast(message || '복사했습니다.'); }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
        } else {
            fallbackCopy(text);
            done();
        }
    }

    function fallbackCopy(text) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) { /* clipboard unavailable */ }
        ta.remove();
    }

    function loadingHtml(message) {
        return '<div class="mv-loading" role="status">' + esc(message) + '</div>';
    }

    function emptyHtml(title, desc, retryAction) {
        return '<div class="mv-empty"><b>' + esc(title) + '</b>' + esc(desc || '') +
            (retryAction ? '<br><button class="mv-btn mv-small" data-mv-action="' + esc(retryAction) + '">다시 시도</button>' : '') +
            '</div>';
    }

    function pageHead(title, descHtml, rightHtml) {
        return '<div class="mv-page-head"><div><h1>' + esc(title) + '</h1>' +
            '<p class="mv-page-desc">' + descHtml + '</p></div>' +
            (rightHtml ? '<span class="mv-spacer"></span>' + rightHtml : '') + '</div>';
    }

    function plannedBanner(what) {
        return '<div class="mv-banner" role="note"><strong>백엔드 연결 예정 (v1.3)</strong>' +
            '<span>' + esc(what) + ' 아래 내용은 목업 레이아웃과 예시이며, 실제 클러스터·게이트 상태가 아닙니다.</span></div>';
    }

    /* ---------------- DOM injection ---------------- */

    function ensureContainer() {
        var container = document.getElementById(CONTAINER_ID);
        if (container) return container;
        var wrapper = document.querySelector('.content-wrapper');
        if (!wrapper) return null;
        container = document.createElement('div');
        container.className = 'custom-view-container';
        container.id = CONTAINER_ID;
        container.style.display = 'none';
        container.innerHTML = '<div class="mv-scroll" id="mv-scroll"></div>';
        var resizeHandle = document.getElementById('resize-handle');
        if (resizeHandle && resizeHandle.parentNode === wrapper) {
            wrapper.insertBefore(container, resizeHandle);
        } else {
            wrapper.appendChild(container);
        }
        container.addEventListener('click', onContainerClick);
        container.addEventListener('change', onContainerChange);
        container.addEventListener('input', onContainerInput);
        return container;
    }

    // Register with shared.js so hideAllCustomViews() hides this container
    // when the user navigates to any existing screen. Retried on every
    // open in case this file is bundled before shared.js.
    function registerCustomView() {
        try {
            if (typeof customViewIds !== 'undefined' && Array.isArray(customViewIds) &&
                customViewIds.indexOf(CONTAINER_ID) === -1) {
                customViewIds.push(CONTAINER_ID);
            }
        } catch (e) { /* shared.js not loaded yet; manual hiding still applies */ }
    }

    /* ---------------- view switching ---------------- */

    function showMockupView(viewKey) {
        var view = VIEWS.filter(function (v) { return v.key === viewKey; })[0];
        if (!view) return;
        var container = ensureContainer();
        if (!container) return;
        registerCustomView();
        state.current = viewKey;
        state.loadSeq += 1;

        if (typeof window.closeMobileSidebar === 'function') window.closeMobileSidebar();

        // Prefer the existing custom-view switcher (hides main panel,
        // topology, overview and every registered custom view, restores
        // the AI panel per saved preference, sets active menu item).
        if (typeof window.showCustomView === 'function') {
            window.showCustomView(CONTAINER_ID, view.resource);
        } else {
            document.querySelectorAll('.custom-view-container').forEach(function (el) {
                el.style.display = 'none';
            });
            var mainPanel = document.getElementById('main-panel');
            if (mainPanel) mainPanel.style.display = 'none';
            var topology = document.getElementById('topology-container');
            if (topology) topology.style.display = 'none';
            document.querySelectorAll('.menu-item').forEach(function (item) {
                item.classList.toggle('active', item.dataset.resource === view.resource);
            });
            try { currentResource = view.resource; } catch (e) { /* app.js not loaded */ }
            container.style.display = 'flex';
        }
        // showCustomView only activates the menu item when it can find it;
        // make sure ours is marked either way.
        document.querySelectorAll('.menu-item').forEach(function (item) {
            item.classList.toggle('active', item.dataset.resource === view.resource);
        });

        var scroll = document.getElementById('mv-scroll');
        if (scroll) scroll.scrollTop = 0;

        if (viewKey === 'approvals') renderApprovalsPage();
        else if (viewKey === 'incident') renderIncidentPage();
        else if (viewKey === 'policy') renderPolicyPage();
        else if (viewKey === 'audit') renderAuditPage();
        else if (viewKey === 'mcp') renderMcpPage();
    }

    function setBody(html, narrow) {
        var scroll = document.getElementById('mv-scroll');
        if (!scroll) return;
        scroll.innerHTML = '<div class="mv-inner' + (narrow ? ' mv-narrow' : '') + '">' + html + '</div>';
    }

    /* ---------------- 승인 대기 ---------------- */

    function normalizeApprovals(toolApprovals, accessRequests) {
        var items = (toolApprovals || []).map(function (a) {
            return {
                key: 'tool:' + a.id, kind: 'tool', id: a.id,
                title: a.tool_name || '도구 호출',
                category: a.category || 'write',
                command: a.command || '',
                time: a.timestamp || a.created_at || '',
                raw: a
            };
        });
        (accessRequests || []).forEach(function (r) {
            items.push({
                key: 'access:' + r.id, kind: 'access', id: r.id,
                title: [r.action, r.resource, r.namespace].filter(Boolean).join(' ') || '접근 요청',
                category: 'access',
                command: r.reason || '',
                requestedBy: r.requested_by || '',
                time: r.created_at || r.timestamp || '',
                raw: r
            });
        });
        return items;
    }

    function updateApprovalsBadge(count) {
        var badge = document.getElementById('mv-approvals-badge');
        if (!badge) return;
        if (count > 0) {
            badge.textContent = String(count);
            badge.hidden = false;
        } else {
            badge.hidden = true;
        }
    }

    // Sidebar badge: only fetch once logged in (authToken set) and the app
    // shell is visible, so we never trigger the 401 auto-logout path.
    function refreshApprovalsBadge() {
        if (!window.authToken) return;
        var app = document.getElementById('app');
        if (!app || !app.classList.contains('active')) return;
        Promise.allSettled([
            mvFetch('/api/approvals').then(function (r) {
                if (!r.ok) throw new Error('approvals ' + r.status);
                return r.json();
            }),
            mvFetch('/api/access/requests').then(function (r) {
                if (!r.ok) throw new Error('access ' + r.status);
                return r.json();
            })
        ]).then(function (results) {
            var total = 0;
            var anyOk = false;
            results.forEach(function (result) {
                if (result.status === 'fulfilled') {
                    anyOk = true;
                    total += (result.value.approvals || result.value.requests || []).length;
                }
            });
            if (anyOk) updateApprovalsBadge(total);
        });
    }

    function renderApprovalsPage() {
        setBody(
            pageHead('승인 대기', 'Approval Inbox · 에이전트의 변경 요청을 한곳에서 판단합니다',
                '<button class="mv-btn mv-small" data-mv-action="approvals-refresh">↻ 새로고침</button>') +
            '<div class="mv-toolbar" role="tablist" aria-label="요청 상태 필터">' +
            '<div class="mv-tabs" id="mv-inbox-tabs">' +
            '<button class="mv-tab" data-mv-inbox-filter="pending">대기 중 <span id="mv-inbox-pending-count"></span></button>' +
            '<button class="mv-tab" data-mv-inbox-filter="done">처리됨</button>' +
            '<button class="mv-tab" data-mv-inbox-filter="all">전체</button></div>' +
            '<span class="mv-grow"></span>' +
            '<span class="mv-section-desc">승인하면 즉시 실행되고, 결과는 감사 로그에 남습니다.</span></div>' +
            '<div id="mv-inbox-body">' + loadingHtml('승인 요청을 불러오는 중…') + '</div>'
        );
        loadApprovals();
    }

    function loadApprovals() {
        var seq = state.loadSeq;
        var body = document.getElementById('mv-inbox-body');
        if (body) body.innerHTML = loadingHtml('승인 요청을 불러오는 중…');
        Promise.allSettled([
            mvFetch('/api/approvals').then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            }),
            mvFetch('/api/access/requests').then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
        ]).then(function (results) {
            if (seq !== state.loadSeq || state.current !== 'approvals') return;
            var tool = results[0].status === 'fulfilled' ? (results[0].value.approvals || []) : null;
            var access = results[1].status === 'fulfilled' ? (results[1].value.requests || []) : null;
            if (tool === null && access === null) {
                state.approvals.error = '승인 요청을 불러오지 못했습니다.';
                state.approvals.items = [];
            } else {
                state.approvals.error = null;
                state.approvals.items = normalizeApprovals(tool || [], access || []);
            }
            updateApprovalsBadge(state.approvals.items.length);
            renderInbox();
        });
    }

    function inboxVisible() {
        var filter = state.approvals.filter;
        if (filter === 'pending') return state.approvals.items;
        if (filter === 'done') return state.approvals.decided;
        return state.approvals.items.concat(state.approvals.decided);
    }

    function categoryPill(item) {
        if (item.kind === 'access') return '<span class="mv-gate-pill mv-neutral">ACCESS</span>';
        var cls = item.category === 'read' ? 'mv-allow' : 'mv-ask';
        return '<span class="mv-gate-pill ' + cls + '">' + esc(String(item.category).toUpperCase()) + '</span>';
    }

    function renderInbox() {
        var body = document.getElementById('mv-inbox-body');
        if (!body) return;
        document.querySelectorAll('#mv-inbox-tabs .mv-tab').forEach(function (tab) {
            tab.classList.toggle('active', tab.dataset.mvInboxFilter === state.approvals.filter);
        });
        var countEl = document.getElementById('mv-inbox-pending-count');
        if (countEl) countEl.textContent = '(' + state.approvals.items.length + ')';

        if (state.approvals.error) {
            body.innerHTML = emptyHtml('승인 요청을 불러오지 못했습니다', state.approvals.error, 'approvals-refresh');
            return;
        }

        var list = inboxVisible();
        if (list.length && !list.some(function (i) { return i.key === state.approvals.selectedKey; })) {
            state.approvals.selectedKey = list[0].key;
        }

        var listHtml;
        if (!list.length) {
            listHtml = state.approvals.filter === 'done'
                ? emptyHtml('이 세션에서 처리한 요청이 없습니다', '처리 내역 전체는 감사 로그에서 확인하세요.')
                : emptyHtml('대기 중인 요청이 없습니다', '에이전트가 변경을 요청하면 여기에 쌓입니다.');
        } else {
            listHtml = list.map(function (item) {
                var meta = item.decision
                    ? (item.decision === 'approved' ? '승인됨' : '거부됨') + ' · ' + relTime(item.decidedAt)
                    : esc(item.id) + (item.time ? ' · ' + esc(relTime(item.time)) : '');
                return '<button class="mv-req-item' + (item.key === state.approvals.selectedKey ? ' selected' : '') +
                    '" data-mv-inbox-item="' + esc(item.key) + '">' +
                    '<span class="mv-approval-top"><span class="mv-agent-chip">' + (item.kind === 'access' ? 'AC' : 'AI') + '</span>' +
                    '<span class="mv-agent-name">' + esc(item.kind === 'access' ? (item.requestedBy || '접근 요청') : '도구 호출') + '</span>' +
                    '<span style="margin-left:auto">' + categoryPill(item) + '</span></span>' +
                    '<span class="mv-t">' + esc(item.title) + '</span>' +
                    '<span class="mv-m">' + meta + '</span></button>';
            }).join('');
        }

        var selected = list.filter(function (i) { return i.key === state.approvals.selectedKey; })[0];
        body.innerHTML = '<div class="mv-split" style="margin-top:6px"><div>' + listHtml + '</div>' +
            '<div id="mv-inbox-detail">' + (selected ? approvalDetailHtml(selected)
                : emptyHtml('선택된 요청이 없습니다', '왼쪽 목록에서 요청을 고르세요.')) + '</div></div>';
    }

    function approvalDetailHtml(item) {
        var rows = [];
        rows.push(['요청 ID', '<code>' + esc(item.id) + '</code>']);
        rows.push(['종류', item.kind === 'access' ? '접근 요청' : '도구 호출 (' + esc(item.category) + ')']);
        if (item.requestedBy) rows.push(['요청자', esc(item.requestedBy)]);
        if (item.time) rows.push(['요청 시각', esc(fmtTime(item.time)) + ' (' + esc(relTime(item.time)) + ')']);
        if (item.decision) {
            rows.push(['처리 결과', item.decision === 'approved' ? '승인됨' : '거부됨']);
            rows.push(['처리 시각', esc(fmtTime(item.decidedAt))]);
        }
        var commandBlock = item.command
            ? '<div class="mv-ctx-block"><div class="mv-ctx-label">' +
              (item.kind === 'access' ? '사유' : '실행 명령') + '</div>' +
              '<div class="mv-cmd" style="margin-top:0"><code>' +
              (item.kind === 'access' ? '' : '<span class="mv-prompt">$ </span>') + esc(item.command) + '</code>' +
              '<button class="mv-copy-btn" data-mv-copy="' + esc(item.command) + '" aria-label="복사" title="복사">⧉</button></div></div>'
            : '';
        var foot;
        if (item.decision) {
            foot = '<span class="mv-tag ' + (item.decision === 'approved' ? 'mv-ok' : 'mv-no') + '">' +
                (item.decision === 'approved' ? '승인 완료' : '거부 완료') + '</span>';
        } else {
            foot = '<button class="mv-btn mv-reject" data-mv-action="approval-reject" ' +
                (state.approvals.deciding ? 'disabled' : '') + '>거부</button>' +
                '<button class="mv-btn mv-approve" data-mv-action="approval-approve" ' +
                (state.approvals.deciding ? 'disabled' : '') + '>' +
                (item.kind === 'access' ? '승인' : '승인하고 실행') + '</button>';
        }
        return '<div class="mv-card">' +
            '<div class="mv-approval-top"><span class="mv-agent-chip">' + (item.kind === 'access' ? 'AC' : 'AI') + '</span>' +
            '<span class="mv-agent-name">' + esc(item.kind === 'access' ? (item.requestedBy || '접근 요청') : '도구 호출') + '</span>' +
            '<span class="mv-approval-time">' + esc(relTime(item.time)) + '</span>' +
            '<span style="margin-left:auto">' + categoryPill(item) + '</span></div>' +
            '<h3 class="mv-detail-title">' + esc(item.title) + '</h3>' +
            commandBlock +
            '<div class="mv-ctx-block"><dl class="mv-kv">' +
            rows.map(function (row) { return '<dt>' + esc(row[0]) + '</dt><dd>' + row[1] + '</dd>'; }).join('') +
            '</dl></div>' +
            '<p class="mv-gate-note">dry-run diff·근거·영향 범위 표시는 백엔드 연결 예정(v1.3)입니다.</p>' +
            '<div class="mv-approval-foot"><span class="mv-req-meta">' + esc(item.id) + '</span>' +
            '<span class="mv-spacer"></span>' + foot + '</div>' +
            '<div id="mv-approval-error"></div></div>';
    }

    function decideApproval(approved) {
        var item = state.approvals.items.filter(function (i) {
            return i.key === state.approvals.selectedKey;
        })[0];
        if (!item || state.approvals.deciding) return;
        state.approvals.deciding = true;
        renderInbox();

        var request;
        if (item.kind === 'access') {
            request = mvFetch('/api/access/' + (approved ? 'approve' : 'deny') + '/' + encodeURIComponent(item.id), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({})
            });
        } else {
            request = mvFetch('/api/tool/approve', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: item.id, approved: approved })
            });
        }
        request.then(function (resp) {
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            state.approvals.decided.unshift(Object.assign({}, item, {
                decision: approved ? 'approved' : 'rejected',
                decidedAt: new Date().toISOString()
            }));
            toast(approved ? '승인했습니다.' : '거부했습니다.');
        }).catch(function (e) {
            var errEl = document.getElementById('mv-approval-error');
            if (errEl) {
                errEl.innerHTML = '<p class="mv-error-note">처리하지 못했습니다 (' + esc(e.message) +
                    '). 요청이 이미 만료됐거나 권한이 없을 수 있습니다.</p>';
            }
            toast('승인 처리에 실패했습니다.', 'error');
        }).then(function () {
            state.approvals.deciding = false;
            if (state.current === 'approvals') loadApprovals();
            else refreshApprovalsBadge();
            if (typeof window.loadHomeApprovals === 'function') window.loadHomeApprovals(true);
        });
    }

    /* ---------------- 인시던트 ---------------- */

    var CRIT_REASON = /OOMKill|CrashLoop|BackOff|Unhealthy|Evicted|NodeNotReady|FailedMount|FailedAttachVolume/i;

    function groupIncidents(events) {
        var groups = {};
        var order = [];
        (events || []).forEach(function (evt) {
            if (String(evt.type || '').toLowerCase() !== 'warning') return;
            var involved = evt.involvedObject || {};
            var kind = involved.kind || evt.kind || '';
            var name = involved.name || evt.name || '';
            var namespace = involved.namespace || evt.namespace || '';
            var reason = evt.reason || 'Warning';
            var key = [kind, namespace, name, reason].join('/');
            if (!groups[key]) {
                groups[key] = {
                    key: key, kind: kind, name: name, namespace: namespace, reason: reason,
                    message: evt.message || '', count: 0,
                    lastSeen: evt.lastSeen || evt.age || '',
                    crit: CRIT_REASON.test(reason),
                    events: []
                };
                order.push(key);
            }
            groups[key].count += Number(evt.count) || 1;
            groups[key].events.push(evt);
        });
        return order.map(function (key) { return groups[key]; }).sort(function (a, b) {
            if (a.crit !== b.crit) return a.crit ? -1 : 1;
            return b.count - a.count;
        });
    }

    function renderIncidentPage() {
        setBody(
            pageHead('인시던트', 'Incident Mode · 알림에서 시작해 관련 리소스·로그·이벤트·최근 변경을 한 화면에 모읍니다') +
            '<div id="mv-incident-body">' + loadingHtml('이벤트를 불러오는 중…') + '</div>'
        );
        loadIncidents();
    }

    function loadIncidents() {
        var seq = state.loadSeq;
        var body = document.getElementById('mv-incident-body');
        if (body) body.innerHTML = loadingHtml('이벤트를 불러오는 중…');
        Promise.allSettled([
            mvFetch('/api/k8s/events?namespace=').then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            }),
            mvFetch('/api/overview').then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
        ]).then(function (results) {
            if (seq !== state.loadSeq || state.current !== 'incident') return;
            if (results[0].status === 'rejected') {
                state.incident.error = '이벤트를 불러오지 못했습니다.';
                state.incident.items = [];
            } else {
                state.incident.error = null;
                state.incident.items = groupIncidents(results[0].value.items || []);
            }
            state.incident.overview = results[1].status === 'fulfilled' ? results[1].value : null;
            renderIncidents();
        });
    }

    var MV_ICON = {
        chev: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
        file: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M9 13h6M9 17h6"/></svg>',
        chart: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/></svg>',
        arrow: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
        copy: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
    };

    function incidentTitleHtml(item) {
        var name = item.name || item.kind || '클러스터';
        return '<code>' + esc(name) + '</code> ' + esc(item.reason);
    }

    function renderIncidents() {
        var body = document.getElementById('mv-incident-body');
        if (!body) return;
        if (state.incident.error) {
            body.innerHTML = emptyHtml('인시던트를 불러오지 못했습니다', state.incident.error, 'incident-refresh');
            return;
        }
        var items = state.incident.items;
        if (items.length && !items.some(function (i) { return i.key === state.incident.selectedKey; })) {
            state.incident.selectedKey = items[0].key;
        }
        var listHtml = items.length
            ? '<div class="mv-anomaly-list">' + items.map(function (item) {
                var sub = [item.namespace ? item.namespace + ' 네임스페이스' : '',
                    item.count > 1 ? item.count + '회 발생' : '', item.message]
                    .filter(Boolean).join(' · ');
                return '<button class="mv-anomaly' + (item.key === state.incident.selectedKey ? ' selected' : '') +
                    '" data-mv-incident-item="' + esc(item.key) + '">' +
                    '<span class="mv-sev ' + (item.crit ? 'mv-crit' : 'mv-warn') + '"><span class="mv-dot ' +
                    (item.crit ? 'mv-red' : 'mv-amber') + '"></span>' + (item.crit ? '심각' : '주의') + '</span>' +
                    '<span class="mv-anomaly-main"><span class="mv-anomaly-title">' + incidentTitleHtml(item) + '</span>' +
                    '<span class="mv-anomaly-sub">' + esc(sub) + '</span></span>' +
                    '<span class="mv-anomaly-age">' + esc(item.lastSeen) + '</span>' + MV_ICON.chev + '</button>';
            }).join('') + '</div>'
            : emptyHtml('열린 인시던트가 없습니다', 'Warning 이벤트가 없습니다. 클러스터가 조용합니다.');

        var selected = items.filter(function (i) { return i.key === state.incident.selectedKey; })[0];
        body.innerHTML =
            '<div class="mv-split mv-incident-split">' +
            '<div><div class="mv-section-head"><h2>열린 인시던트</h2>' +
            '<span class="mv-count-pill mv-neutral">' + items.length + '</span></div>' + listHtml +
            '<div class="mv-ctx-card" style="margin-top:16px"><div class="mv-ctx-label">인시던트 메모리</div>' +
            '<div class="mv-ctx-text">과거 장애와 해결책이 로컬 SQLite에 쌓여 다음 조사에서 재사용됩니다. ' +
            '이 기능은 <strong>백엔드 연결 예정(v1.3)</strong>이라 비슷한 사례 검색은 아직 표시되지 않습니다.</div></div></div>' +
            '<div>' + (selected ? incidentDetailHtml(selected)
                : emptyHtml('선택된 인시던트가 없습니다', '왼쪽 목록에서 인시던트를 고르세요.')) + '</div></div>';
    }

    function incidentResourceKey(kind) {
        var map = { Pod: 'pods', Deployment: 'deployments', DaemonSet: 'daemonsets',
            StatefulSet: 'statefulsets', ReplicaSet: 'replicasets', Job: 'jobs', CronJob: 'cronjobs',
            Service: 'services', Ingress: 'ingresses', Node: 'nodes', Namespace: 'namespaces',
            ConfigMap: 'configmaps', Secret: 'secrets', ServiceAccount: 'serviceaccounts',
            PersistentVolume: 'persistentvolumes', PersistentVolumeClaim: 'pvcs', Event: 'events' };
        return map[kind] || null;
    }

    function incidentDetailHtml(item) {
        var objectLabel = [String(item.kind || '').toLowerCase(), item.name].filter(Boolean).join('/');
        var describeCmd = 'kubectl' + (item.namespace ? ' -n ' + item.namespace : '') +
            ' describe ' + (objectLabel || 'events');
        var evidence = item.events.slice(0, 5).map(function (evt, i) {
            var label = '이벤트 — ' + [evt.reason, evt.message].filter(Boolean).join(' · ');
            return '<button class="mv-evidence-link" data-mv-action="incident-open-events">' +
                (i === 0 ? MV_ICON.file : MV_ICON.chart) + '<span>' + esc(label) + '</span>' +
                '<span class="mv-src">k8s events</span>' + MV_ICON.arrow + '</button>';
        }).join('');
        var related = state.incident.items.filter(function (i) {
            return i.key === item.key || (item.namespace && i.namespace === item.namespace) ||
                (item.name && i.name === item.name);
        }).slice(0, 5);
        var relatedRows = related.map(function (i) {
            var label = [String(i.kind || '').toLowerCase(), i.name].filter(Boolean).join('/');
            var resKey = incidentResourceKey(i.kind);
            return '<tr' + (resKey ? ' data-mv-resource-jump="' + esc(resKey) + '"' : '') + '>' +
                '<td class="mv-name" title="' + esc(label) + '"><code>' + esc(label) + '</code></td>' +
                '<td>' + esc(i.namespace || '—') + '</td>' +
                '<td><span class="mv-status ' + (i.crit ? 'mv-bad' : 'mv-warn') + '"><span class="mv-dot ' +
                (i.crit ? 'mv-red' : 'mv-amber') + '"></span>' + esc(i.reason) +
                (i.count > 1 ? ' · ' + i.count + '회' : '') + '</span></td></tr>';
        }).join('');
        var eventLines = item.events.map(function (evt) {
            return esc([evt.lastSeen, 'Warning', evt.reason, objectLabel, evt.message]
                .filter(Boolean).join('  '));
        }).join('\n');
        return '<div class="mv-card">' +
            '<div class="mv-approval-top"><span class="mv-sev ' + (item.crit ? 'mv-crit' : 'mv-warn') + '">' +
            '<span class="mv-dot ' + (item.crit ? 'mv-red' : 'mv-amber') + '"></span>' + (item.crit ? '심각' : '주의') + '</span>' +
            '<span class="mv-approval-time">' + esc(objectLabel) +
            (item.lastSeen ? ' · ' + esc(item.lastSeen) : '') + '</span>' +
            '<span class="mv-gate-pill mv-ask" style="margin-left:auto">조사 중 · AI 가설</span></div>' +
            '<h3 class="mv-detail-title" style="margin-top:10px">' + incidentTitleHtml(item) + '</h3>' +
            '<div class="mv-ctx-block"><div class="mv-ctx-label">AI 가설</div>' +
            '<div class="mv-ctx-text">AI 가설 생성은 <strong>백엔드 연결 예정(v1.3)</strong>입니다. ' +
            '지금은 실제 이벤트 근거만 표시합니다 — <strong>' + esc(objectLabel || '대상') + '</strong>에서 ' +
            esc(item.reason) + ' 이벤트가 ' + item.count + '회 발생했고, 마지막 메시지는 “' +
            esc(item.message || '(메시지 없음)') + '”입니다.</div></div>' +
            '<div class="mv-ctx-block"><div class="mv-ctx-label">근거</div>' + evidence + '</div>' +
            '<div class="mv-ctx-block"><div class="mv-ctx-label">제안 액션</div>' +
            '<div class="mv-ctx-text"><strong>대상 상태 확인 (읽기 전용)</strong> — 변경 제안과 승인 요청 연계는 백엔드 연결 예정(v1.3)입니다.</div>' +
            '<div class="mv-cmd"><code><span class="mv-prompt">$ </span>' + esc(describeCmd) + '</code>' +
            '<button class="mv-copy-btn" data-mv-copy="' + esc(describeCmd) +
            '" data-mv-copy-msg="명령을 복사했습니다." aria-label="명령 복사">' + MV_ICON.copy + '</button></div>' +
            '<div class="mv-approval-foot" style="border-top:0;padding-top:12px;margin-top:4px">' +
            '<span class="mv-req-meta">읽기 전용 조회라 정책 판정 ALLOW</span><span class="mv-spacer"></span>' +
            '<button class="mv-btn" data-mv-action="incident-ask-chat">AI에게 더 묻기</button>' +
            '<button class="mv-btn mv-approve" disabled title="백엔드 연결 예정 (v1.3)">승인 요청으로 보내기</button></div></div></div>' +
            '<div class="mv-split mv-incident-subsplit">' +
            '<div><div class="mv-section-head"><h2>관련 리소스</h2></div>' +
            '<div class="mv-table-wrap"><table class="mv-table"><tbody>' + relatedRows + '</tbody></table></div>' +
            '<div class="mv-section-head" style="margin-top:22px"><h2>최근 GitOps 변경</h2></div>' +
            '<div class="mv-card"><div class="mv-ctx-text">GitOps 변경 이력 연결은 <strong>백엔드 연결 예정(v1.3)</strong>입니다.</div></div></div>' +
            '<div><div class="mv-section-head"><h2>로그</h2><span class="mv-section-desc">Loki</span></div>' +
            '<div class="mv-logbox">로그 수집 연결은 백엔드 연결 예정(v1.3)입니다.</div>' +
            '<div class="mv-section-head" style="margin-top:22px"><h2>이벤트</h2></div>' +
            '<div class="mv-logbox">' + eventLines + '</div></div></div>';
    }

    /* ---------------- 정책 (표시 전용) ---------------- */

    var POLICY_RULES_EXAMPLE = [
        ['조회 (get/list/watch)', '전체', '전체', 'allow', '읽기 전용 도구 기본값'],
        ['로그·이벤트 조회', '전체', 'pods/log, events', 'allow', '근거 수집은 막지 않음'],
        ['시크릿 조회', '전체', 'secrets', 'deny', '값이 모델 컨텍스트로 새는 것 차단'],
        ['인터랙티브 명령 (exec -it)', '전체', 'pods/exec', 'deny', '감사 불가능한 세션 차단'],
        ['scale / set resources', '프로덕션', 'deployments', 'ask', 'replica 2배 초과·limit 변경'],
        ['ConfigMap 패치', '비프로덕션 영향', 'configmaps', 'allow', '피처 플래그 등'],
        ['노드 drain', '프로덕션', 'nodes', 'deny', '영향 범위가 너무 큼'],
        ['네임스페이스 삭제', '전체', 'namespaces', 'deny', '되돌릴 수 없는 변경'],
        ['그 외 쓰기', '프로덕션', '전체', 'ask', '기본값은 승인 요청으로 전환']
    ];

    var POLICY_YAML_EXAMPLE = [
        '# k13d-policy.yaml — 예시 (v1.3에서 Git 관리 예정)',
        'version: 1',
        'default: ask            # 규칙에 없으면 승인 요청',
        'production:             # 프로덕션 컨텍스트 자동 강화',
        '  escalate: ask',
        'rules:',
        '  - match: { verb: [get, list, watch] }',
        '    verdict: allow',
        '  - match: { resource: secrets }',
        '    verdict: deny       # 시크릿 값 유출 차단',
        '  - match: { resource: pods/exec }',
        '    verdict: deny       # 인터랙티브 세션 차단',
        '  - match: { verb: [scale, patch], env: production }',
        '    verdict: ask',
        '  - match: { verb: drain, env: production }',
        '    verdict: deny',
        'verify:',
        '  after_change: [rollout, error_rate, health]',
        '  on_failure: propose_rollback'
    ].join('\n');

    function verdictHtml(verdict) {
        var dot = verdict === 'allow' ? 'mv-green' : (verdict === 'ask' ? 'mv-amber' : 'mv-red');
        return '<span class="mv-verdict mv-' + verdict + '"><span class="mv-dot ' + dot + '"></span>' +
            verdict.toUpperCase() + '</span>';
    }

    function renderPolicyPage() {
        var rows = POLICY_RULES_EXAMPLE.map(function (rule) {
            return '<tr><td class="mv-name">' + esc(rule[0]) + '</td><td>' + esc(rule[1]) + '</td>' +
                '<td class="mv-hide-sm"><code>' + esc(rule[2]) + '</code></td>' +
                '<td>' + verdictHtml(rule[3]) + '</td>' +
                '<td class="mv-hide-sm">' + esc(rule[4]) + '</td></tr>';
        }).join('');
        var yamlHtml = esc(POLICY_YAML_EXAMPLE)
            .replace(/(allow|ask|deny)/g, '<span class="mv-key">$1</span>')
            .replace(/(#.*)/g, '<span class="mv-cmt">$1</span>');

        setBody(
            pageHead('정책', 'Policy Gate · 도구 호출 단위 allow / ask / deny — <code>k13d-policy.yaml</code>로 Git 관리 (예정)',
                '<span class="mv-tag mv-wait"><span class="mv-dot mv-amber"></span>연결 예정 · v1.3</span>') +
            plannedBanner('정책 게이트 백엔드가 아직 없습니다.') +
            '<div class="mv-split mv-wide-left"><div>' +
            '<div class="mv-section-head"><h2>규칙 (예시)</h2>' +
            '<span class="mv-section-desc">네임스페이스 · 리소스 · 동사 단위, 위에서부터 먼저 일치하는 규칙 적용</span></div>' +
            '<div class="mv-table-wrap"><table class="mv-table" aria-label="정책 규칙 예시">' +
            '<thead><tr><th>동작</th><th>범위</th><th class="mv-hide-sm">리소스</th><th>판정</th><th class="mv-hide-sm">이유</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table></div>' +
            '<section class="mv-section" aria-labelledby="mv-sim-title">' +
            '<div class="mv-section-head"><h2 id="mv-sim-title">정책 시뮬레이션</h2>' +
            '<span class="mv-section-desc">새 정책을 과거 요청에 적용해 판정 변화를 미리 봅니다</span></div>' +
            '<div class="mv-card"><div class="mv-toolbar" style="margin-top:0">' +
            '<select class="mv-select" disabled aria-label="시뮬레이션할 정책 변경 (연결 예정)">' +
            '<option>프로덕션 scale도 ask → deny로 강화</option>' +
            '<option>스테이징 변경 ask → allow로 완화</option>' +
            '<option>시크릿 조회 deny 범위 확대 (ConfigMap 포함)</option></select>' +
            '<button class="mv-btn mv-small mv-approve" disabled title="백엔드 연결 예정 (v1.3)">과거 요청에 적용해보기</button></div>' +
            '<p class="mv-ctx-text" style="margin:0">시뮬레이션은 백엔드 연결 후 사용할 수 있습니다 (v1.3).</p>' +
            '</div></section></div>' +
            '<aside class="mv-context" aria-label="정책 파일 미리보기 (예시)">' +
            '<div class="mv-context-head"><h2>k13d-policy.yaml (예시)</h2>' +
            '<button class="mv-copy-btn" style="margin-left:auto" data-mv-copy="' + esc(POLICY_YAML_EXAMPLE) +
            '" aria-label="정책 파일 예시 복사" title="예시 복사">⧉</button></div>' +
            '<div style="margin-top:14px"><pre class="mv-codeblock">' + yamlHtml + '</pre></div>' +
            '<p class="mv-gate-note">프로덕션 컨텍스트에서는 <strong>ask</strong>가 자동으로 한 단계 강화되는 설계입니다. ' +
            '정책 변경 자체도 승인 게이트를 거치고 감사 로그에 남습니다. (v1.3)</p></aside></div>'
        );
    }

    /* ---------------- 감사 로그 ---------------- */

    function renderAuditPage() {
        setBody(
            pageHead('감사 로그', 'Audit &amp; Replay · 누가 무엇을 왜 했고, 승인자와 검증 결과는 어땠는지',
                '<button class="mv-btn mv-small" data-mv-action="audit-export">세션 내보내기 (복사)</button>') +
            '<div class="mv-toolbar">' +
            '<select class="mv-select" id="mv-audit-mode" aria-label="감사 로그 필터">' +
            '<option value="all">전체</option><option value="llm">LLM 도구 호출만</option>' +
            '<option value="errors">오류만</option></select>' +
            '<select class="mv-select" id="mv-audit-source" aria-label="소스 필터"><option value="">모든 소스</option></select>' +
            '<input class="mv-text-input" id="mv-audit-query" type="search" placeholder="사용자·액션·리소스 검색" aria-label="감사 로그 검색">' +
            '<span class="mv-grow"></span><span class="mv-section-desc" id="mv-audit-count"></span>' +
            '<button class="mv-btn mv-small" data-mv-action="audit-refresh">↻ 새로고침</button></div>' +
            '<div id="mv-audit-list">' + loadingHtml('감사 로그를 불러오는 중…') + '</div>',
            true
        );
        var modeSelect = document.getElementById('mv-audit-mode');
        if (modeSelect) modeSelect.value = state.audit.mode;
        var queryInput = document.getElementById('mv-audit-query');
        if (queryInput) queryInput.value = state.audit.query;
        loadAudit();
    }

    function loadAudit() {
        var seq = state.loadSeq;
        var list = document.getElementById('mv-audit-list');
        if (list) list.innerHTML = loadingHtml('감사 로그를 불러오는 중…');
        var params = new URLSearchParams();
        if (state.audit.mode === 'llm') params.append('only_llm', 'true');
        if (state.audit.mode === 'errors') params.append('only_errors', 'true');
        mvFetch('/api/audit?' + params.toString()).then(function (resp) {
            if (resp.status === 403) {
                state.audit.forbidden = true;
                state.audit.error = null;
                state.audit.logs = [];
                return null;
            }
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            return resp.json();
        }).then(function (data) {
            if (seq !== state.loadSeq || state.current !== 'audit') return;
            if (data) {
                state.audit.forbidden = false;
                state.audit.error = null;
                state.audit.logs = data.logs || [];
            }
            syncAuditSourceOptions();
            renderAuditList();
        }).catch(function () {
            if (seq !== state.loadSeq || state.current !== 'audit') return;
            state.audit.forbidden = false;
            state.audit.error = '감사 로그를 불러오지 못했습니다.';
            state.audit.logs = [];
            renderAuditList();
        });
    }

    function syncAuditSourceOptions() {
        var select = document.getElementById('mv-audit-source');
        if (!select) return;
        var sources = [];
        state.audit.logs.forEach(function (log) {
            var source = log.source || 'unknown';
            if (sources.indexOf(source) === -1) sources.push(source);
        });
        if (sources.indexOf(state.audit.source) === -1) state.audit.source = '';
        select.innerHTML = '<option value="">모든 소스</option>' + sources.map(function (source) {
            return '<option value="' + esc(source) + '">' + esc(source) + '</option>';
        }).join('');
        select.value = state.audit.source;
    }

    function auditVisible() {
        var query = state.audit.query.trim().toLowerCase();
        return state.audit.logs.filter(function (log) {
            if (state.audit.source && (log.source || 'unknown') !== state.audit.source) return false;
            if (!query) return true;
            var haystack = [log.user, log.k8s_user, log.action, log.resource, log.details,
                log.llm_tool, log.llm_command].filter(Boolean).join(' ').toLowerCase();
            return haystack.indexOf(query) !== -1;
        });
    }

    function auditItemHtml(log) {
        var failed = log.success === false;
        var tags = [];
        if (log.source) tags.push('<span class="mv-tag">' + esc(log.source) + '</span>');
        if (log.llm_tool) tags.push('<span class="mv-tag">LLM 도구 <code>' + esc(log.llm_tool) + '</code></span>');
        if (log.llm_tool) {
            tags.push('<span class="mv-tag ' + (log.llm_approved ? 'mv-ok' : 'mv-wait') + '">승인 ' +
                (log.llm_approved ? '됨' : '없음') + '</span>');
        }
        tags.push('<span class="mv-tag ' + (failed ? 'mv-no' : 'mv-ok') + '">' + (failed ? '실패' : '성공') + '</span>');
        var why = [log.details, log.llm_command ? '$ ' + log.llm_command : '', log.error_msg]
            .filter(Boolean).join('\n');
        return '<div class="mv-tl-item"><div class="mv-tl-rail"><span class="mv-dot ' +
            (failed ? 'mv-red' : 'mv-green') + '"></span></div>' +
            '<div class="mv-tl-body"><div class="mv-tl-head">' +
            '<span class="mv-tl-agent">' + esc(log.user || 'anonymous') + '</span>' +
            '<span class="mv-tl-action">' + esc(log.action || '') +
            (log.resource ? ' · ' + esc(log.resource) : '') + '</span>' +
            '<span class="mv-tl-time">' + esc(fmtTime(log.timestamp)) + '</span></div>' +
            (why ? '<div class="mv-tl-why">' + esc(why) + '</div>' : '') +
            '<div class="mv-tl-tags">' + tags.join('') + '</div></div></div>';
    }

    function renderAuditList() {
        var list = document.getElementById('mv-audit-list');
        var countEl = document.getElementById('mv-audit-count');
        if (!list) return;
        if (state.audit.forbidden) {
            if (countEl) countEl.textContent = '';
            list.innerHTML = emptyHtml('감사 로그를 볼 권한이 없습니다',
                '관리자 권한이 있는 계정으로 로그인하면 표시됩니다.');
            return;
        }
        if (state.audit.error) {
            if (countEl) countEl.textContent = '';
            list.innerHTML = emptyHtml('감사 로그를 불러오지 못했습니다', state.audit.error, 'audit-refresh');
            return;
        }
        var rows = auditVisible();
        if (countEl) countEl.textContent = rows.length + '건';
        if (!rows.length) {
            list.innerHTML = emptyHtml('조건에 맞는 기록이 없습니다', '필터를 바꿔 보세요.');
            return;
        }
        // Group by calendar day (the API has no session id to group by).
        var groups = [];
        var byDay = {};
        rows.forEach(function (log) {
            var d = new Date(log.timestamp);
            var day = Number.isNaN(d.getTime()) ? '날짜 없음'
                : d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
            if (!byDay[day]) { byDay[day] = []; groups.push(day); }
            byDay[day].push(log);
        });
        list.innerHTML = groups.map(function (day) {
            return '<section class="mv-section" style="margin-top:22px">' +
                '<div class="mv-section-head"><h2 style="font-size:13.5px">' + esc(day) + '</h2>' +
                '<span class="mv-section-desc">' + byDay[day].length + '건</span></div>' +
                '<div class="mv-timeline">' + byDay[day].map(auditItemHtml).join('') + '</div></section>';
        }).join('');
    }

    function exportAudit() {
        var rows = auditVisible();
        if (!rows.length) {
            toast('내보낼 감사 로그가 없습니다.');
            return;
        }
        var text = rows.map(function (log) {
            return '[' + (log.timestamp || '') + '] ' + (log.user || 'anonymous') + ' — ' +
                (log.action || '') + (log.resource ? ' ' + log.resource : '') +
                ' / ' + (log.success === false ? '실패' : '성공');
        }).join('\n');
        copyText(text, '감사 로그 ' + rows.length + '건을 복사했습니다.');
    }

    /* ---------------- MCP 연결 (표시 전용) ---------------- */

    var MCP_CLIENTS_EXAMPLE = [
        { name: 'Claude Code', cmd: 'k13d mcp install claude-code', desc: '~/.claude.json에 k13d 서버를 등록합니다.' },
        { name: 'Cursor', cmd: 'k13d mcp install cursor', desc: '~/.cursor/mcp.json에 등록합니다.' },
        { name: 'Codex', cmd: 'k13d mcp install codex', desc: '~/.codex/config.toml에 등록합니다.' }
    ];

    var MCP_TOOLS_EXAMPLE = [
        ['k8s_get / k8s_list', '조회', 'allow'],
        ['k8s_logs / k8s_events', '조회', 'allow'],
        ['prom_query / loki_query', '관측 연동', 'allow'],
        ['k8s_apply (dry-run)', '변경 미리보기', 'allow'],
        ['k8s_apply / k8s_scale', '변경', 'ask'],
        ['k8s_delete', '변경', 'ask'],
        ['k8s_secret_get', '시크릿', 'deny'],
        ['k8s_exec (interactive)', '세션', 'deny']
    ];

    function renderMcpPage() {
        var clients = MCP_CLIENTS_EXAMPLE.map(function (client) {
            return '<div class="mv-card"><div class="mv-approval-top">' +
                '<span class="mv-agent-name" style="font-size:14.5px">' + esc(client.name) + '</span>' +
                '<span class="mv-tag mv-wait" style="margin-left:auto"><span class="mv-dot mv-amber"></span>연결 상태 확인 불가 · 연결 예정</span></div>' +
                '<p class="mv-ctx-text" style="margin:6px 0 0">' + esc(client.desc) + '</p>' +
                '<div class="mv-cmd"><code><span class="mv-prompt">$ </span>' + esc(client.cmd) + '</code>' +
                '<button class="mv-copy-btn" data-mv-copy="' + esc(client.cmd) +
                '" aria-label="연결 명령 예시 복사" title="예시 복사">⧉</button></div></div>';
        }).join('');
        var tools = MCP_TOOLS_EXAMPLE.map(function (tool) {
            return '<tr><td><code>' + esc(tool[0]) + '</code></td><td>' + esc(tool[1]) + '</td>' +
                '<td>' + verdictHtml(tool[2]) + '</td></tr>';
        }).join('');

        setBody(
            pageHead('MCP 연결', '쓰던 에이전트에 클러스터 도구를 꽂되, 변경은 정책 게이트와 승인을 거칩니다 (예정)',
                '<span class="mv-tag mv-wait"><span class="mv-dot mv-amber"></span>연결 예정 · v1.3</span>') +
            plannedBanner('MCP 연결 상태·설정 백엔드가 아직 없습니다.') +
            '<div class="mv-split mv-wide-left"><div>' +
            '<div class="mv-section-head"><h2>원클릭 설정 (예시)</h2>' +
            '<span class="mv-section-desc">명령 한 줄로 에이전트 설정 파일에 k13d MCP 서버를 등록합니다</span></div>' +
            clients +
            '<section class="mv-section" aria-labelledby="mv-mcp-tools-title">' +
            '<div class="mv-section-head"><h2 id="mv-mcp-tools-title">노출 도구와 기본 판정 (예시)</h2>' +
            '<span class="mv-section-desc">read-only 기본값 — 쓰기 도구는 정책 판정을 통과해야 합니다</span></div>' +
            '<div class="mv-table-wrap"><table class="mv-table" aria-label="MCP 도구 목록 예시">' +
            '<thead><tr><th>도구</th><th>종류</th><th>기본 판정</th></tr></thead>' +
            '<tbody>' + tools + '</tbody></table></div></section></div>' +
            '<aside class="mv-context" aria-label="연결 상태">' +
            '<div class="mv-context-head"><h2>연결된 에이전트</h2></div>' +
            '<div class="mv-ctx-card"><div class="mv-ctx-text">연결된 에이전트 정보는 백엔드 연결 후 표시됩니다 (v1.3).</div></div>' +
            '<div class="mv-ctx-card">' +
            '<div class="mv-setting-row" style="padding-top:0"><div class="mv-grow"><b>read-only 기본값</b>' +
            '<p>새로 연결되는 에이전트는 조회 도구만 허용하고, 쓰기는 승인 요청으로 전환합니다.</p></div>' +
            '<button class="mv-switch" role="switch" aria-checked="true" disabled ' +
            'aria-label="read-only 기본값 (연결 예정)" title="백엔드 연결 예정 (v1.3)"></button></div>' +
            '<div class="mv-setting-row"><div class="mv-grow"><b>세션 기록</b>' +
            '<p>모든 도구 호출을 감사 로그에 세션 단위로 기록합니다.</p></div>' +
            '<button class="mv-switch" role="switch" aria-checked="true" disabled ' +
            'aria-label="세션 기록 (연결 예정)" title="백엔드 연결 예정 (v1.3)"></button></div>' +
            '<p class="mv-gate-note">설정 변경은 백엔드 연결 후 가능합니다 (v1.3).</p>' +
            '</div></aside></div>'
        );
    }

    /* ---------------- events ---------------- */

    function onContainerClick(event) {
        var copyBtn = event.target.closest('[data-mv-copy]');
        if (copyBtn) {
            copyText(copyBtn.getAttribute('data-mv-copy'), copyBtn.getAttribute('data-mv-copy-msg') || undefined);
            return;
        }
        var tab = event.target.closest('[data-mv-inbox-filter]');
        if (tab) {
            state.approvals.filter = tab.dataset.mvInboxFilter;
            renderInbox();
            return;
        }
        var inboxItem = event.target.closest('[data-mv-inbox-item]');
        if (inboxItem) {
            state.approvals.selectedKey = inboxItem.dataset.mvInboxItem;
            renderInbox();
            return;
        }
        var incidentItem = event.target.closest('[data-mv-incident-item]');
        if (incidentItem) {
            state.incident.selectedKey = incidentItem.dataset.mvIncidentItem;
            renderIncidents();
            return;
        }
        var jump = event.target.closest('[data-mv-resource-jump]');
        if (jump) {
            if (typeof window.switchResource === 'function') {
                window.switchResource(jump.getAttribute('data-mv-resource-jump'));
            }
            return;
        }
        var actionBtn = event.target.closest('[data-mv-action]');
        if (!actionBtn) return;
        var action = actionBtn.dataset.mvAction;
        if (action === 'approvals-refresh') loadApprovals();
        else if (action === 'approval-approve') decideApproval(true);
        else if (action === 'approval-reject') decideApproval(false);
        else if (action === 'incident-refresh') loadIncidents();
        else if (action === 'incident-open-events') {
            if (typeof window.switchResource === 'function') window.switchResource('events');
        } else if (action === 'incident-ask-chat') {
            var panel = document.getElementById('ai-panel');
            var isOpen = panel && (panel.classList.contains('mobile-open') ||
                (panel.style.display !== 'none' && window.innerWidth > 768));
            if (!isOpen && typeof window.toggleAIPanel === 'function') window.toggleAIPanel();
            var input = document.getElementById('ai-input');
            var selected = state.incident.items.filter(function (i) {
                return i.key === state.incident.selectedKey;
            })[0];
            if (input && selected) {
                input.value = selected.reason + ' — ' + (selected.name || '') +
                    ' 인시던트의 원인과 대응 순서를 알려줘';
                input.focus();
            }
        } else if (action === 'audit-refresh') loadAudit();
        else if (action === 'audit-export') exportAudit();
    }

    function onContainerChange(event) {
        if (event.target.id === 'mv-audit-mode') {
            state.audit.mode = event.target.value;
            loadAudit();
        } else if (event.target.id === 'mv-audit-source') {
            state.audit.source = event.target.value;
            renderAuditList();
        }
    }

    function onContainerInput(event) {
        if (event.target.id === 'mv-audit-query') {
            state.audit.query = event.target.value;
            renderAuditList();
        }
    }

    /* ---------------- init ---------------- */

    var badgeTimer = null;
    function init() {
        ensureContainer();
        registerCustomView();
        refreshApprovalsBadge();
        if (!badgeTimer) {
            badgeTimer = setInterval(refreshApprovalsBadge, 30000);
        }
    }

    window.showMockupView = showMockupView;
    window.refreshMockupApprovalsBadge = refreshApprovalsBadge;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
