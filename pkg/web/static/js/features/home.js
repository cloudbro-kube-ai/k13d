/**
 * Home — "Today's Cluster" (#150)
 *
 * Sections: summary cards (existing loadClusterOverview in app.js),
 * pending approvals (GET /api/approvals + GET /api/access/requests),
 * anomalies (Warning events + unhealthy counts from /api/overview),
 * recent AI activity (GET /api/audit?only_llm=true).
 * Each section loads independently with its own loading/empty/error state.
 * Approval decisions reuse POST /api/tool/approve and
 * POST /api/access/approve/{id} / deny/{id}.
 */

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
    return d.toLocaleString();
}

function homeSetEmpty(el, message) {
    if (el) el.innerHTML = `<p class="home-empty">${homeEscape(message)}</p>`;
}

// Overrides the app.js definition (bundle order: app.js, shared.js, home.js).
function loadOverviewData() {
    loadClusterOverview();
    loadHomeApprovals();
    loadHomeAnomalies();
    loadHomeAIActivity();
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

async function loadHomeApprovals(silent) {
    const el = document.getElementById('home-approvals');
    const countEl = document.getElementById('home-approvals-count');
    if (!el) return;
    if (!silent) homeSetEmpty(el, 'Loading approvals...');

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
        homeSetEmpty(el, 'Could not load pending approvals.');
        if (countEl) countEl.textContent = '';
        return;
    }

    const total = toolApprovals.length + accessRequests.length;
    if (countEl) countEl.textContent = total > 0 ? `(${total})` : '';
    if (total === 0) {
        homeSetEmpty(el, 'Nothing waiting for approval.');
        return;
    }

    const toolCards = toolApprovals.map((a) => `
        <div class="home-approval-card">
            <div class="home-approval-head">
                <span class="home-badge home-badge-${homeEscape(a.category || 'write')}">${homeEscape(a.category || 'write')}</span>
                <span class="home-approval-tool">${homeEscape(a.tool_name || 'tool call')}</span>
                <span class="home-time">${homeEscape(homeTime(a.timestamp))}</span>
            </div>
            <code class="home-approval-command">${homeEscape(a.command || '')}</code>
            <div class="home-approval-actions">
                <button class="home-btn home-btn-approve" onclick="decideToolApproval('${homeEscape(a.id)}', true)">Approve</button>
                <button class="home-btn home-btn-deny" onclick="decideToolApproval('${homeEscape(a.id)}', false)">Reject</button>
            </div>
        </div>`).join('');

    const accessCards = accessRequests.map((r) => `
        <div class="home-approval-card">
            <div class="home-approval-head">
                <span class="home-badge home-badge-access">access</span>
                <span class="home-approval-tool">${homeEscape(r.requested_by || 'unknown')}</span>
                <span class="home-time">${homeEscape(homeTime(r.created_at))}</span>
            </div>
            <code class="home-approval-command">${homeEscape([r.action, r.resource, r.namespace].filter(Boolean).join(' '))}${r.reason ? ` — ${homeEscape(r.reason)}` : ''}</code>
            <div class="home-approval-actions">
                <button class="home-btn home-btn-approve" onclick="decideAccessRequest('${homeEscape(r.id)}', true)">Approve</button>
                <button class="home-btn home-btn-deny" onclick="decideAccessRequest('${homeEscape(r.id)}', false)">Reject</button>
            </div>
        </div>`).join('');

    el.innerHTML = toolCards + accessCards;
}

async function decideToolApproval(id, approved) {
    try {
        const resp = await fetchWithAuth('/api/tool/approve', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, approved }),
        });
        if (!resp.ok) throw new Error(`approve ${resp.status}`);
    } catch (e) {
        console.error('Failed to decide tool approval:', e);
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
    } catch (e) {
        console.error('Failed to decide access request:', e);
    }
    loadHomeApprovals(true);
}

async function loadHomeAnomalies() {
    const el = document.getElementById('home-anomalies');
    if (!el) return;
    homeSetEmpty(el, 'Loading anomalies...');
    try {
        const [eventsResp, overviewResp] = await Promise.all([
            fetchWithAuth('/api/k8s/events?namespace=', { silentErrors: true }),
            fetchWithAuth('/api/overview', { silentErrors: true }),
        ]);
        const items = [];
        if (overviewResp.ok) {
            const ov = await overviewResp.json();
            const notReady = (ov.nodes?.total || 0) - (ov.nodes?.ready || 0);
            const notRunning = (ov.pods?.total || 0) - (ov.pods?.running || 0);
            const unhealthy = (ov.deployments?.total || 0) - (ov.deployments?.healthy || 0);
            if (notReady > 0) items.push({ level: 'danger', text: `${notReady} node(s) not ready` });
            if (notRunning > 0) items.push({ level: 'warn', text: `${notRunning} pod(s) not running` });
            if (unhealthy > 0) items.push({ level: 'warn', text: `${unhealthy} deployment(s) unhealthy` });
        }
        if (eventsResp.ok) {
            const data = await eventsResp.json();
            (data.items || [])
                .filter((evt) => (evt.type || '').toLowerCase() === 'warning')
                .slice(0, 8)
                .forEach((evt) => items.push({
                    level: 'warn',
                    text: evt.message || 'Warning event',
                    time: evt.lastSeen || evt.age || '',
                }));
        }
        if (items.length === 0) {
            homeSetEmpty(el, 'No anomalies detected.');
            return;
        }
        el.innerHTML = items.map((item) => `
            <div class="home-anomaly-item home-anomaly-${item.level}">
                <span class="home-anomaly-dot"></span>
                <span class="home-anomaly-text">${homeEscape(item.text)}</span>
                <span class="home-time">${homeEscape(item.time || '')}</span>
            </div>`).join('');
    } catch (e) {
        console.error('Failed to load anomalies:', e);
        homeSetEmpty(el, 'Could not load anomalies.');
    }
}

async function loadHomeAIActivity() {
    const el = document.getElementById('home-ai-activity');
    if (!el) return;
    homeSetEmpty(el, 'Loading AI activity...');
    try {
        const resp = await fetchWithAuth('/api/audit?only_llm=true', { silentErrors: true });
        if (!resp.ok) throw new Error(`audit ${resp.status}`);
        const data = await resp.json();
        const logs = (data.logs || []).slice(0, 10);
        if (logs.length === 0) {
            homeSetEmpty(el, 'No recent AI activity.');
            return;
        }
        el.innerHTML = logs.map((log) => {
            const action = log.action || log.tool_name || log.command || 'AI action';
            const target = [log.resource, log.namespace].filter(Boolean).join('/');
            const failed = log.success === false || log.error || (log.result || '').toLowerCase() === 'error';
            return `
            <div class="home-activity-item">
                <span class="home-activity-dot ${failed ? 'is-error' : 'is-ok'}"></span>
                <span class="home-activity-text">${homeEscape(action)}${target ? ` <span class="home-activity-target">${homeEscape(target)}</span>` : ''}</span>
                <span class="home-time">${homeEscape(homeTime(log.timestamp || log.created_at || log.time))}</span>
            </div>`;
        }).join('');
    } catch (e) {
        console.error('Failed to load AI activity:', e);
        homeSetEmpty(el, 'AI activity unavailable.');
    }
}
