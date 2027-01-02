/**
 * Home — "오늘의 클러스터" (mockup 2-column dashboard + sticky context panel)
 *
 * Sections:
 *  - Summary line + 4-stat strip (loadClusterOverview in app.js)
 *  - Pending approvals (GET /api/approvals + GET /api/access/requests)
 *  - Anomalies (Warning events + unhealthy counts from /api/overview) -> click opens Incident view
 *  - Recent AI activity (GET /api/audit?only_llm=true) in mockup timeline style
 *  - Right sticky context panel: selected approval evidence & live Policy Gate rules
 */

const homeState = {
    approvals: [],
    selectedApprovalKey: null,
    anomalies: [],
    policy: null,
    overview: null,
    healthBreakdown: null,
    contextMode: 'auto', // 'auto' | 'health'
};

function homeEscape(value) {
    if (typeof escapeHtml === 'function') return escapeHtml(String(value ?? ''));
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function homeTime(value) {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diffSec >= 0 && diffSec < 60) return '방금 전';
    if (diffSec >= 60 && diffSec < 3600) return `${Math.floor(diffSec / 60)}분 전`;
    if (diffSec >= 3600 && diffSec < 86400) return `${Math.floor(diffSec / 3600)}시간 전`;
    return d.toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function homeSetEmpty(el, message) {
    if (el) el.innerHTML = `<p class="home-empty">${homeEscape(message)}</p>`;
}

function homeCopyText(text, msg) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
            if (typeof showToast === 'function') showToast(msg || '명령을 복사했습니다.', 'success');
        }).catch(() => {});
    }
}

function updateHomeSummaryLine() {
    const el = document.getElementById('home-summary-line');
    if (!el) return;
    const apCount = homeState.approvals.length;
    const anCount = homeState.anomalies.length;
    if (apCount === 0 && anCount === 0) {
        el.innerHTML = '승인 대기 요청과 이상 징후가 없습니다. 클러스터가 안정적으로 동작 중입니다.';
        return;
    }
    const parts = [];
    if (apCount > 0) parts.push(`승인 대기 <strong>${apCount}건</strong>`);
    if (anCount > 0) parts.push(`이상 징후 <strong>${anCount}건</strong>`);
    el.innerHTML = `${parts.join(', ')}이 확인되었습니다. 카드를 선택해 근거와 정책 판정을 확인하세요.`;
}

// Overrides the app.js definition (bundle order: app.js, shared.js, home.js).
function loadOverviewData() {
    loadClusterOverview();
    loadHomeApprovals();
    loadHomeAnomalies();
    loadHomeAIActivity();
    loadHomePolicyGate();
    startHomeApprovalPolling();
}

let homeApprovalPollTimer = null;
function startHomeApprovalPolling() {
    if (homeApprovalPollTimer) return;
    homeApprovalPollTimer = setInterval(() => {
        const container = document.getElementById('overview-container');
        if (container && container.style.display !== 'none') {
            loadHomeApprovals(true);
        }
    }, 10000);
}

function syncHomeHealthButtonState() {
    const btn = document.getElementById('health-score-btn');
    if (!btn) return;
    const active = homeState.contextMode === 'health';
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-expanded', active ? 'true' : 'false');
}

