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
        incident: { items: [], overview: null, selectedKey: null, error: null, podLogs: {} },
        policy: { data: null, loading: false, saving: false, error: null },
        mcp: { servers: [], tools: [], profiles: [], policy: null, loading: false, error: null, showAddForm: false },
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

    function fmtIncidentAge(value) {
        if (!value) return '';
        var str = String(value).trim();
        // If it looks like an ISO timestamp, convert to concise relative time like the mockup ("14분 전")
        if (/^\d{4}-\d{2}-\d{2}T/.test(str)) {
            var d = new Date(str);
            if (!Number.isNaN(d.getTime())) {
                return relTime(str);
            }
        }
        return str;
    }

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
                var ageText = fmtIncidentAge(item.lastSeen);
                return '<button class="mv-anomaly' + (item.key === state.incident.selectedKey ? ' selected' : '') +
                    '" data-mv-incident-item="' + esc(item.key) + '">' +
                    '<span class="mv-sev ' + (item.crit ? 'mv-crit' : 'mv-warn') + '"><span class="mv-dot ' +
                    (item.crit ? 'mv-red' : 'mv-amber') + '"></span>' + (item.crit ? '심각' : '주의') + '</span>' +
                    '<span class="mv-anomaly-main"><span class="mv-anomaly-title" title="' + esc((item.name || item.kind || '') + ' ' + item.reason) + '">' + incidentTitleHtml(item) + '</span>' +
                    '<span class="mv-anomaly-sub" title="' + esc(sub) + '">' + esc(sub) + '</span></span>' +
                    '<span class="mv-anomaly-age" title="' + esc(item.lastSeen || '') + '">' + esc(ageText) + '</span>' + MV_ICON.chev + '</button>';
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
        if (selected) fetchIncidentPodLogs(selected);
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
        var ageLabel = fmtIncidentAge(item.lastSeen);
        return '<div class="mv-card">' +
            '<div class="mv-approval-top"><span class="mv-sev ' + (item.crit ? 'mv-crit' : 'mv-warn') + '">' +
            '<span class="mv-dot ' + (item.crit ? 'mv-red' : 'mv-amber') + '"></span>' + (item.crit ? '심각' : '주의') + '</span>' +
            '<span class="mv-approval-time" title="' + esc(item.lastSeen || '') + '">' + esc(objectLabel) +
            (ageLabel ? ' · ' + esc(ageLabel) : '') + '</span>' +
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
            '<div><div class="mv-section-head"><h2>로그</h2><span class="mv-section-desc">' + (item.kind === 'Pod' ? 'Kubernetes Pod 로그' : 'Loki 연동 예정') + '</span></div>' +
            '<div class="mv-logbox" id="mv-incident-pod-logs">' +
            (item.kind === 'Pod'
                ? esc(state.incident.podLogs[item.key] || '파드 로그를 불러오는 중…')
                : 'Pod 외 리소스 로그 수집(Loki)은 백엔드 연결 예정(v1.3)입니다.') +
            '</div>' +
            '<div class="mv-section-head" style="margin-top:22px"><h2>이벤트</h2></div>' +
            '<div class="mv-logbox">' + eventLines + '</div></div></div>';
    }

    function fetchIncidentPodLogs(item) {
        if (!item || item.kind !== 'Pod' || !item.namespace || !item.name) return;
        if (state.incident.podLogs[item.key]) return;
        var key = item.key;
        var url = '/api/pods/' + encodeURIComponent(item.namespace) + '/' +
            encodeURIComponent(item.name) + '/logs?tailLines=20&follow=false';
        mvFetch(url).then(function (r) { return r.ok ? r.text() : ''; }).then(function (text) {
            var cleaned = (text || '').trim();
            state.incident.podLogs[key] = cleaned || '(출력된 로그가 없습니다)';
            var box = document.getElementById('mv-incident-pod-logs');
            if (box && state.incident.selectedKey === key) {
                box.textContent = state.incident.podLogs[key];
            }
        }).catch(function () {
            state.incident.podLogs[key] = '(파드 로그를 불러오지 못했습니다)';
            var box = document.getElementById('mv-incident-pod-logs');
            if (box && state.incident.selectedKey === key) {
                box.textContent = state.incident.podLogs[key];
            }
        });
    }

    function selectIncidentByResource(name, namespace, reason) {
        if (!state.incident.items.length) return;
        var lowerName = String(name || '').toLowerCase();
        var lowerNs = String(namespace || '').toLowerCase();
        var lowerReason = String(reason || '').toLowerCase();
        var match = state.incident.items.find(function (item) {
            var okName = !lowerName || String(item.name || '').toLowerCase().indexOf(lowerName) !== -1;
            var okNs = !lowerNs || String(item.namespace || '').toLowerCase() === lowerNs;
            var okReason = !lowerReason || String(item.reason || '').toLowerCase() === lowerReason;
            return okName && okNs && okReason;
        }) || state.incident.items.find(function (item) {
            return lowerName && String(item.name || '').toLowerCase().indexOf(lowerName) !== -1;
        });
        if (match) {
            state.incident.selectedKey = match.key;
            renderIncidents();
            fetchIncidentPodLogs(match);
        }
    }

    /* ---------------- 정책 (실제 /api/settings/tool-approval 연동) ---------------- */

    function verdictHtml(verdict) {
        var dot = verdict === 'allow' ? 'mv-green' : (verdict === 'ask' ? 'mv-amber' : 'mv-red');
        return '<span class="mv-verdict mv-' + verdict + '"><span class="mv-dot ' + dot + '"></span>' +
            verdict.toUpperCase() + '</span>';
    }

    function buildLivePolicyYaml(p) {
        var patterns = Array.isArray(p.blocked_patterns) && p.blocked_patterns.length
            ? p.blocked_patterns
            : ['rm -rf.*', 'kubectl delete ns.*'];
        var lines = [
            '# k13d Tool Approval Policy (실제 런타임 설정)',
            'version: 1',
            'default: ' + (p.require_approval_for_unknown ? 'ask' : 'allow'),
            'approval_timeout_seconds: ' + (p.approval_timeout_seconds || 60),
            'rules:',
            '  - match: { category: read_only }',
            '    verdict: ' + (p.auto_approve_read_only ? 'allow' : 'ask'),
            '  - match: { category: write }',
            '    verdict: ' + (p.require_approval_for_write ? 'ask' : 'allow'),
            '  - match: { category: dangerous }',
            '    verdict: ' + (p.block_dangerous ? 'deny' : 'ask'),
            '  - match: { category: unknown }',
            '    verdict: ' + (p.require_approval_for_unknown ? 'ask' : 'allow'),
            'blocked_patterns:'
        ];
        patterns.forEach(function (pat) {
            lines.push('  - "' + String(pat).replace(/"/g, '\\"') + '"');
        });
        return lines.join('\n');
    }

    function renderPolicyPage() {
        setBody(
            pageHead('정책', 'Policy Gate · 도구 호출 단위 allow / ask / deny 규칙을 실시간으로 관리합니다',
                '<span class="mv-tag mv-ok" id="mv-policy-live-tag"><span class="mv-dot mv-green"></span>실제 정책 연동 중</span>') +
            '<div id="mv-policy-body">' + loadingHtml('정책 설정을 불러오는 중…') + '</div>'
        );
        loadPolicyData();
    }

    function loadPolicyData() {
        var seq = state.loadSeq;
        state.policy.loading = true;
        mvFetch('/api/settings/tool-approval').then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).then(function (data) {
            if (seq !== state.loadSeq || state.current !== 'policy') return;
            state.policy.loading = false;
            state.policy.error = null;
            state.policy.data = data;
            if (typeof window.syncTopbarPolicyStatus === 'function') {
                window.syncTopbarPolicyStatus(data);
            }
            renderPolicyBody();
        }).catch(function (err) {
            if (seq !== state.loadSeq || state.current !== 'policy') return;
            state.policy.loading = false;
            state.policy.error = err && err.message ? err.message : '정책 설정을 불러오지 못했습니다.';
            renderPolicyBody();
        });
    }

    function savePolicyData(nextData) {
        state.policy.saving = true;
        mvFetch('/api/settings/tool-approval', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nextData)
        }).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json().catch(function () { return nextData; });
        }).then(function () {
            state.policy.saving = false;
            state.policy.data = nextData;
            if (typeof window.syncTopbarPolicyStatus === 'function') {
                window.syncTopbarPolicyStatus(nextData);
            }
            if (typeof window.loadToolApprovalSettings === 'function') {
                window.loadToolApprovalSettings();
            }
            toast('정책 게이트 설정을 저장했습니다.', 'success');
            renderPolicyBody();
        }).catch(function () {
            state.policy.saving = false;
            toast('정책 저장에 실패했습니다.', 'error');
        });
    }

    function renderPolicyBody() {
        var host = document.getElementById('mv-policy-body');
        if (!host) return;
        if (state.policy.error) {
            host.innerHTML = emptyHtml('정책 설정을 불러오지 못했습니다', state.policy.error, 'policy-refresh');
            return;
        }
        var p = state.policy.data || {
            auto_approve_read_only: false,
            require_approval_for_write: true,
            block_dangerous: true,
            require_approval_for_unknown: true,
            approval_timeout_seconds: 60,
            blocked_patterns: []
        };
        var patterns = Array.isArray(p.blocked_patterns) ? p.blocked_patterns : [];
        var rules = [
            ['읽기 전용 조회 (get / describe / logs)', '전체', 'read_only', p.auto_approve_read_only ? 'allow' : 'ask', '자동 승인 시 조회 도구가 즉시 실행됩니다'],
            ['쓰기 · 변경 작업 (apply / scale / rollout)', '전체', 'write', p.require_approval_for_write ? 'ask' : 'allow', '클러스터 상태를 변경하는 도구 호출'],
            ['위험 · 파괴 명령 (delete ns / drain / force)', '전체', 'dangerous', p.block_dangerous ? 'deny' : 'ask', '되돌리기 어려운 파괴적 명령 차단'],
            ['미분류 · 사용자 정의 명령', '전체', 'unknown', p.require_approval_for_unknown ? 'ask' : 'allow', '사전 분류되지 않은 명령 기본 판정']
        ];
        patterns.forEach(function (pat) {
            rules.push(['차단 정규식 패턴', '전체', pat, 'deny', '사용자 지정 차단 규칙']);
        });

        var rows = rules.map(function (rule) {
            return '<tr><td class="mv-name">' + esc(rule[0]) + '</td><td>' + esc(rule[1]) + '</td>' +
                '<td class="mv-hide-sm"><code>' + esc(rule[2]) + '</code></td>' +
                '<td>' + verdictHtml(rule[3]) + '</td>' +
                '<td class="mv-hide-sm">' + esc(rule[4]) + '</td></tr>';
        }).join('');

        var yamlText = buildLivePolicyYaml(p);
        var yamlHtml = esc(yamlText)
            .replace(/\b(allow|ask|deny)\b/g, '<span class="mv-key">$1</span>')
            .replace(/(#.*)/g, '<span class="mv-cmt">$1</span>');

        host.innerHTML =
            '<div class="mv-split mv-wide-left"><div>' +
            '<div class="mv-section-head"><h2>적용 중인 정책 규칙</h2>' +
            '<span class="mv-section-desc">실제 k13d 도구 승인 게이트(/api/settings/tool-approval)와 실시간 동기화됩니다</span></div>' +
            '<div class="mv-table-wrap"><table class="mv-table" aria-label="정책 규칙">' +
            '<thead><tr><th>동작</th><th>범위</th><th class="mv-hide-sm">분류 · 패턴</th><th>판정</th><th class="mv-hide-sm">설명</th></tr></thead>' +
            '<tbody>' + rows + '</tbody></table></div>' +
            '<section class="mv-section" aria-labelledby="mv-policy-edit-title">' +
            '<div class="mv-section-head"><h2 id="mv-policy-edit-title">게이트 규칙 제어</h2>' +
            '<span class="mv-section-desc">스위치 변경 시 즉시 백엔드에 반영됩니다</span></div>' +
            '<div class="mv-card">' +
            '<div class="mv-setting-row" style="padding-top:0"><div class="mv-grow"><b>읽기 전용 명령 자동 승인</b>' +
            '<p>kubectl get, describe, logs 등 읽기 도구를 승인 없이 허용(ALLOW)합니다.</p></div>' +
            '<button type="button" class="mv-switch" role="switch" aria-checked="' + (p.auto_approve_read_only ? 'true' : 'false') +
            '" data-mv-policy-toggle="auto_approve_read_only" aria-label="읽기 전용 명령 자동 승인"></button></div>' +
            '<div class="mv-setting-row"><div class="mv-grow"><b>쓰기 작업 승인 필수</b>' +
            '<p>apply, scale, rollout 등 변경 작업은 승인 대기(ASK)로 전환합니다.</p></div>' +
            '<button type="button" class="mv-switch" role="switch" aria-checked="' + (p.require_approval_for_write ? 'true' : 'false') +
            '" data-mv-policy-toggle="require_approval_for_write" aria-label="쓰기 작업 승인 필수"></button></div>' +
            '<div class="mv-setting-row"><div class="mv-grow"><b>위험 명령 전면 차단</b>' +
            '<p>위험/파괴적 명령을 승인 대기 대신 즉시 차단(DENY)합니다.</p></div>' +
            '<button type="button" class="mv-switch" role="switch" aria-checked="' + (p.block_dangerous ? 'true' : 'false') +
            '" data-mv-policy-toggle="block_dangerous" aria-label="위험 명령 전면 차단"></button></div>' +
            '<div class="mv-setting-row"><div class="mv-grow"><b>미분류 명령 승인 필수</b>' +
            '<p>알 수 없는 패턴의 명령은 기본적으로 승인 대기(ASK)합니다.</p></div>' +
            '<button type="button" class="mv-switch" role="switch" aria-checked="' + (p.require_approval_for_unknown ? 'true' : 'false') +
            '" data-mv-policy-toggle="require_approval_for_unknown" aria-label="미분류 명령 승인 필수"></button></div>' +
            '<div class="mv-policy-inputs">' +
            '  <label>승인 타임아웃 (초)<input type="number" id="mv-policy-timeout" min="10" max="600" value="' + esc(p.approval_timeout_seconds || 60) + '"></label>' +
            '  <label>차단 패턴 (줄당 정규식 1개)<textarea id="mv-policy-patterns" rows="3" placeholder="rm -rf.*&#10;kubectl delete ns.*">' + esc(patterns.join('\n')) + '</textarea></label>' +
            '  <div><button type="button" class="mv-btn mv-small mv-approve" data-mv-action="policy-save-advanced">타임아웃 · 차단 패턴 저장</button></div>' +
            '</div></div></section>' +
            '<section class="mv-section" aria-labelledby="mv-sim-title">' +
            '<div class="mv-section-head"><h2 id="mv-sim-title">정책 시뮬레이션</h2>' +
            '<span class="mv-section-desc">과거 감사 로그 리플레이 시뮬레이션 (v1.3 예정)</span></div>' +
            '<div class="mv-card"><div class="mv-toolbar" style="margin-top:0">' +
            '<select class="mv-select" disabled aria-label="시뮬레이션할 정책 변경 (연결 예정)">' +
            '<option>프로덕션 scale도 ask → deny로 강화</option>' +
            '<option>스테이징 변경 ask → allow로 완화</option>' +
            '<option>시크릿 조회 deny 범위 확대 (ConfigMap 포함)</option></select>' +
            '<button class="mv-btn mv-small mv-approve" disabled title="백엔드 연결 예정 (v1.3)">과거 요청에 적용해보기</button></div>' +
            '<p class="mv-ctx-text" style="margin:0">과거 요청 일괄 시뮬레이션은 v1.3에서 제공됩니다.</p>' +
            '</div></section></div>' +
            '<aside class="mv-context" aria-label="현재 정책 미리보기">' +
            '<div class="mv-context-head"><h2>k13d-policy.yaml</h2>' +
            '<button class="mv-copy-btn" style="margin-left:auto" data-mv-copy="' + esc(yamlText) +
            '" data-mv-copy-msg="정책 YAML을 복사했습니다." aria-label="정책 YAML 복사" title="복사">⧉</button></div>' +
            '<div style="margin-top:14px"><pre class="mv-codeblock">' + yamlHtml + '</pre></div>' +
            '<p class="mv-gate-note">상단바의 정책 배지와 홈 컨텍스트 패널이 이 설정과 실시간으로 동기화됩니다.</p></aside></div>';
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

    /* ---------------- MCP 연결 (실제 /api/mcp/* 연동) ---------------- */

    var MCP_CLIENTS_EXAMPLE = [
        { name: 'Claude Code', cmd: 'k13d mcp install claude-code', desc: '~/.claude.json에 k13d MCP 구성을 추가합니다 (인바운드 서버 모드 v1.3 예정).' },
        { name: 'Cursor', cmd: 'k13d mcp install cursor', desc: '~/.cursor/mcp.json에 등록합니다 (인바운드 서버 모드 v1.3 예정).' },
        { name: 'Codex', cmd: 'k13d mcp install codex', desc: '~/.codex/config.toml에 등록합니다 (인바운드 서버 모드 v1.3 예정).' }
    ];

    function renderMcpPage() {
        setBody(
            pageHead('MCP 연결', 'MCP 서버와 도구를 k13d 에이전트에 연결하고 정책 게이트로 제어합니다',
                '<button type="button" class="mv-btn mv-small" data-mv-action="mcp-refresh">↻ 새로고침</button>') +
            '<div id="mv-mcp-body">' + loadingHtml('MCP 서버와 도구 목록을 불러오는 중…') + '</div>'
        );
        loadMcpData();
    }

    function loadMcpData() {
        var seq = state.loadSeq;
        state.mcp.loading = true;
        Promise.allSettled([
            mvFetch('/api/mcp/servers').then(function (r) { return r.ok ? r.json() : { servers: [] }; }),
            mvFetch('/api/mcp/tools').then(function (r) { return r.ok ? r.json() : { tools: [] }; }),
            mvFetch('/api/mcp/profiles').then(function (r) { return r.ok ? r.json() : { profiles: [] }; }),
            mvFetch('/api/settings/tool-approval').then(function (r) { return r.ok ? r.json() : null; })
        ]).then(function (results) {
            if (seq !== state.loadSeq || state.current !== 'mcp') return;
            state.mcp.loading = false;
            state.mcp.servers = results[0].status === 'fulfilled'
                ? (results[0].value.servers || results[0].value || []) : [];
            state.mcp.tools = results[1].status === 'fulfilled'
                ? (results[1].value.tools || results[1].value || []) : [];
            state.mcp.profiles = results[2].status === 'fulfilled'
                ? (results[2].value.profiles || results[2].value || []) : [];
            state.mcp.policy = results[3].status === 'fulfilled' ? results[3].value : null;
            if (!Array.isArray(state.mcp.servers)) state.mcp.servers = [];
            if (!Array.isArray(state.mcp.tools)) state.mcp.tools = [];
            if (!Array.isArray(state.mcp.profiles)) state.mcp.profiles = [];
            renderMcpBody();
        });
    }

    function inferToolVerdict(toolName) {
        var lower = String(toolName || '').toLowerCase();
        if (/delete|remove|drop|drain|exec|kill|destroy/.test(lower)) return 'ask';
        if (/create|update|apply|patch|scale|restart|write|set|put|post/.test(lower)) return 'ask';
        return 'allow';
    }

    function renderMcpBody() {
        var host = document.getElementById('mv-mcp-body');
        if (!host) return;
        var servers = state.mcp.servers;
        var tools = state.mcp.tools;
        var profiles = state.mcp.profiles;
        var policy = state.mcp.policy || {};
        var connectedCount = servers.filter(function (s) { return s.connected || s.status === 'connected'; }).length;

        var serversHtml = servers.length
            ? servers.map(function (srv) {
                var isConnected = srv.connected || srv.status === 'connected';
                var cmdLine = [srv.command].concat(Array.isArray(srv.args) ? srv.args : []).filter(Boolean).join(' ');
                return '<div class="mv-card">' +
                    '<div class="mv-approval-top">' +
                    '<span class="mv-agent-name" style="font-size:14.5px">' + esc(srv.name) + '</span>' +
                    '<span class="mv-tag ' + (isConnected ? 'mv-ok' : 'mv-wait') + '" style="margin-left:auto">' +
                    '<span class="mv-dot ' + (isConnected ? 'mv-green' : 'mv-amber') + '"></span>' +
                    (isConnected ? '연결됨' : (srv.enabled === false ? '비활성' : '미연결')) + '</span></div>' +
                    (srv.description ? '<p class="mv-ctx-text" style="margin:6px 0 0">' + esc(srv.description) + '</p>' : '') +
                    (cmdLine ? '<div class="mv-cmd"><code><span class="mv-prompt">$ </span>' + esc(cmdLine) + '</code>' +
                        '<button type="button" class="mv-copy-btn" data-mv-copy="' + esc(cmdLine) + '" aria-label="명령 복사">⧉</button></div>' : '') +
                    '<div class="mv-approval-foot" style="border-top:0;padding-top:10px;margin-top:4px">' +
                    '<span class="mv-req-meta">도구 ' + esc(String(srv.tool_count || srv.tools?.length || 0)) + '개</span>' +
                    '<span class="mv-spacer"></span>' +
                    '<button type="button" class="mv-btn mv-small" data-mv-mcp-toggle="' + esc(srv.name) + '" data-mv-mcp-enabled="' + (srv.enabled === false ? 'false' : 'true') + '">' +
                    (srv.enabled === false ? '활성화' : '비활성화') + '</button>' +
                    '<button type="button" class="mv-btn mv-small mv-reject" data-mv-mcp-delete="' + esc(srv.name) + '">삭제</button></div></div>';
            }).join('')
            : emptyHtml('등록된 MCP 서버가 없습니다', '아래 원클릭 프로파일을 설치하거나 새 MCP 서버를 추가하세요.');

        var addFormHtml = state.mcp.showAddForm
            ? '<div class="mv-card mv-mcp-add-form">' +
              '<div class="mv-ctx-label">새 MCP 서버 추가</div>' +
              '<div class="mv-policy-inputs">' +
              '  <label>서버 이름<input type="text" id="mv-mcp-name" placeholder="예: kubernetes-mcp"></label>' +
              '  <label>실행 명령<input type="text" id="mv-mcp-cmd" placeholder="예: npx"></label>' +
              '  <label>인자 (쉼표 구분)<input type="text" id="mv-mcp-args" placeholder="예: -y, @anthropic/mcp-server"></label>' +
              '  <label>설명 (선택)<input type="text" id="mv-mcp-desc" placeholder="클러스터 관리 도구"></label>' +
              '  <div style="display:flex;gap:8px">' +
              '    <button type="button" class="mv-btn mv-small mv-approve" data-mv-action="mcp-submit-add">서버 등록</button>' +
              '    <button type="button" class="mv-btn mv-small" data-mv-action="mcp-cancel-add">취소</button>' +
              '  </div>' +
              '</div></div>'
            : '';

        var profilesHtml = profiles.length
            ? '<section class="mv-section"><div class="mv-section-head"><h2>추천 MCP 프로파일</h2>' +
              '<span class="mv-section-desc">원클릭으로 사전 구성된 DevOps MCP 번들을 설치합니다</span></div>' +
              '<div class="mv-mcp-profile-grid">' +
              profiles.map(function (prof) {
                  return '<div class="mv-card" style="margin-bottom:0">' +
                      '<div class="mv-approval-top"><span class="mv-agent-name">' + esc(prof.name || prof.id) + '</span>' +
                      (prof.installed ? '<span class="mv-tag mv-ok" style="margin-left:auto">설치됨</span>' : '') + '</div>' +
                      '<p class="mv-ctx-text" style="margin:6px 0 10px">' + esc(prof.description || '') + '</p>' +
                      '<button type="button" class="mv-btn mv-small ' + (prof.installed ? '' : 'mv-approve') + '" data-mv-mcp-profile="' + esc(prof.id || prof.name) + '"' + (prof.installed ? ' disabled' : '') + '>' +
                      (prof.installed ? '이미 설치됨' : '프로파일 설치') + '</button></div>';
              }).join('') + '</div></section>'
            : '';

        var toolsRows = tools.length
            ? tools.map(function (tool) {
                var name = tool.name || '';
                var srv = tool.server || tool.server_name || 'mcp';
                var desc = tool.description || '';
                return '<tr><td><code>' + esc(name) + '</code></td><td>' + esc(srv) + '</td>' +
                    '<td class="mv-hide-sm">' + esc(desc) + '</td>' +
                    '<td>' + verdictHtml(inferToolVerdict(name)) + '</td></tr>';
            }).join('')
            : '<tr><td colspan="4" class="mv-ctx-text" style="text-align:center;padding:22px">연결된 MCP 서버에서 검색된 도구가 아직 없습니다.</td></tr>';

        var clientsHtml = MCP_CLIENTS_EXAMPLE.map(function (client) {
            return '<div class="mv-card"><div class="mv-approval-top">' +
                '<span class="mv-agent-name" style="font-size:14px">' + esc(client.name) + '</span>' +
                '<span class="mv-tag mv-wait" style="margin-left:auto">v1.3 예정</span></div>' +
                '<p class="mv-ctx-text" style="margin:6px 0 0">' + esc(client.desc) + '</p>' +
                '<div class="mv-cmd"><code><span class="mv-prompt">$ </span>' + esc(client.cmd) + '</code>' +
                '<button type="button" class="mv-copy-btn" data-mv-copy="' + esc(client.cmd) + '" aria-label="명령 복사">⧉</button></div></div>';
        }).join('');

        host.innerHTML =
            '<div class="mv-split mv-wide-left"><div>' +
            '<div class="mv-section-head"><h2>등록된 MCP 서버</h2>' +
            '<span class="mv-count-pill mv-neutral">' + servers.length + '</span>' +
            '<span class="mv-spacer"></span>' +
            '<button type="button" class="mv-btn mv-small mv-approve" data-mv-action="mcp-open-add">+ 서버 추가</button></div>' +
            addFormHtml +
            serversHtml +
            profilesHtml +
            '<section class="mv-section" aria-labelledby="mv-mcp-tools-title">' +
            '<div class="mv-section-head"><h2 id="mv-mcp-tools-title">발견된 MCP 도구</h2>' +
            '<span class="mv-count-pill mv-neutral">' + tools.length + '</span></div>' +
            '<div class="mv-table-wrap"><table class="mv-table" aria-label="MCP 도구 목록">' +
            '<thead><tr><th>도구</th><th>서버</th><th class="mv-hide-sm">설명</th><th>기본 판정</th></tr></thead>' +
            '<tbody>' + toolsRows + '</tbody></table></div></section>' +
            '<section class="mv-section"><div class="mv-section-head"><h2>외부 에이전트 원클릭 연결 (Preview)</h2>' +
            '<span class="mv-section-desc">Claude Code · Cursor · Codex를 k13d 게이트웨이에 연결</span></div>' +
            clientsHtml + '</section></div>' +
            '<aside class="mv-context" aria-label="MCP 연결 요약">' +
            '<div class="mv-context-head"><h2>연결 요약</h2></div>' +
            '<div class="mv-ctx-card">' +
            '<div class="mv-ctx-label">실시간 상태</div>' +
            '<div class="mv-ctx-text">등록된 서버 <strong>' + servers.length + '개</strong> 중 <strong>' + connectedCount + '개</strong> 연결됨 · 사용 가능한 도구 <strong>' + tools.length + '개</strong></div>' +
            '</div>' +
            '<div class="mv-ctx-card">' +
            '<div class="mv-setting-row" style="padding-top:0"><div class="mv-grow"><b>쓰기 작업 승인 필수</b>' +
            '<p>MCP 쓰기 도구 호출 시 승인 대기함(ASK)을 거칩니다.</p></div>' +
            '<span class="mv-verdict ' + (policy.require_approval_for_write !== false ? 'mv-ask' : 'mv-allow') + '">' +
            (policy.require_approval_for_write !== false ? 'ASK' : 'ALLOW') + '</span></div>' +
            '<div class="mv-setting-row"><div class="mv-grow"><b>감사 로그 기록</b>' +
            '<p>모든 MCP 도구 호출이 로컬 감사 로그에 기록됩니다.</p></div>' +
            '<span class="mv-verdict mv-allow">활성</span></div>' +
            '<button type="button" class="mv-btn mv-small" style="margin-top:12px;width:100%" onclick="showMockupView(\'policy\')">정책 게이트에서 조정 →</button>' +
            '</div></aside></div>';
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
            var pickedInc = state.incident.items.filter(function (i) { return i.key === state.incident.selectedKey; })[0];
            if (pickedInc) fetchIncidentPodLogs(pickedInc);
            return;
        }
        var policyToggle = event.target.closest('[data-mv-policy-toggle]');
        if (policyToggle && state.policy.data) {
            var field = policyToggle.getAttribute('data-mv-policy-toggle');
            var next = Object.assign({}, state.policy.data);
            next[field] = !next[field];
            savePolicyData(next);
            return;
        }
        var mcpToggle = event.target.closest('[data-mv-mcp-toggle]');
        if (mcpToggle) {
            var srvName = mcpToggle.getAttribute('data-mv-mcp-toggle');
            var isEnabled = mcpToggle.getAttribute('data-mv-mcp-enabled') !== 'false';
            var targetSrv = state.mcp.servers.filter(function (s) { return s.name === srvName; })[0];
            if (targetSrv) {
                var updated = Object.assign({}, targetSrv, { enabled: !isEnabled });
                mvFetch('/api/mcp/servers', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(updated)
                }).then(function (r) {
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    toast('MCP 서버 상태를 변경했습니다.', 'success');
                    loadMcpData();
                }).catch(function () { toast('MCP 서버 상태 변경에 실패했습니다.', 'error'); });
            }
            return;
        }
        var mcpDel = event.target.closest('[data-mv-mcp-delete]');
        if (mcpDel) {
            var delName = mcpDel.getAttribute('data-mv-mcp-delete');
            if (!window.confirm('MCP 서버 "' + delName + '"를 삭제할까요?')) return;
            mvFetch('/api/mcp/servers?name=' + encodeURIComponent(delName), { method: 'DELETE' })
                .then(function (r) {
                    if (!r.ok) throw new Error('HTTP ' + r.status);
                    toast('MCP 서버를 삭제했습니다.', 'success');
                    loadMcpData();
                }).catch(function () { toast('MCP 서버 삭제에 실패했습니다.', 'error'); });
            return;
        }
        var mcpProfile = event.target.closest('[data-mv-mcp-profile]');
        if (mcpProfile) {
            var profId = mcpProfile.getAttribute('data-mv-mcp-profile');
            mvFetch('/api/mcp/profiles', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ profile: profId })
            }).then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                toast('MCP 프로파일을 설치했습니다.', 'success');
                loadMcpData();
            }).catch(function () { toast('MCP 프로파일 설치에 실패했습니다.', 'error'); });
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
            var selected = state.incident.items.filter(function (i) {
                return i.key === state.incident.selectedKey;
            })[0];
            if (typeof window.shellNavChat === 'function') {
                window.shellNavChat();
            } else {
                var panel = document.getElementById('ai-panel');
                var isOpen = panel && (panel.classList.contains('mobile-open') ||
                    (panel.style.display !== 'none' && window.innerWidth > 768));
                if (!isOpen && typeof window.toggleAIPanel === 'function') window.toggleAIPanel();
            }
            var input = document.getElementById('ai-input');
            if (input && selected) {
                var incidentPrompt = selected.reason + ' — ' + (selected.name || '') +
                    ' 인시던트의 원인과 대응 순서를 알려줘';
                input.value = typeof window.k13dTranslateText === 'function'
                    ? window.k13dTranslateText(incidentPrompt)
                    : incidentPrompt;
                input.focus();
            }
        } else if (action === 'policy-refresh') {
            loadPolicyData();
        } else if (action === 'policy-save-advanced' && state.policy.data) {
            var timeoutEl = document.getElementById('mv-policy-timeout');
            var patEl = document.getElementById('mv-policy-patterns');
            var nextAdv = Object.assign({}, state.policy.data, {
                approval_timeout_seconds: parseInt(timeoutEl ? timeoutEl.value : '60', 10) || 60,
                blocked_patterns: (patEl ? patEl.value : '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean)
            });
            savePolicyData(nextAdv);
        } else if (action === 'mcp-refresh') {
            loadMcpData();
        } else if (action === 'mcp-open-add') {
            state.mcp.showAddForm = true;
            renderMcpBody();
        } else if (action === 'mcp-cancel-add') {
            state.mcp.showAddForm = false;
            renderMcpBody();
        } else if (action === 'mcp-submit-add') {
            var mName = (document.getElementById('mv-mcp-name')?.value || '').trim();
            var mCmd = (document.getElementById('mv-mcp-cmd')?.value || '').trim();
            var mArgs = (document.getElementById('mv-mcp-args')?.value || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
            var mDesc = (document.getElementById('mv-mcp-desc')?.value || '').trim();
            if (!mName || !mCmd) {
                toast('서버 이름과 실행 명령을 입력하세요.', 'error');
                return;
            }
            mvFetch('/api/mcp/servers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: mName, command: mCmd, args: mArgs, description: mDesc, enabled: true })
            }).then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                state.mcp.showAddForm = false;
                toast('MCP 서버를 추가했습니다.', 'success');
                loadMcpData();
            }).catch(function () { toast('MCP 서버 추가에 실패했습니다.', 'error'); });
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
    window.selectMockupIncidentByResource = selectIncidentByResource;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