function toggleHomeHealthDetail(forceMode) {
    const next = typeof forceMode === 'string'
        ? forceMode
        : (homeState.contextMode === 'health' ? 'auto' : 'health');
    homeState.contextMode = next;
    syncHomeHealthButtonState();
    if (next === 'health') {
        document.querySelectorAll('#home-approvals .home-approval-card.selected').forEach((card) => {
            card.classList.remove('selected');
        });
    } else if (homeState.selectedApprovalKey) {
        document.querySelectorAll('#home-approvals .home-approval-card').forEach((card) => {
            card.classList.toggle('selected', card.dataset.key === homeState.selectedApprovalKey);
        });
    }
    renderHomeContextPanel();
    if (next === 'health' && window.innerWidth <= 1120) {
        const card = document.getElementById('home-evidence-card');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
}

function openHomeHealthIssue(resource, name, namespace) {
    if (!resource) return;
    if (typeof window.switchResource === 'function') {
        window.switchResource(resource);
        if (name) {
            setTimeout(() => {
                const filterInput = document.getElementById('filter-input');
                if (filterInput) {
                    filterInput.value = name;
                    filterInput.dispatchEvent(new Event('input', { bubbles: true }));
                }
            }, 180);
        }
    } else if (namespace || name) {
        openHomeAnomalyIncident(name || '', namespace || '', '');
    }
}

function selectHomeApproval(key) {
    homeState.contextMode = 'auto';
    syncHomeHealthButtonState();
    homeState.selectedApprovalKey = key;
    document.querySelectorAll('#home-approvals .home-approval-card').forEach((card) => {
        card.classList.toggle('selected', card.dataset.key === key);
    });
    renderHomeContextPanel();
}

function openHomeAskAI(promptText) {
    if (typeof window.shellNavChat === 'function') {
        window.shellNavChat();
    } else {
        const panel = document.getElementById('ai-panel');
        if (panel && panel.style.display === 'none' && typeof toggleAIPanel === 'function') {
            toggleAIPanel();
        }
    }
    const input = document.getElementById('ai-input');
    if (input && promptText) {
        input.value = typeof window.k13dTranslateText === 'function'
            ? window.k13dTranslateText(promptText)
            : promptText;
        input.focus();
    }
}

function openHomeAnomalyIncident(name, namespace, reason) {
    if (typeof window.showMockupView === 'function') {
        window.showMockupView('incident');
        if (name && typeof window.selectMockupIncidentByResource === 'function') {
            setTimeout(() => window.selectMockupIncidentByResource(name, namespace, reason), 250);
        }
    } else if (typeof window.switchResource === 'function') {
        window.switchResource('events');
    }
}

async function loadHomeApprovals(silent) {
    const el = document.getElementById('home-approvals');
    const countEl = document.getElementById('home-approvals-count');
    if (!el) return;
    if (!silent) homeSetEmpty(el, '승인 요청을 불러오는 중…');

    const [toolResult, accessResult] = await Promise.allSettled([
        fetchWithAuth('/api/approvals', { silentErrors: true }).then((r) => {
            if (!r.ok) throw new Error(`approvals ${r.status}`);
            return r.json();
        }),
        fetchWithAuth('/api/access/requests', { silentErrors: true }).then((r) => {
            if (!r.ok) throw new Error(`access requests ${r.status}`);
            return r.json();
        }),
    ]);

    const toolApprovals = toolResult.status === 'fulfilled'
        ? (toolResult.value.approvals || []) : [];
    const accessRequests = accessResult.status === 'fulfilled'
        ? (accessResult.value.requests || []) : [];

    if (toolResult.status === 'rejected' && accessResult.status === 'rejected') {
        homeState.approvals = [];
        homeState.selectedApprovalKey = null;
        homeSetEmpty(el, '승인 대기 목록을 불러오지 못했습니다.');
        if (countEl) countEl.textContent = '';
        updateHomeSummaryLine();
        renderHomeContextPanel();
        return;
    }

    const combined = [
        ...toolApprovals.map((a) => ({
            key: `tool:${a.id}`,
            kind: 'tool',
            id: a.id,
            agent: a.tool_name || 'AI 도구',
            category: a.category || 'write',
            title: `${a.tool_name || 'kubectl'} 실행 승인 요청`,
            command: a.command || '',
            target: a.resource || a.namespace || '현재 클러스터',
            reason: a.reason || a.description || '쓰기/변경 작업 정책에 따라 사용자 승인이 필요합니다.',
            rollback: '실행 전 매니페스트 및 롤아웃 히스토리로 복구 가능',
            time: a.timestamp,
        })),
        ...accessRequests.map((r) => ({
            key: `access:${r.id}`,
            kind: 'access',
            id: r.id,
            agent: r.requested_by || '사용자',
            category: 'access',
            title: `${r.action || '접근'} 권한 승인 요청`,
            command: [r.action, r.resource, r.namespace].filter(Boolean).join(' '),
            target: [r.resource, r.namespace].filter(Boolean).join(' · ') || '클러스터 권한',
            reason: r.reason || '권한 상승 또는 리소스 접근 요청',
            rollback: '승인 후 권한 회수 가능',
            time: r.created_at,
        })),
    ];

    homeState.approvals = combined;
    if (!combined.some((item) => item.key === homeState.selectedApprovalKey)) {
        homeState.selectedApprovalKey = combined.length ? combined[0].key : null;
    }

    if (countEl) countEl.textContent = combined.length > 0 ? String(combined.length) : '0';
    if (typeof window.refreshMockupApprovalsBadge === 'function') {
        window.refreshMockupApprovalsBadge();
    }

    if (combined.length === 0) {
        homeSetEmpty(el, '승인 대기 중인 요청이 없습니다. AI가 쓰기 작업을 제안하면 여기에 표시됩니다.');
        updateHomeSummaryLine();
        renderHomeContextPanel();
        return;
    }

    el.innerHTML = combined.map((item) => {
        const selected = item.key === homeState.selectedApprovalKey ? ' selected' : '';
        const badgeLabel = item.category === 'dangerous' ? '위험 · ask'
            : item.category === 'access' ? '권한 · ask'
            : '변경 · ask';
        const approveCall = item.kind === 'tool'
            ? `decideToolApproval('${homeEscape(item.id)}', true)`
            : `decideAccessRequest('${homeEscape(item.id)}', true)`;
        const rejectCall = item.kind === 'tool'
            ? `decideToolApproval('${homeEscape(item.id)}', false)`
            : `decideAccessRequest('${homeEscape(item.id)}', false)`;

        return `
        <div class="home-approval-card${selected}" data-key="${homeEscape(item.key)}" onclick="selectHomeApproval('${homeEscape(item.key)}')">
            <div class="home-approval-head">
                <span class="home-agent-chip">${homeEscape(item.agent.charAt(0).toUpperCase())}</span>
                <span class="home-approval-tool">${homeEscape(item.agent)}</span>
                <span class="home-badge home-badge-${homeEscape(item.category)}">${homeEscape(badgeLabel)}</span>
                <span class="home-time">${homeEscape(homeTime(item.time))}</span>
            </div>
            <div class="home-approval-title">${homeEscape(item.title)}</div>
            <div class="home-cmd-wrap">
                <code class="home-approval-command"><span class="home-cmd-prompt">$ </span>${homeEscape(item.command || '(명령 없음)')}</code>
                <button type="button" class="home-copy-btn" title="명령 복사" aria-label="명령 복사"
                    onclick="event.stopPropagation(); homeCopyText('${homeEscape(item.command).replace(/'/g, '&#39;')}')">⧉</button>
            </div>
            <div class="home-approval-meta">
                <div><span>대상</span><strong>${homeEscape(item.target)}</strong></div>
                <div><span>근거</span><strong>${homeEscape(item.reason)}</strong></div>
                <div><span>복구</span><strong>${homeEscape(item.rollback)}</strong></div>
            </div>
            <div class="home-approval-actions" onclick="event.stopPropagation()">
                <button type="button" class="home-btn home-btn-approve" onclick="${approveCall}">승인하고 실행</button>
                <button type="button" class="home-btn home-btn-deny" onclick="${rejectCall}">거절</button>
                <button type="button" class="home-btn home-btn-ghost" onclick="showMockupView('approvals')">상세 보기</button>
            </div>
        </div>`;
    }).join('');

    updateHomeSummaryLine();
    renderHomeContextPanel();
}

async function decideToolApproval(id, approved) {
    try {
        const resp = await fetchWithAuth('/api/tool/approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, approved }),
        });
        if (!resp.ok) throw new Error(`approve ${resp.status}`);
        if (typeof showToast === 'function') {
            showToast(approved ? '승인하고 실행을 요청했습니다.' : '요청을 거절했습니다.', approved ? 'success' : 'info');
        }
    } catch (e) {
        console.error('Failed to decide tool approval:', e);
        if (typeof showToast === 'function') showToast('승인 처리에 실패했습니다.', 'error');
    }
    loadHomeApprovals(true);
    loadHomeAIActivity();
}

async function decideAccessRequest(id, approved) {
    try {
        const resp = await fetchWithAuth(`/api/access/${approved ? 'approve' : 'deny'}/${encodeURIComponent(id)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
        });
        if (!resp.ok) throw new Error(`access decision ${resp.status}`);
        if (typeof showToast === 'function') {
            showToast(approved ? '접근 요청을 승인했습니다.' : '접근 요청을 거절했습니다.', approved ? 'success' : 'info');
        }
    } catch (e) {
        console.error('Failed to decide access request:', e);
        if (typeof showToast === 'function') showToast('접근 요청 처리에 실패했습니다.', 'error');
    }
    loadHomeApprovals(true);
}

// Compute weighted health breakdown from /api/overview.
// Nodes ready (40%), healthy pods = Running + Succeeded (30%), deployments healthy (30%).
function computeHomeHealthBreakdown(ov) {
    if (!ov) return null;
    const nodesTotal = ov.nodes?.total || 0;
    const nodesReady = ov.nodes?.ready || 0;
    const podsTotal = ov.pods?.total || 0;
    const podsRunning = ov.pods?.running || 0;
    const podsSucceeded = ov.pods?.succeeded || 0;
    const podsPending = ov.pods?.pending || 0;
    const podsFailed = ov.pods?.failed || 0;
    const podsHealthy = typeof ov.pods?.healthy === 'number'
        ? ov.pods.healthy
        : (podsRunning + podsSucceeded);
    const depsTotal = ov.deployments?.total || 0;
    const depsHealthy = ov.deployments?.healthy || 0;

    const rawParts = [
        {
            key: 'nodes',
            label: '노드 Ready',
            resource: 'nodes',
            weight: 40,
            ok: nodesReady,
            total: nodesTotal,
            subNote: nodesTotal > nodesReady ? `비정상 ${nodesTotal - nodesReady}개` : '모두 정상',
        },
        {
            key: 'pods',
            label: '정상 파드',
            resource: 'pods',
            weight: 30,
            ok: podsHealthy,
            total: podsTotal,
            subNote: podsSucceeded > 0
                ? `Running ${podsRunning} · Succeeded ${podsSucceeded}`
                : (podsTotal > podsHealthy ? `미실행 ${podsTotal - podsHealthy}개` : '모두 정상'),
        },
        {
            key: 'deployments',
            label: '정상 디플로이먼트',
            resource: 'deployments',
            weight: 30,
            ok: depsHealthy,
            total: depsTotal,
            subNote: depsTotal > depsHealthy ? `레플리카 미달 ${depsTotal - depsHealthy}개` : '모두 정상',
        },
    ];

    const activeParts = rawParts.filter((part) => part.total > 0);
    if (activeParts.length === 0) return null;

    const weightSum = activeParts.reduce((sum, part) => sum + part.weight, 0);
    const items = rawParts.map((part) => {
        if (part.total <= 0) {
            return { ...part, active: false, maxPoints: 0, earned: 0, deducted: 0, ratio: 1 };
        }
        const maxPoints = (part.weight / weightSum) * 100;
        const ratio = Math.min(1, Math.max(0, part.ok / part.total));
        const earned = maxPoints * ratio;
        const deducted = Math.max(0, maxPoints - earned);
        return { ...part, active: true, maxPoints, earned, deducted, ratio };
    });

    const totalEarned = items.reduce((sum, item) => sum + item.earned, 0);
    const score = Math.round(totalEarned);
    const state = score >= 90 ? '양호' : score >= 70 ? '주의' : '위험';
    const color = score >= 90 ? 'var(--green)' : score >= 70 ? 'var(--amber)' : 'var(--red)';
    const issues = Array.isArray(ov.issues) ? ov.issues : [];

    return {
        score,
        state,
        color,
        items,
        issues,
        podPhases: {
            running: podsRunning,
            succeeded: podsSucceeded,
            pending: podsPending,
            failed: podsFailed,
            other: Math.max(0, podsTotal - podsRunning - podsSucceeded - podsPending - podsFailed),
        },
        timestamp: ov.timestamp || null,
    };
}

function fmtHealthPoints(val) {
    return (Math.round(val * 10) / 10).toFixed(1).replace(/\.0$/, '');
}

function renderHomeHealthPopover(breakdown) {
    const popEl = document.getElementById('health-score-popover');
    if (!popEl) return;
    if (!breakdown) {
        popEl.innerHTML = '<div class="health-pop-empty">집계 가능한 노드·파드·디플로이먼트 데이터가 없습니다.</div>';
        return;
    }

    const rowsHtml = breakdown.items.map((item) => {
        if (!item.active) {
            return `
            <div class="health-pop-row is-muted">
                <div class="health-pop-row-head">
                    <span>${homeEscape(item.label)} <small>(가중치 ${item.weight})</small></span>
                    <span class="health-pop-pts">대상 없음</span>
                </div>
            </div>`;
        }
        const pct = Math.round(item.ratio * 100);
        const barColor = pct >= 95 ? 'var(--green)' : pct >= 70 ? 'var(--amber)' : 'var(--red)';
        const dedBadge = item.deducted >= 0.05
            ? `<span class="health-pop-deduct">-${fmtHealthPoints(item.deducted)}</span>`
            : '';
        return `
        <div class="health-pop-row">
            <div class="health-pop-row-head">
                <span class="health-pop-name">${homeEscape(item.label)} <small>${item.ok}/${item.total}</small></span>
                <span class="health-pop-pts">${dedBadge}<strong>${fmtHealthPoints(item.earned)}</strong><small>/${fmtHealthPoints(item.maxPoints)}점</small></span>
            </div>
            <div class="health-pop-bar"><span style="width:${pct}%;background:${barColor};"></span></div>
            <div class="health-pop-sub">${homeEscape(item.subNote)}</div>
        </div>`;
    }).join('');

    const issueSummary = breakdown.issues.length > 0
        ? `감점 원인 리소스 ${breakdown.issues.length}건 · 클릭해 상세 보기`
        : '감점 원인 없음 · 클릭해 상세 내역 보기';

    popEl.innerHTML = `
        <div class="health-pop-head">
            <span class="health-pop-title">건강 점수 산출 근거</span>
            <span class="health-pop-score" style="color:${breakdown.color};">${breakdown.score}점 · ${homeEscape(breakdown.state)}</span>
        </div>
        <div class="health-pop-rows">${rowsHtml}</div>
        <div class="health-pop-legend">
            <span>90+ 양호 · 70–89 주의 · &lt;70 위험</span>
            <span>Succeeded 파드 정상 포함</span>
        </div>
        <div class="health-pop-cta">${homeEscape(issueSummary)}</div>
    `;
}

// Health score ring (mockup "건강 점수"): weighted from real /api/overview
// counts — nodes ready 40, healthy pods (Running + Succeeded) 30, deployments healthy 30.
function renderHomeHealthScore(ov) {
    homeState.overview = ov || null;
    const breakdown = computeHomeHealthBreakdown(ov);
    homeState.healthBreakdown = breakdown;

    const numEl = document.getElementById('health-score-num');
    const stateEl = document.getElementById('health-score-state');
    const ringEl = document.getElementById('health-ring-progress');
    const btnEl = document.getElementById('health-score-btn');
    if (!numEl || !stateEl) return;

    renderHomeHealthPopover(breakdown);

    if (!breakdown) {
        numEl.textContent = '–';
        stateEl.textContent = '데이터 없음';
        if (ringEl) ringEl.style.strokeDashoffset = '144.5';
        if (btnEl) btnEl.setAttribute('aria-label', '클러스터 건강 점수 데이터 없음');
        if (homeState.contextMode === 'health') renderHomeContextPanel();
        return;
    }

    numEl.textContent = String(breakdown.score);
    stateEl.textContent = breakdown.state;
    stateEl.style.color = breakdown.color;
    if (ringEl) {
        ringEl.style.stroke = breakdown.color;
        ringEl.style.strokeDashoffset = String(144.5 * (1 - breakdown.score / 100));
    }
    if (btnEl) {
        btnEl.setAttribute('aria-label', `클러스터 건강 점수 ${breakdown.score}점, ${breakdown.state}. 클릭하여 산출 근거 상세 보기`);
    }
    if (homeState.contextMode === 'health') renderHomeContextPanel();
}

async function loadHomeAnomalies() {
    const el = document.getElementById('home-anomalies');
    const countEl = document.getElementById('home-anomalies-count');
    if (!el) return;
    homeSetEmpty(el, '이상 징후를 확인하는 중…');
    try {
        const [eventsResp, overviewResp] = await Promise.all([
            fetchWithAuth('/api/k8s/events?namespace=', { silentErrors: true }),
            fetchWithAuth('/api/overview', { silentErrors: true }),
        ]);
        const items = [];
        if (overviewResp.ok) {
            const ov = await overviewResp.json();
            renderHomeHealthScore(ov);
            const notReady = (ov.nodes?.total || 0) - (ov.nodes?.ready || 0);
            const healthyPods = typeof ov.pods?.healthy === 'number'
                ? ov.pods.healthy
                : ((ov.pods?.running || 0) + (ov.pods?.succeeded || 0));
            const unhealthyPods = Math.max(0, (ov.pods?.total || 0) - healthyPods);
            const unhealthy = (ov.deployments?.total || 0) - (ov.deployments?.healthy || 0);
            if (notReady > 0) {
                items.push({
                    level: 'danger',
                    title: `비정상 노드 ${notReady}개`,
                    sub: 'Ready 상태가 아닌 노드가 감지되었습니다.',
                    resource: 'nodes',
                });
            }
            if (unhealthyPods > 0) {
                items.push({
                    level: 'warn',
                    title: `비정상 파드 ${unhealthyPods}개`,
                    sub: 'Running/Succeeded 상태가 아닌 파드가 있습니다.',
                    resource: 'pods',
                });
            }
            if (unhealthy > 0) {
                items.push({
                    level: 'warn',
                    title: `비정상 디플로이먼트 ${unhealthy}개`,
                    sub: '원하는 레플리카 수에 도달하지 못했습니다.',
                    resource: 'deployments',
                });
            }
        }
        if (eventsResp.ok) {
            const data = await eventsResp.json();
            (data.items || [])
                .filter((evt) => (evt.type || '').toLowerCase() === 'warning')
                .slice(0, 8)
                .forEach((evt) => {
                    const reason = evt.reason || 'Warning';
                    const isCrit = /oom|crashloop|backoff|failed|unhealthy|evict|notready/i.test(reason + ' ' + (evt.message || ''));
                    const objName = evt.objectName || evt.involvedObject?.name || evt.object || '';
                    const ns = evt.namespace || '';
                    items.push({
                        level: isCrit ? 'danger' : 'warn',
                        title: objName ? `${reason} · ${objName}` : reason,
                        sub: (ns ? `${ns} · ` : '') + (evt.message || '경고 이벤트가 발생했습니다.'),
                        time: /^\d{4}-\d{2}-\d{2}T/.test(String(evt.lastSeen || ''))
                            ? homeTime(evt.lastSeen)
                            : (evt.lastSeen || evt.age || ''),
                        name: objName,
                        namespace: ns,
                        reason: reason,
                    });
                });
        }
        homeState.anomalies = items;
        if (countEl) countEl.textContent = String(items.length);
        updateHomeSummaryLine();
        renderHomeContextPanel();

        if (items.length === 0) {
            homeSetEmpty(el, '감지된 이상 징후가 없습니다.');
            return;
        }
        el.innerHTML = items.map((item) => {
            const badge = item.level === 'danger' ? '심각' : '주의';
            const onClick = item.resource
                ? `switchResource('${homeEscape(item.resource)}')`
                : `openHomeAnomalyIncident('${homeEscape(item.name || '')}', '${homeEscape(item.namespace || '')}', '${homeEscape(item.reason || '')}')`;
            return `
            <button type="button" class="home-anomaly-item home-anomaly-${item.level}" onclick="${onClick}">
                <span class="home-sev home-sev-${item.level}"><span class="home-anomaly-dot"></span>${badge}</span>
                <span class="home-anomaly-body">
                    <span class="home-anomaly-title">${homeEscape(item.title)}</span>
                    <span class="home-anomaly-sub">${homeEscape(item.sub)}</span>
                </span>
                <span class="home-time">${homeEscape(item.time || '')}</span>
                <span class="home-chev" aria-hidden="true">›</span>
            </button>`;
        }).join('');
    } catch (e) {
        renderHomeHealthScore(null);
        homeState.anomalies = [];
        if (countEl) countEl.textContent = '';
        console.error('Failed to load anomalies:', e);
        homeSetEmpty(el, '이상 징후를 불러오지 못했습니다.');
        updateHomeSummaryLine();
    }
}

async function loadHomeAIActivity() {
    const el = document.getElementById('home-ai-activity');
    if (!el) return;
    homeSetEmpty(el, '최근 AI 활동을 불러오는 중…');
    try {
        const resp = await fetchWithAuth('/api/audit?only_llm=true', { silentErrors: true });
        if (!resp.ok) throw new Error(`audit ${resp.status}`);
        const data = await resp.json();
        const logs = (data.logs || []).slice(0, 8);
        if (logs.length === 0) {
            homeSetEmpty(el, '최근 기록된 AI 활동이 없습니다.');
            return;
        }
        el.innerHTML = `<div class="home-timeline">${logs.map((log) => {
            const action = log.llm_tool || log.action || log.tool_name || 'AI 작업';
            const target = [log.resource, log.namespace].filter(Boolean).join(' · ');
            const detail = log.llm_command ? `$ ${log.llm_command}` : (log.details || '');
            const failed = log.success === false || log.error || (log.result || '').toLowerCase() === 'error';
            const approverTag = log.llm_approved ? '<span class="home-tl-tag ok">승인됨</span>' : '';
            const statusTag = `<span class="home-tl-tag ${failed ? 'err' : 'ok'}">${failed ? '실패' : '성공'}</span>`;
            return `
            <div class="home-tl-item">
                <div class="home-tl-rail"><span class="home-activity-dot ${failed ? 'is-error' : 'is-ok'}"></span></div>
                <div class="home-tl-body">
                    <div class="home-tl-head">
                        <span class="home-tl-agent">${homeEscape(log.user || 'AI 어시스턴트')}</span>
                        <span class="home-tl-action">${homeEscape(action)}${target ? ` · ${homeEscape(target)}` : ''}</span>
                        <span class="home-time">${homeEscape(homeTime(log.timestamp || log.created_at || log.time))}</span>
                    </div>
                    ${detail ? `<div class="home-tl-detail">${homeEscape(detail)}</div>` : ''}
                    <div class="home-tl-tags">${approverTag}${statusTag}</div>
                </div>
            </div>`;
        }).join('')}</div>`;
    } catch (e) {
        console.error('Failed to load AI activity:', e);
        homeSetEmpty(el, 'AI 활동 로그를 불러올 수 없습니다.');
    }
}

async function loadHomePolicyGate() {
    try {
        const resp = await fetchWithAuth('/api/settings/tool-approval', { silentErrors: true });
        if (resp.ok) {
            homeState.policy = await resp.json();
            if (typeof window.syncTopbarPolicyStatus === 'function') {
                window.syncTopbarPolicyStatus(homeState.policy);
            }
        }
    } catch (e) {
        /* keep default fallback */
    }
    renderHomePolicyCard();
}

function renderHomePolicyCard() {
    const gateCard = document.getElementById('home-gate-card');
    if (!gateCard) return;
    const p = homeState.policy || {
        auto_approve_read_only: false,
        require_approval_for_write: true,
        block_dangerous: true,
        require_approval_for_unknown: true,
    };
    const roVerdict = p.auto_approve_read_only ? ['allow', 'ALLOW'] : ['ask', 'ASK'];
    const writeVerdict = p.require_approval_for_write ? ['ask', 'ASK'] : ['allow', 'ALLOW'];
    const dangerVerdict = p.block_dangerous ? ['deny', 'DENY'] : ['ask', 'ASK'];
    const unknownVerdict = p.require_approval_for_unknown ? ['ask', 'ASK'] : ['allow', 'ALLOW'];
    const rows = [
        ['읽기 전용 조회', roVerdict],
        ['쓰기 · 변경 작업', writeVerdict],
        ['위험 · 파괴 명령', dangerVerdict],
        ['미분류 명령', unknownVerdict],
    ];
    gateCard.innerHTML = `
        <div class="home-ctx-label">정책 게이트</div>
        <div class="home-gate-rows">
            ${rows.map(([label, [cls, text]]) => `
                <div class="home-gate-row">
                    <span>${label}</span>
                    <span class="home-verdict ${cls}">${text}</span>
                </div>`).join('')}
        </div>
        <p class="home-ctx-foot">승인 타임아웃 ${homeEscape(String(p.approval_timeout_seconds || 60))}초 · 변경 시 즉시 적용</p>
        <button type="button" class="home-ctx-link-btn" onclick="showMockupView('policy')">정책 규칙 관리 열기 →</button>
    `;
}

function renderHomeHealthDetailCard(card, sub) {
    const b = homeState.healthBreakdown;
    if (sub) sub.textContent = b ? `${b.score}점 · ${b.state}` : '건강 점수';
    if (!b) {
        card.innerHTML = `
            <div class="home-health-ctx-head">
                <div class="home-ctx-label">건강 점수 상세 근거</div>
                <button type="button" class="home-health-back-btn" onclick="toggleHomeHealthDetail('auto')">닫기</button>
            </div>
            <p class="home-ctx-text">클러스터 건강 점수를 계산할 리소스 데이터가 아직 없습니다.</p>
        `;
        return;
    }

    const rowsHtml = b.items.map((item) => {
        if (!item.active) {
            return `
            <div class="home-health-row is-muted">
                <div class="home-health-row-top">
                    <span>${homeEscape(item.label)}</span>
                    <span>대상 없음</span>
                </div>
            </div>`;
        }
        const pct = Math.round(item.ratio * 100);
        const barColor = pct >= 95 ? 'var(--green)' : pct >= 70 ? 'var(--amber)' : 'var(--red)';
        const dedHtml = item.deducted >= 0.05
            ? `<span class="home-health-deduct">-${fmtHealthPoints(item.deducted)}점</span>`
            : `<span class="home-health-ok">만점</span>`;
        return `
        <button type="button" class="home-health-row" onclick="switchResource('${homeEscape(item.resource)}')">
            <div class="home-health-row-top">
                <span class="home-health-row-name">${homeEscape(item.label)} <small>(${item.ok}/${item.total})</small></span>
                <span class="home-health-row-pts">${dedHtml} <strong>${fmtHealthPoints(item.earned)}</strong><small>/${fmtHealthPoints(item.maxPoints)}</small></span>
            </div>
            <div class="health-pop-bar"><span style="width:${pct}%;background:${barColor};"></span></div>
            <div class="home-health-row-sub">${homeEscape(item.subNote)} · 가중치 ${item.weight}%</div>
        </button>`;
    }).join('');

    const phases = b.podPhases || {};
    const phaseChips = [
        phases.running > 0 ? `<span class="home-phase-chip ok">Running ${phases.running}</span>` : '',
        phases.succeeded > 0 ? `<span class="home-phase-chip ok">Succeeded ${phases.succeeded} (정상)</span>` : '',
        phases.pending > 0 ? `<span class="home-phase-chip warn">Pending ${phases.pending}</span>` : '',
        phases.failed > 0 ? `<span class="home-phase-chip err">Failed ${phases.failed}</span>` : '',
        phases.other > 0 ? `<span class="home-phase-chip warn">기타 ${phases.other}</span>` : '',
    ].filter(Boolean).join('');

    const shownIssues = b.issues.slice(0, 8);
    const moreIssues = Math.max(0, b.issues.length - shownIssues.length);
    const issuesHtml = shownIssues.length > 0
        ? shownIssues.map((iss) => {
            const sevClass = iss.kind === 'node' ? 'is-danger' : 'is-warn';
            const prefix = iss.namespace ? `${iss.namespace}/` : '';
            const safeRes = homeEscape(iss.resource || 'pods').replace(/'/g, '&#39;');
            const safeName = homeEscape(iss.name || '').replace(/'/g, '&#39;');
            const safeNs = homeEscape(iss.namespace || '').replace(/'/g, '&#39;');
            return `
            <button type="button" class="home-evidence-link home-health-issue" onclick="openHomeHealthIssue('${safeRes}', '${safeName}', '${safeNs}')">
                <span class="home-anomaly-dot ${sevClass}"></span>
                <span class="home-health-issue-main">
                    <span class="home-health-issue-name">${homeEscape(iss.kind)}/${homeEscape(prefix + iss.name)}</span>
                    <span class="home-health-issue-status">${homeEscape(iss.status)}</span>
                </span>
                <span class="home-chev">›</span>
            </button>`;
        }).join('') + (moreIssues > 0 ? `<div class="home-health-more">외 ${moreIssues}건 더 있음</div>` : '')
        : '<p class="home-ctx-text">현재 감점을 유발하는 비정상 리소스가 없습니다.</p>';

    const issueSummaryForAI = shownIssues.length > 0
        ? shownIssues.slice(0, 5).map((i) => `${i.kind}/${i.namespace ? i.namespace + '/' : ''}${i.name}(${i.status})`).join(', ')
        : '감점 리소스 없음';
    const aiPrompt = `현재 클러스터 건강 점수가 ${b.score}점(${b.state})입니다. 감점 항목과 원인 리소스(${issueSummaryForAI})를 분석하고 우선 조치할 사항을 알려줘.`;

    card.innerHTML = `
        <div class="home-health-ctx-head">
            <div class="home-ctx-label">건강 점수 상세 근거</div>
            <button type="button" class="home-health-back-btn" onclick="toggleHomeHealthDetail('auto')">닫기</button>
        </div>
        <div class="home-health-score-banner">
            <strong style="color:${b.color};">${b.score}점</strong>
            <span class="home-health-grade" style="color:${b.color};">${homeEscape(b.state)}</span>
            <span class="home-health-time">${b.timestamp ? homeEscape(homeTime(b.timestamp)) : ''}</span>
        </div>
        <p class="home-health-formula">가중 평균(노드 40 · 파드 30 · 디플로이먼트 30) · <code>Succeeded</code> 파드 정상 포함</p>
        <div class="home-health-rows">${rowsHtml}</div>
        ${phaseChips ? `<div class="home-phase-chips">${phaseChips}</div>` : ''}
        <div class="home-ctx-label" style="margin-top:12px;">감점 원인 리소스 (${b.issues.length})</div>
        <div class="home-health-issues">${issuesHtml}</div>
        <div class="home-ctx-actions">
            <button type="button" class="home-ctx-link-btn" onclick="openHomeAskAI('${homeEscape(aiPrompt).replace(/'/g, '&#39;')}')">AI에게 감점 원인 분석 요청 →</button>
            <button type="button" class="home-ctx-link-btn" onclick="showMockupView('incident')">인시던트 화면에서 확인 →</button>
        </div>
    `;
}

function renderHomeContextPanel() {
    const card = document.getElementById('home-evidence-card');
    const sub = document.getElementById('home-ctx-sub');
    if (!card) return;

    if (homeState.contextMode === 'health') {
        renderHomeHealthDetailCard(card, sub);
        return;
    }

    const selected = homeState.approvals.find((item) => item.key === homeState.selectedApprovalKey);
    if (selected) {
        if (sub) sub.textContent = selected.agent;
        card.innerHTML = `
            <div class="home-ctx-label">선택된 승인 요청 근거</div>
            <div class="home-ctx-title">${homeEscape(selected.title)}</div>
            <p class="home-ctx-text">${homeEscape(selected.reason)}</p>
            <div class="home-ctx-kv">
                <div><span>대상</span><code>${homeEscape(selected.target)}</code></div>
                <div><span>유형</span><span>${homeEscape(selected.category)}</span></div>
                <div><span>복구 방안</span><span>${homeEscape(selected.rollback)}</span></div>
            </div>
            <div class="home-ctx-actions">
                <button type="button" class="home-ctx-link-btn" onclick="showMockupView('approvals')">승인 대기함에서 검토 →</button>
                <button type="button" class="home-ctx-link-btn" onclick="openHomeAskAI('${homeEscape(`다음 명령의 영향 범위와 안전성을 분석해줘: ${selected.command}`).replace(/'/g, '&#39;')}')">AI에게 영향도 질문 →</button>
            </div>
        `;
        return;
    }

    const cluster = (document.getElementById('cluster-name')?.textContent || 'default').trim();
    if (sub) sub.textContent = cluster;
    const topAnomalies = homeState.anomalies.slice(0, 3);
    const anomalyLinks = topAnomalies.length
        ? topAnomalies.map((a) => `
            <button type="button" class="home-evidence-link" onclick="${a.resource ? `switchResource('${homeEscape(a.resource)}')` : `openHomeAnomalyIncident('${homeEscape(a.name || '')}', '${homeEscape(a.namespace || '')}', '${homeEscape(a.reason || '')}')`}">
                <span class="home-anomaly-dot ${a.level === 'danger' ? 'is-danger' : 'is-warn'}"></span>
                <span>${homeEscape(a.title)}</span>
                <span class="home-chev">›</span>
            </button>`).join('')
        : '<p class="home-ctx-text">현재 조사할 이상 징후가 없습니다. 리소스나 토폴로지에서 클러스터 상태를 둘러볼 수 있습니다.</p>';

    card.innerHTML = `
        <div class="home-ctx-label">클러스터 포커스</div>
        <div class="home-ctx-title">${homeEscape(cluster)}</div>
        ${anomalyLinks}
        <div class="home-ctx-actions">
            <button type="button" class="home-ctx-link-btn" onclick="openHomeAskAI('현재 클러스터의 이상 징후와 주의해야 할 리소스를 요약해줘')">AI에게 클러스터 점검 요청 →</button>
            <button type="button" class="home-ctx-link-btn" onclick="showTopology()">실시간 토폴로지 열기 →</button>
        </div>
    `;
}
