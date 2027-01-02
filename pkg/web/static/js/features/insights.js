// Audit logs and reports
let auditFilter = { onlyLLM: false, onlyErrors: false };

function showAuditLogs() {
    // Hide other custom views
    document.querySelectorAll('.custom-view-container').forEach(el => el.style.display = 'none');
    document.getElementById('main-panel').style.display = 'none';
    document.getElementById('topology-container').style.display = 'none';

    // Show audit container
    document.getElementById('audit-container').style.display = 'flex';

    // Sync filter checkboxes
    document.getElementById('audit-filter-llm-inline').checked = auditFilter.onlyLLM;
    document.getElementById('audit-filter-errors-inline').checked = auditFilter.onlyErrors;

    loadAuditContainerData();
}

async function loadAuditContainerData() {
    const body = document.getElementById('audit-body');
    body.innerHTML = '<div class="loading-placeholder">Loading audit logs...</div>';

    try {
        let params = new URLSearchParams();
        if (auditFilter.onlyLLM) params.append('only_llm', 'true');
        if (auditFilter.onlyErrors) params.append('only_errors', 'true');

        const resp = await fetchWithAuth('/api/audit?' + params.toString());
        if (!resp.ok) {
            const errText = await resp.text();
            throw new Error(errText || `HTTP ${resp.status}`);
        }
        const data = await resp.json();

        document.getElementById('audit-entry-count-inline').textContent =
            `Showing ${data.logs ? data.logs.length : 0} entries`;

        if (data.logs && data.logs.length > 0) {
            body.innerHTML = `
                <div class="table-container" style="padding:0;">
                    <table style="width:100%;border-collapse:separate;border-spacing:0;font-size:13px;">
                        <thead style="position:sticky;top:0;background:var(--bg-secondary);z-index:1;">
                            <tr>
                                <th style="padding:10px 12px;text-align:left;border-bottom:1px solid var(--border-color);">TIME</th>
                                <th style="padding:10px 12px;text-align:left;border-bottom:1px solid var(--border-color);">USER</th>
                                <th style="padding:10px 12px;text-align:left;border-bottom:1px solid var(--border-color);">K8S USER</th>
                                <th style="padding:10px 12px;text-align:left;border-bottom:1px solid var(--border-color);">ACTION</th>
                                <th style="padding:10px 12px;text-align:left;border-bottom:1px solid var(--border-color);">RESOURCE</th>
                                <th style="padding:10px 12px;text-align:left;border-bottom:1px solid var(--border-color);">SOURCE</th>
                                <th style="padding:10px 12px;text-align:center;border-bottom:1px solid var(--border-color);">STATUS</th>
                                <th style="padding:10px 12px;text-align:left;border-bottom:1px solid var(--border-color);">DETAILS</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${data.logs.map(log => {
                                const isLLM = log.action_type === 'llm' || log.llm_tool;
                                const statusBadge = log.success
                                    ? '<span style="color:var(--accent-green);">✓</span>'
                                    : '<span style="color:var(--accent-red);">✗</span>';
                                const actionBadge = getActionBadge(log.action, log.action_type);
                                const llmDetails = isLLM && log.llm_tool
                                    ? `<div style="margin-top:5px;padding:5px;background:var(--bg-tertiary);border-radius:4px;font-size:11px;word-wrap:break-word;">
                                                <strong>LLM Tool:</strong> ${escapeHtml(log.llm_tool)}<br>
                                                <strong>Command:</strong> <code style="color:var(--accent-yellow);word-wrap:break-word;white-space:pre-wrap;display:inline-block;max-width:100%;">${escapeHtml(log.llm_command || 'N/A')}</code><br>
                                                <strong>Approved:</strong> ${log.llm_approved ? 'Yes' : 'No'}
                                                ${log.llm_request ? `<br><strong>Question:</strong> <span style="word-wrap:break-word;white-space:pre-wrap;">${escapeHtml(log.llm_request)}</span>` : ''}
                                              </div>`
                                    : '';
                                const errorInfo = log.error_msg
                                    ? `<div style="color:var(--accent-red);margin-top:3px;font-size:11px;">Error: ${escapeHtml(log.error_msg)}</div>`
                                    : '';

                                return `
                                    <tr style="${!log.success ? 'background:rgba(239,68,68,0.1);' : (isLLM ? 'background:rgba(59,130,246,0.05);' : '')}">
                                        <td style="white-space:nowrap;padding:8px 12px;border-bottom:1px solid var(--border-color);">${formatDateTime(log.timestamp)}</td>
                                        <td style="padding:8px 12px;border-bottom:1px solid var(--border-color);">${escapeHtml(log.user || 'anonymous')}</td>
                                        <td style="padding:8px 12px;color:var(--accent-cyan);border-bottom:1px solid var(--border-color);">${escapeHtml(log.k8s_user || '-')}</td>
                                        <td style="padding:8px 12px;border-bottom:1px solid var(--border-color);">${actionBadge}</td>
                                        <td style="padding:8px 12px;border-bottom:1px solid var(--border-color);">${escapeHtml(log.resource)}</td>
                                        <td style="padding:8px 12px;border-bottom:1px solid var(--border-color);"><span style="padding:2px 6px;border-radius:3px;background:var(--bg-tertiary);font-size:11px;">${escapeHtml(log.source || 'unknown')}</span></td>
                                        <td style="text-align:center;padding:8px 12px;border-bottom:1px solid var(--border-color);">${statusBadge}</td>
                                        <td style="padding:8px 12px;max-width:400px;word-wrap:break-word;white-space:pre-wrap;border-bottom:1px solid var(--border-color);">
                                            ${escapeHtml(log.details).replace(/\n/g, '<br>')}
                                            ${llmDetails}
                                            ${errorInfo}
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `;
        } else {
            body.innerHTML = '<div class="loading-placeholder">No audit logs found</div>';
        }
    } catch (e) {
        console.error('Failed to load audit logs:', e);
        body.innerHTML = '<div class="loading-placeholder" style="color:var(--accent-red);">Failed to load audit logs</div>';
    }
}

function toggleAuditFilter(filterName) {
    auditFilter[filterName] = !auditFilter[filterName];
    loadAuditContainerData();
}

function getActionBadge(action, actionType) {
    return `<span style="padding:2px 8px;border-radius:4px;font-size:12px;">${escapeHtml(action)}</span>`;
}

function truncateText(text, maxLen) {
    if (!text) return '';
    return text.length > maxLen ? text.substring(0, maxLen) + '...' : text;
}

// ==========================================
// Topology View Functions
// Mockup presentation (k13d.html #view-topology): namespace group
// boxes (G6 combos), node cards (kind badge + name + sub + status
// dot), traffic/ref/sched edges, context panel on the right.
// Data still comes from /api/topology via loadTopology().
// ==========================================

let topologyGraph = null;
let topologyData = null;
let topologySelectedNode = null;
let topologyFocusNodeId = null; // When set, show subgraph around this resource

// Mockup status classes: ok / warn / bad.
function topoStatusClass(status) {
    const s = String(status || '').toLowerCase();
    if (s === 'failed' || s === 'crashloopbackoff' || s === 'error') return 'bad';
    if (s === 'pending' || s === 'degraded' || s === 'unknown') return 'warn';
    return 'ok'; // running, succeeded, active, ...
}

function topoI18n(text) {
    return typeof window.k13dTranslateText === 'function' ? window.k13dTranslateText(text) : text;
}

function topoStatusText(node) {
    const s = String((node && node.status) || '').toLowerCase();
    if (s === 'running') return topoI18n('정상');
    if (s === 'pending') return 'Pending';
    if (s === 'failed') return node.kind === 'Pod' ? 'CrashLoopBackOff / Failed' : 'Failed';
    if (s === 'succeeded') return topoI18n('완료');
    if (s === 'active') return topoI18n('활성');
    return topoI18n(node.status || '알 수 없음');
}

// Mockup kind marks (TOPO nodes' mark) + kind-badge colors.
const topoKindMarks = {
    Ingress: 'ING', Service: 'SVC', Deployment: 'DEP', ReplicaSet: 'RS',
    StatefulSet: 'STS', DaemonSet: 'DS', Pod: 'POD', Job: 'JOB',
    CronJob: 'CJ', ConfigMap: 'CM', Secret: 'SEC', PVC: 'PVC',
    HPA: 'HPA', NetworkPolicy: 'NP', Namespace: 'NS', External: 'EXT',
};

function topoKindMark(kind) {
    return topoKindMarks[kind] || String(kind || '?').slice(0, 3).toUpperCase();
}

// Mockup edge categories: traffic / ref (Config·Secret·PVC) / sched.
function topoEdgeCategory(type) {
    if (type === 'mounts') return 'ref';
    if (type === 'scales' || type === 'netpol-select') return 'sched';
    if (type === 'netpol-ingress' || type === 'netpol-egress') return 'ref';
    return 'traffic'; // routes, selects, owns
}

function topoEdgeTypeLabel(type) {
    const labels = {
        routes: '라우팅', selects: '선택', owns: '소유', mounts: '참조',
        scales: '스케일', 'netpol-select': '정책 선택',
        'netpol-ingress': '인그레스 허용', 'netpol-egress': '이그레스 허용',
    };
    return topoI18n(labels[type] || type || '');
}

// Mockup node sub-line, derived from the API info map.
function topoNodeSub(node) {
    const info = node.info || {};
    switch (node.kind) {
        case 'Ingress': return info.hosts || 'Ingress';
        case 'Service': return [info.type, info.ports].filter(Boolean).join(' · ') || 'Service';
        case 'Deployment':
        case 'StatefulSet':
        case 'ReplicaSet': return info.replicas ? `Ready ${info.replicas}` : node.kind;
        case 'DaemonSet': return info.ready ? `Ready ${info.ready}` : node.kind;
        case 'Pod': {
            const restarts = parseInt(info.restarts || '0', 10);
            if (restarts > 0) return topoI18n(`재시작 ${restarts}회`);
            return info.node || info.status || 'Pod';
        }
        case 'Job': return info.completions ? topoI18n(`완료 ${info.completions}`) : 'Job';
        case 'CronJob': return info.schedule || 'CronJob';
        case 'ConfigMap': return info.keys != null ? topoI18n(`키 ${info.keys}개`) : 'ConfigMap';
        case 'Secret': return info.type || 'Secret';
        case 'PVC': return [info.phase, info.storage].filter(Boolean).join(' · ') || 'PVC';
        case 'HPA': return info.currentReplicas != null
            ? `replica ${info.currentReplicas} (${info.minReplicas}–${info.maxReplicas})` : 'HPA';
        case 'NetworkPolicy': return [info.ingress, info.egress].filter(Boolean).join(' · ') || 'NetworkPolicy';
        default: return node.namespace || node.kind || '';
    }
}

function topoTruncate(text, max) {
    const t = String(text || '');
    return t.length > max ? t.slice(0, max - 1) + '…' : t;
}

// Mockup tokens, read live so light/dark themes match the CSS.
function topoTokens() {
    const cs = getComputedStyle(document.documentElement);
    const get = (name, fallback) => cs.getPropertyValue(name).trim() || fallback;
    return {
        panel: get('--panel', '#121317'),
        panel2: get('--panel-2', '#16181d'),
        panel3: get('--panel-3', '#1b1e24'),
        border: get('--border', '#23262d'),
        borderStrong: get('--border-strong', '#31353f'),
        text: get('--text', '#e8e9ec'),
        text2: get('--text-2', '#a7adb8'),
        text3: get('--text-3', '#6f7684'),
        accent: get('--accent', '#6e7cf5'),
        green: get('--green', '#3ecf8e'),
        amber: get('--amber', '#e8a13a'),
        red: get('--red', '#f26d6d'),
        blue: get('--blue', '#5ea8f7'),
        bg2: get('--bg-2', '#0e0f12'),
        sans: get('--sans', '"Pretendard Variable", Pretendard, sans-serif'),
        mono: get('--mono', '"JetBrains Mono", ui-monospace, monospace'),
    };
}

function topoStatusColor(tokens, cls) {
    return cls === 'bad' ? tokens.red : cls === 'warn' ? tokens.amber : tokens.green;
}

function topoKindColor(tokens, kind) {
    if (kind === 'Pod') return tokens.green;
    if (kind === 'ConfigMap' || kind === 'Secret' || kind === 'PVC') return tokens.amber;
    if (kind === 'Namespace' || kind === 'External') return tokens.blue;
    return tokens.accent;
}

function hideTopologyView() {
    const topoContainer = document.getElementById('topology-container');
    const mainPanel = document.querySelector('.main-panel');
    if (topoContainer) topoContainer.style.display = 'none';
    if (mainPanel) mainPanel.style.display = '';
}

function showTopology() {
    currentResource = 'topology';
    document.querySelectorAll('.menu-item').forEach(i => i.classList.remove('active'));
    const topoNav = document.querySelector('.menu-item[data-resource="topology"]');
    if (topoNav) topoNav.classList.add('active');

    // Hide main panel, custom views and overview, show topology
    hideOverviewPanel();
    hideAllCustomViews();
    const mainPanel = document.querySelector('.main-panel');
    const topoContainer = document.getElementById('topology-container');
    const aiPanel = document.getElementById('ai-panel');
    const resizeHandle = document.getElementById('resize-handle');
    if (mainPanel) mainPanel.style.display = 'none';
    if (aiPanel) aiPanel.style.display = 'none';
    if (resizeHandle) resizeHandle.style.display = 'none';
    if (topoContainer) topoContainer.style.display = 'flex';

    // Sync namespace select
    syncTopologyNamespaces();

    loadTopology();
}

function syncTopologyNamespaces() {
    const srcSelect = document.getElementById('namespace-select');
    const topoSelect = document.getElementById('topology-ns-select');
    if (!srcSelect || !topoSelect) return;

    // Copy options from main namespace select
    topoSelect.innerHTML = '';
    for (const opt of srcSelect.options) {
        const newOpt = document.createElement('option');
        newOpt.value = opt.value;
        // Mockup label for the all-namespaces option.
        newOpt.textContent = opt.value === '' ? '모든 네임스페이스' : opt.textContent;
        topoSelect.appendChild(newOpt);
    }
    topoSelect.value = srcSelect.value;
}

function onTopologyNamespaceChange() {
    loadTopology();
}

async function loadTopology() {
    const namespace = document.getElementById('topology-ns-select')?.value || '';
    const kindFilter = document.getElementById('topology-kind-filter')?.value || '';
    const graphContainer = document.getElementById('topology-graph');
    if (!graphContainer) return;

    try {
        const showNetPol = document.getElementById('topology-show-netpol')?.checked;
        let apiUrl = `/api/topology/?namespace=${encodeURIComponent(namespace)}`;
        if (showNetPol) apiUrl += '&include_netpol=true';
        const resp = await fetchWithAuth(apiUrl);
        const data = await resp.json();
        topologyData = data;

        // Filter based on checkboxes
        const showCM = document.getElementById('topology-show-configmaps')?.checked;
        const showSec = document.getElementById('topology-show-secrets')?.checked;

        let filteredNodes = data.nodes || [];
        let filteredEdges = data.edges || [];

        if (!showCM) {
            const cmIds = new Set(filteredNodes.filter(n => n.kind === 'ConfigMap').map(n => n.id));
            filteredNodes = filteredNodes.filter(n => n.kind !== 'ConfigMap');
            filteredEdges = filteredEdges.filter(e => !cmIds.has(e.source) && !cmIds.has(e.target));
        }
        if (!showSec) {
            const secIds = new Set(filteredNodes.filter(n => n.kind === 'Secret').map(n => n.id));
            filteredNodes = filteredNodes.filter(n => n.kind !== 'Secret');
            filteredEdges = filteredEdges.filter(e => !secIds.has(e.source) && !secIds.has(e.target));
        }

        // Kind filter: show selected kind + all connected resources
        if (kindFilter) {
            const kindNodeIds = new Set(filteredNodes.filter(n => n.kind === kindFilter).map(n => n.id));
            const connectedIds = new Set(kindNodeIds);
            filteredEdges.forEach(e => {
                if (kindNodeIds.has(e.source)) connectedIds.add(e.target);
                if (kindNodeIds.has(e.target)) connectedIds.add(e.source);
            });
            filteredNodes = filteredNodes.filter(n => connectedIds.has(n.id));
            filteredEdges = filteredEdges.filter(e => connectedIds.has(e.source) && connectedIds.has(e.target));
        }

        // Resource focus: show subgraph reachable from the focused resource
        if (topologyFocusNodeId) {
            const focusResult = extractSubgraph(filteredNodes, filteredEdges, topologyFocusNodeId);
            filteredNodes = focusResult.nodes;
            filteredEdges = focusResult.edges;
        }

        renderTopologyGraph(filteredNodes, filteredEdges);

        // After rendering, highlight the focused node
        if (topologyFocusNodeId && topologyGraph) {
            const targetGraph = topologyGraph;
            const focusId = topologyFocusNodeId;
            Promise.resolve(targetGraph.__renderPromise).then(() => {
                if (topologyGraph !== targetGraph) return;
                try { targetGraph.setElementState(focusId, ['selected']); } catch (e) { /* node may not exist */ }
            });
        }
    } catch (err) {
        graphContainer.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--red);">토폴로지를 불러오지 못했습니다: ${escapeHtml(err.message)}</div>`;
    }
}

// Extract the connected subgraph reachable from a root node (BFS in both directions)
function extractSubgraph(nodes, edges, rootId) {
    const visited = new Set([rootId]);
    const queue = [rootId];
    while (queue.length > 0) {
        const current = queue.shift();
        edges.forEach(e => {
            if (e.source === current && !visited.has(e.target)) {
                visited.add(e.target);
                queue.push(e.target);
            }
            if (e.target === current && !visited.has(e.source)) {
                visited.add(e.source);
                queue.push(e.source);
            }
        });
    }
    return {
        nodes: nodes.filter(n => visited.has(n.id)),
        edges: edges.filter(e => visited.has(e.source) && visited.has(e.target)),
    };
}

// Mockup layout: one column per namespace group, ranks top-down
// (Ingress → Service → workload → ReplicaSet/Job → Pods → refs).
// Narrow screens (<760px, mockup "stacked") stack the groups
// vertically at readable size instead of shrinking the diagram.
const TOPO_RANKS = {
    Namespace: 0, External: 0, Ingress: 0, Service: 1,
    Deployment: 2, StatefulSet: 2, DaemonSet: 2, CronJob: 2,
    ReplicaSet: 3, Job: 3, Pod: 4,
    ConfigMap: 5, Secret: 5, PVC: 5, HPA: 5, NetworkPolicy: 5,
};
const TOPO_REF_KINDS = { ConfigMap: 1, Secret: 1, PVC: 1, HPA: 1, NetworkPolicy: 1 };

function topoNodeSize(kind) {
    if (kind === 'Pod') return [166, 54];
    if (TOPO_REF_KINDS[kind]) return [109, 54];
    return [210, 54];
}

function topoLayoutPositions(nodes, stacked) {
    const INNER_W = 356;      // group content width (mockup group 324 + slack)
    const COL_PITCH = 392;    // INNER_W + combo padding + group gap
    const ROW_GAP = 36;
    const byNs = new Map();
    nodes.forEach(n => {
        const ns = n.namespace || '';
        if (!byNs.has(ns)) byNs.set(ns, []);
        byNs.get(ns).push(n);
    });
    // Namespaces alphabetical, cluster-scope group last (mockup order).
    const namespaces = [...byNs.keys()].sort((a, b) =>
        (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || a.localeCompare(b));
    const positions = new Map();
    let stackY = 0;
    namespaces.forEach((ns, colIdx) => {
        const groupNodes = byNs.get(ns).slice().sort((a, b) => {
            const rankDiff = (TOPO_RANKS[a.kind] ?? 2) - (TOPO_RANKS[b.kind] ?? 2);
            if (rankDiff) return rankDiff;
            const sev = { bad: 0, warn: 1, ok: 2 };
            const sevDiff = sev[topoStatusClass(a.status)] - sev[topoStatusClass(b.status)];
            return sevDiff || String(a.name).localeCompare(String(b.name));
        });
        const colX = stacked ? 0 : colIdx * COL_PITCH;
        let y = stacked ? stackY : 0;
        let currentRank = null;
        let rowX = 0;
        let rowY = y;
        groupNodes.forEach(n => {
            const rank = TOPO_RANKS[n.kind] ?? 2;
            const [w] = topoNodeSize(n.kind);
            if (rank !== currentRank) {
                if (currentRank !== null) y = rowY + 54 + ROW_GAP;
                currentRank = rank;
                rowY = y;
                rowX = 0;
            }
            if (rowX > 0 && rowX + w > INNER_W) {
                rowY += 54 + 14;
                rowX = 0;
            }
            // A lone wide card is centered in the column (mockup chain).
            const aloneInRank = groupNodes.filter(m => (TOPO_RANKS[m.kind] ?? 2) === rank).length === 1;
            const x = aloneInRank ? colX + INNER_W / 2 : colX + rowX + w / 2;
            positions.set(n.id, { x, y: rowY + 27 });
            rowX += w + 12;
        });
        const groupBottom = rowY + 54;
        if (stacked) stackY = groupBottom + 64;
    });
    return { positions, namespaces, counts: byNs };
}

function renderTopologyGraph(nodes, edges) {
    const container = document.getElementById('topology-graph');
    if (!container) return;

    if (topologyGraph) {
        topologyGraph.destroy();
        topologyGraph = null;
    }

    if (!nodes || nodes.length === 0) {
        container.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-3);font-size:13.5px;">이 네임스페이스에 리소스가 없습니다</div>';
        return;
    }
    container.innerHTML = '';

    const tokens = topoTokens();
    const stacked = window.innerWidth < 760;
    const { positions, namespaces, counts } = topoLayoutPositions(nodes, stacked);
    const nodeById = new Map(nodes.map(n => [n.id, n]));

    const combos = namespaces.map(ns => ({
        id: 'topo-ns:' + (ns || '__cluster__'),
        data: {
            label: topoI18n(topoTruncate(ns || '클러스터 범위', 24) + ' · 리소스 ' + counts.get(ns).length + '개'),
        },
    }));

    const g6Nodes = nodes.map(n => {
        const pos = positions.get(n.id);
        return {
            id: n.id,
            combo: 'topo-ns:' + (n.namespace || '__cluster__'),
            style: { x: pos.x, y: pos.y },
            data: {
                kind: n.kind, name: n.name, namespace: n.namespace,
                status: n.status, info: n.info || {},
                mark: topoKindMark(n.kind), sub: topoNodeSub(n),
                statusClass: topoStatusClass(n.status),
            },
        };
    });

    const g6Edges = edges
        .filter(e => nodeById.has(e.source) && nodeById.has(e.target))
        .map((e, i) => {
            const srcCls = topoStatusClass(nodeById.get(e.source).status);
            const dstCls = topoStatusClass(nodeById.get(e.target).status);
            const cls = srcCls === 'bad' || dstCls === 'bad' ? 'bad'
                : srcCls === 'warn' || dstCls === 'warn' ? 'warn' : 'ok';
            return {
                id: `edge-${i}`, source: e.source, target: e.target,
                data: { type: e.type, category: topoEdgeCategory(e.type), statusClass: cls },
            };
        });

    const edgeStroke = (d) => {
        if (d.data.statusClass === 'bad') return tokens.red;
        if (d.data.category === 'traffic') {
            return d.data.statusClass === 'warn' ? tokens.amber : tokens.accent;
        }
        return d.data.statusClass === 'warn' ? tokens.amber : tokens.text3;
    };

    topologyGraph = new G6.Graph({
        container,
        autoResize: true,
        autoFit: 'view',
        padding: [24, 24, 24, 24],
        data: { nodes: g6Nodes, edges: g6Edges, combos },
        combo: {
            type: 'rect',
            style: {
                fill: tokens.panel,
                stroke: tokens.border,
                lineWidth: 1,
                radius: 10,
                padding: [38, 14, 14, 14],
                labelText: (d) => d.data.label,
                labelPlacement: 'top',
                labelOffsetY: 20,
                labelFill: tokens.text2,
                labelFontSize: 12.5,
                labelFontWeight: 700,
                labelFontFamily: tokens.sans,
            },
            state: { dim: { opacity: 0.35 } },
        },
        node: {
            type: 'rect',
            style: {
                size: (d) => topoNodeSize(d.data.kind),
                radius: 9,
                fill: tokens.panel2,
                stroke: (d) => d.data.statusClass === 'bad' ? tokens.red : tokens.borderStrong,
                lineWidth: (d) => d.data.statusClass === 'bad' ? 1.5 : 1,
                labelText: (d) => topoTruncate(d.data.name, TOPO_REF_KINDS[d.data.kind] ? 11 : d.data.kind === 'Pod' ? 16 : 19),
                labelPlacement: 'center',
                labelOffsetX: (d) => TOPO_REF_KINDS[d.data.kind] ? 8 : 22,
                labelOffsetY: -9,
                labelFill: tokens.text,
                labelFontSize: (d) => d.data.kind === 'Pod' || TOPO_REF_KINDS[d.data.kind] ? 11.5 : 13,
                labelFontWeight: 650,
                labelFontFamily: tokens.sans,
                badges: (d) => {
                    const ref = !!TOPO_REF_KINDS[d.data.kind];
                    return [
                        { // kind badge (mockup .kind-badge, left inside the card)
                            text: d.data.mark,
                            placement: 'left',
                            offsetX: ref ? 34 : 46,
                            offsetY: 0,
                            fill: topoKindColor(tokens, d.data.kind),
                            fontSize: 9.5,
                            fontWeight: 700,
                            fontFamily: tokens.mono,
                            backgroundFill: tokens.panel3,
                            backgroundStroke: tokens.borderStrong,
                            backgroundLineWidth: 1,
                            backgroundRadius: 7,
                            padding: [9, 5],
                        },
                        { // status dot (mockup .status-dot, top-right)
                            text: '●',
                            placement: 'right-top',
                            offsetX: -17,
                            offsetY: 7,
                            fill: topoStatusColor(tokens, d.data.statusClass),
                            fontSize: 9,
                            backgroundFill: 'transparent',
                            padding: [0, 0],
                        },
                        { // sub line (mockup .node-sub)
                            text: topoTruncate(d.data.sub, ref ? 15 : 26),
                            placement: 'bottom',
                            offsetX: ref ? 8 : 22,
                            offsetY: -14,
                            fill: tokens.text3,
                            fontSize: ref ? 10 : 11,
                            fontFamily: tokens.sans,
                            backgroundFill: 'transparent',
                            padding: [0, 0],
                        },
                    ];
                },
            },
            state: {
                selected: { stroke: tokens.accent, lineWidth: 2 },
                highlight: { stroke: tokens.accent, lineWidth: 2 },
                dim: { opacity: 0.3 },
            },
        },
        edge: {
            type: 'cubic-vertical',
            style: {
                stroke: edgeStroke,
                lineWidth: (d) => d.data.category === 'traffic' ? 2.2 : 1.4,
                lineDash: (d) => {
                    if (d.data.statusClass === 'bad') return [5, 6];
                    if (d.data.category === 'traffic') return [8, 6];
                    if (d.data.category === 'ref') return [4, 4];
                    return [1.5, 5]; // sched dotted
                },
                opacity: (d) => d.data.category === 'traffic' ? 0.9
                    : d.data.category === 'ref' ? 0.65 : 0.55,
                endArrow: true,
                endArrowSize: 7,
                endArrowFill: edgeStroke,
                labelText: (d) => d.data.category === 'traffic' && d.data.statusClass === 'bad' ? topoI18n('끊김') : '',
                labelFill: tokens.red,
                labelFontSize: 11.5,
                labelFontWeight: 600,
                labelFontFamily: tokens.mono,
            },
            state: {
                dim: { opacity: 0.07 },
                highlight: { opacity: 1 },
            },
        },
        layout: { type: 'preset' },
        behaviors: ['drag-canvas', 'zoom-canvas', 'click-select'],
    });

    topologyGraph.on('node:click', (evt) => {
        const nodeData = nodeById.get(evt.target.id);
        if (nodeData) showTopologyDetail(nodeData);
    });
    topologyGraph.on('node:dblclick', (evt) => {
        const nodeData = nodeById.get(evt.target.id);
        if (nodeData) topologyNavigateToDashboardForNode(nodeData);
    });
    // Mockup hover: highlight the node + its connections, dim the rest.
    topologyGraph.on('node:pointerenter', (evt) => {
        const id = evt.target.id;
        const connected = new Set([id]);
        g6Edges.forEach(e => {
            if (e.source === id || e.target === id) {
                connected.add(e.source);
                connected.add(e.target);
            }
        });
        try {
            g6Nodes.forEach(n => {
                if (n.id === (topologySelectedNode && topologySelectedNode.id)) return;
                topologyGraph.setElementState(n.id, connected.has(n.id) ? ['highlight'] : ['dim']);
            });
            g6Edges.forEach(e => {
                topologyGraph.setElementState(e.id,
                    e.source === id || e.target === id ? ['highlight'] : ['dim']);
            });
            topologyGraph.draw();
        } catch (e) { /* mid-render */ }
    });
    topologyGraph.on('node:pointerleave', () => {
        try {
            g6Nodes.forEach(n => {
                topologyGraph.setElementState(n.id,
                    topologySelectedNode && n.id === topologySelectedNode.id ? ['selected'] : []);
            });
            g6Edges.forEach(e => topologyGraph.setElementState(e.id, []));
            topologyGraph.draw();
        } catch (e) { /* mid-render */ }
    });

    const currentGraph = topologyGraph;
    const renderPromise = currentGraph.render();
    currentGraph.__renderPromise = Promise.resolve(renderPromise).then(() => {
        if (topologyGraph !== currentGraph) return;
        if (topologySelectedNode && nodeById.has(topologySelectedNode.id)) {
            try { currentGraph.setElementState(topologySelectedNode.id, ['selected']); } catch (e) { /* ignore */ }
        }
        requestAnimationFrame(() => {
            if (topologyGraph !== currentGraph) return;
            try { currentGraph.fitView(); } catch (e) { /* ignore */ }
            document.dispatchEvent(new CustomEvent('topology-zoom-change', { detail: { fit: true } }));
        });
    }).catch(() => { /* graph destroyed mid-render */ });
}

// Mockup context panel: 컨텍스트 head + ctx-card (mark chip, status
// pill, title, 상태 / AI 분석 / 상세 정보 / 연결 관계).
function showTopologyDetail(nodeData) {
    topologySelectedNode = nodeData;
    const detail = document.getElementById('topology-detail');
    const body = document.getElementById('topology-detail-body');
    if (!detail || !body) return;

    const title = document.getElementById('topology-detail-title');
    if (title) title.textContent = '컨텍스트';
    const kindEl = document.getElementById('topology-detail-kind');
    if (kindEl) kindEl.textContent = nodeData.kind;

    const cls = topoStatusClass(nodeData.status);
    const pillCls = cls === 'bad' ? 'deny' : cls === 'warn' ? 'ask' : 'allow';
    const statusInfo = cls === 'bad'
        ? '비정상 상태입니다. 이 리소스로 이어지는 흐름이 끊겼을 수 있어요. 연결 관계를 확인해 영향 범위를 파악하세요.'
        : cls === 'warn'
            ? '주의가 필요한 상태입니다. 최근 변경과 상관관계가 있는지 확인 중이에요.'
            : '정상 범위입니다. 연결된 흐름도 안정적이에요.';

    const allNodes = new Map(((topologyData && topologyData.nodes) || []).map(n => [n.id, n]));
    const conns = [];
    ((topologyData && topologyData.edges) || []).forEach(e => {
        if (e.source === nodeData.id && allNodes.has(e.target)) {
            conns.push({ dir: '→', other: allNodes.get(e.target), type: e.type });
        } else if (e.target === nodeData.id && allNodes.has(e.source)) {
            conns.push({ dir: '←', other: allNodes.get(e.source), type: e.type });
        }
    });

    const infoEntries = Object.entries(nodeData.info || {}).filter(([, v]) => v !== '' && v != null);
    const infoHtml = infoEntries.length
        ? '<div class="topo-ctx-block"><div class="topo-ctx-label">상세 정보</div>' +
          infoEntries.map(([k, v]) =>
              `<div class="topo-kv"><span class="topo-kv-key">${escapeHtml(k)}</span>` +
              `<span class="topo-kv-value">${escapeHtml(v)}</span></div>`).join('') + '</div>'
        : '';

    const connsHtml = conns.length
        ? conns.map(c => {
            const cCls = topoStatusClass(c.other.status);
            const dot = cCls === 'bad' ? 'red' : cCls === 'warn' ? 'amber' : 'green';
            const broken = cls === 'bad' || cCls === 'bad';
            return `<button type="button" class="topo-conn" data-topo-jump="${escapeHtml(c.other.id)}">` +
                `<span class="topo-conn-dir">${c.dir}</span>` +
                `<span class="topo-dot ${dot}"></span>` +
                `<span class="topo-conn-name">${escapeHtml(c.other.kind)} · ${escapeHtml(c.other.name)}</span>` +
                `<span class="topo-conn-rate">${broken ? '끊김' : escapeHtml(topoEdgeTypeLabel(c.type))}</span></button>`;
        }).join('')
        : '<div class="topo-ctx-text">연결된 리소스가 없습니다.</div>';

    body.innerHTML =
        '<div class="topo-ctx-card">' +
        '<div class="topo-ctx-top">' +
        `<span class="topo-mark-chip">${escapeHtml(topoKindMark(nodeData.kind))}</span>` +
        `<span class="topo-pill ${pillCls}">${escapeHtml(topoStatusText(nodeData))}</span></div>` +
        `<div class="topo-ctx-title">${escapeHtml(nodeData.name)}</div>` +
        `<div class="topo-ctx-sub">${nodeData.namespace ? escapeHtml(nodeData.namespace) + ' 네임스페이스' : '클러스터 범위'} · ${escapeHtml(topoNodeSub(nodeData))}</div>` +
        `<div class="topo-ctx-block"><div class="topo-ctx-label">상태</div>` +
        `<div class="topo-ctx-text">${escapeHtml(statusInfo)}</div></div>` +
        '<div class="topo-ctx-block"><div class="topo-ctx-label">AI 분석</div>' +
        '<div class="topo-ctx-text">아래 버튼으로 연결된 흐름까지 포함해 원인과 대응 순서를 물어볼 수 있습니다.</div></div>' +
        '<div class="topo-ctx-block"><div class="topo-ctx-label">최근 이벤트</div>' +
        '<div class="topo-ctx-text" id="topo-ctx-events">이벤트를 불러오는 중…</div></div>' +
        infoHtml +
        `<div class="topo-ctx-block"><div class="topo-ctx-label">연결 관계 (${conns.length})</div>${connsHtml}</div>` +
        '</div>';

    // Load live K8s events for the selected topology node
    if (typeof fetchWithAuth === 'function') {
        const targetNodeId = nodeData.id;
        const nsQuery = encodeURIComponent(nodeData.namespace || '');
        fetchWithAuth(`/api/k8s/events?namespace=${nsQuery}`, { silentErrors: true })
            .then(r => (r.ok ? r.json() : null))
            .then(data => {
                if (!topologySelectedNode || topologySelectedNode.id !== targetNodeId) return;
                const evHost = document.getElementById('topo-ctx-events');
                if (!evHost) return;
                const items = (data && data.items) || [];
                const matched = items.filter(e => {
                    const obj = String(e.objectName || e.involvedObject?.name || e.object || '');
                    return obj === nodeData.name || obj.indexOf(nodeData.name) !== -1;
                }).slice(0, 4);
                if (!matched.length) {
                    evHost.textContent = '최근 이벤트가 없습니다.';
                    return;
                }
                evHost.innerHTML = matched.map(e => {
                    const isWarn = String(e.type || '').toLowerCase() === 'warning';
                    return `<div class="topo-ev-row ${isWarn ? 'warn' : 'ok'}">` +
                        `<strong>${escapeHtml(e.reason || e.type || 'Event')}</strong>` +
                        `<span>${escapeHtml(e.lastSeen || e.age || '')}</span>` +
                        `<p>${escapeHtml(e.message || '')}</p></div>`;
                }).join('');
            })
            .catch(() => {
                const evHost = document.getElementById('topo-ctx-events');
                if (evHost && topologySelectedNode && topologySelectedNode.id === targetNodeId) {
                    evHost.textContent = '이벤트를 불러오지 못했습니다.';
                }
            });
    }

    body.querySelectorAll('[data-topo-jump]').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = allNodes.get(btn.getAttribute('data-topo-jump'));
            if (!target) return;
            showTopologyDetail(target);
            if (topologyGraph) {
                try {
                    topologyGraph.setElementState(target.id, ['selected']);
                    if (topologyGraph.focusElement) topologyGraph.focusElement(target.id);
                } catch (e) { /* node filtered out of current graph */ }
            }
            if (window.innerWidth < 760) {
                detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });
    });
    detail.classList.add('active', 'has-selection');
}

// No selection: summary context (mockup context is always visible).
function closeTopologyDetail() {
    topologySelectedNode = null;
    const detail = document.getElementById('topology-detail');
    const body = document.getElementById('topology-detail-body');
    if (!detail || !body) return;
    const kindEl = document.getElementById('topology-detail-kind');
    if (kindEl) kindEl.textContent = '';
    const nodes = (topologyData && topologyData.nodes) || [];
    const abnormal = nodes.filter(n => topoStatusClass(n.status) !== 'ok');
    body.innerHTML =
        '<div class="topo-ctx-card">' +
        '<div class="topo-ctx-title">전체 현황</div>' +
        `<div class="topo-ctx-sub">리소스 ${nodes.length}개 · 비정상 ${abnormal.length}개</div>` +
        '<div class="topo-ctx-block"><div class="topo-ctx-label">비정상 리소스</div>' +
        (abnormal.length
            ? abnormal.slice(0, 12).map(n => {
                const cCls = topoStatusClass(n.status);
                return `<button type="button" class="topo-conn" data-topo-jump="${escapeHtml(n.id)}">` +
                    `<span class="topo-dot ${cCls === 'bad' ? 'red' : 'amber'}"></span>` +
                    `<span class="topo-conn-name">${escapeHtml(n.kind)} · ${escapeHtml(n.name)}</span>` +
                    `<span class="topo-conn-rate">${escapeHtml(topoStatusText(n))}</span></button>`;
            }).join('')
            : '<div class="topo-ctx-text">비정상 리소스가 없습니다. 노드를 클릭하면 상세 정보가 표시됩니다.</div>') +
        '</div></div>';
    const allNodes = new Map(nodes.map(n => [n.id, n]));
    body.querySelectorAll('[data-topo-jump]').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = allNodes.get(btn.getAttribute('data-topo-jump'));
            if (target) showTopologyDetail(target);
        });
    });
    detail.classList.add('active');
    detail.classList.remove('has-selection');
}

function topologyNavigateToDashboard() {
    if (!topologySelectedNode) return;
    topologyNavigateToDashboardForNode(topologySelectedNode);
}

function topologyNavigateToDashboardForNode(nodeData) {
    const kindToResource = {
        Pod: 'pods',
        Deployment: 'deployments',
        ReplicaSet: 'replicasets',
        StatefulSet: 'statefulsets',
        DaemonSet: 'daemonsets',
        Service: 'services',
        Ingress: 'ingresses',
        Job: 'jobs',
        CronJob: 'cronjobs',
        ConfigMap: 'configmaps',
        Secret: 'secrets',
        PVC: 'persistentvolumeclaims',
        HPA: 'hpas',
    };
    const resource = kindToResource[nodeData.kind];
    if (resource) {
        if (nodeData.namespace) {
            const nsSelect = document.getElementById('namespace-select');
            if (nsSelect) nsSelect.value = nodeData.namespace;
            currentNamespace = nodeData.namespace;
        }
        switchResource(resource);
    }
}

function topologyFitView() {
    if (topologyGraph) {
        topologyGraph.fitView();
        document.dispatchEvent(new CustomEvent('topology-zoom-change', { detail: { fit: true } }));
    }
}

// Show topology focused on a specific resource (called from dashboard Topo button)
function showTopologyForResource(kind, name, namespace) {
    topologyFocusNodeId = `${kind}/${namespace}/${name}`;
    const nsSelect = document.getElementById('topology-ns-select');
    if (nsSelect) nsSelect.value = namespace || '';
    const kindFilter = document.getElementById('topology-kind-filter');
    if (kindFilter) kindFilter.value = '';
    showTopology();
}

// Clear the focused resource and show the full topology
function clearTopologyFocus() {
    topologyFocusNodeId = null;
    const kindFilter = document.getElementById('topology-kind-filter');
    if (kindFilter) kindFilter.value = '';
    loadTopology();
}

function filterTopologyGraph(query) {
    if (!topologyGraph || !topologyData) return;
    const q = query.toLowerCase().trim();
    try {
        if (!q) {
            topologyGraph.getNodeData().forEach(n => topologyGraph.setElementState(n.id, []));
            topologyGraph.getEdgeData().forEach(e => topologyGraph.setElementState(e.id, []));
            topologyGraph.draw();
            return;
        }
        const matchedIds = new Set();
        (topologyData.nodes || []).forEach(n => {
            if (n.name.toLowerCase().includes(q) || n.kind.toLowerCase().includes(q) ||
                (n.namespace || '').toLowerCase().includes(q)) {
                matchedIds.add(n.id);
            }
        });
        topologyGraph.getNodeData().forEach(n => {
            topologyGraph.setElementState(n.id, matchedIds.has(n.id) ? ['highlight'] : ['dim']);
        });
        topologyGraph.getEdgeData().forEach(e => {
            const connected = matchedIds.has(e.source) || matchedIds.has(e.target);
            topologyGraph.setElementState(e.id, connected ? [] : ['dim']);
        });
        topologyGraph.draw();
    } catch (e) { /* graph mid-render */ }
}

async function showReports() {
    document.getElementById('reports-modal').classList.add('active');
    // Reset status/preview on open
    document.getElementById('report-status').innerHTML = '';
    document.getElementById('report-preview').innerHTML = '';
}

function closeReportsModal() {
    document.getElementById('reports-modal').classList.remove('active');
}

// Build sections query string from report checkboxes
function getReportSections() {
    const mapping = {
        'report-sec-workloads': 'workloads',
        'report-sec-nodes': 'nodes,namespaces',
        'report-sec-security': 'security',
        'report-sec-trivy': 'security_full',
        'report-sec-finops': 'finops',
        'report-sec-events': 'events',
        'report-sec-metrics': 'metrics',
    };
    const parts = [];
    for (const [id, value] of Object.entries(mapping)) {
        if (document.getElementById(id)?.checked) parts.push(value);
    }
    return parts.join(',');
}

function getReportIncludeAI() {
    return document.getElementById('report-sec-ai')?.checked ?? false;
}

function reportSelectAll() {
    document.querySelectorAll('[id^="report-sec-"]').forEach(cb => cb.checked = true);
}

function reportSelectNone() {
    document.querySelectorAll('[id^="report-sec-"]').forEach(cb => cb.checked = false);
}

// Preview report in new window
async function previewReport() {
    const includeAI = getReportIncludeAI();
    const sections = getReportSections();
    const statusEl = document.getElementById('report-status');

    if (!sections && !includeAI) {
        statusEl.innerHTML = `<div style="color: var(--accent-yellow);">Please select at least one section.</div>`;
        return;
    }

    if (includeAI && !llmConnected) {
        statusEl.innerHTML = `<div style="color: var(--accent-red);">
                    AI is not connected. Please configure LLM settings first, or uncheck "AI Analysis".
                </div>`;
        return;
    }

    statusEl.innerHTML = `<div style="color: var(--accent-blue);">
                <span class="loading-dots"><span></span><span></span><span></span></span>
                Generating report preview... This may take a moment.
            </div>`;

    try {
        const url = `/api/reports/preview?ai=${includeAI}&sections=${encodeURIComponent(sections)}`;
        const resp = await fetchWithAuth(url);

        if (!resp.ok) throw new Error('Failed to generate report');

        const html = await resp.text();

        // Show preview inline using an iframe (avoids popup blocker issues)
        const previewEl = document.getElementById('report-preview');
        const iframe = document.createElement('iframe');
        iframe.style.cssText = 'width:100%;height:600px;border:1px solid var(--border-color);border-radius:8px;background:#fff;';
        iframe.sandbox = 'allow-same-origin';
        previewEl.innerHTML = '';
        previewEl.appendChild(iframe);
        iframe.contentDocument.open();
        iframe.contentDocument.write(html);
        iframe.contentDocument.close();

        statusEl.innerHTML = `<div style="color: var(--accent-green);">
                    Report preview generated below
                </div>`;
    } catch (e) {
        statusEl.innerHTML = `<div style="color: var(--accent-red);">
                    Failed to generate preview: ${e.message}
                </div>`;
    }
}

// Download report
async function downloadReport(format) {
    const includeAI = getReportIncludeAI();
    const sections = getReportSections();
    const statusEl = document.getElementById('report-status');

    if (!sections && !includeAI) {
        statusEl.innerHTML = `<div style="color: var(--accent-yellow);">Please select at least one section.</div>`;
        return;
    }

    if (includeAI && !llmConnected) {
        statusEl.innerHTML = `<div style="color: var(--accent-red);">
                    AI is not connected. Please configure LLM settings first, or uncheck "AI Analysis".
                </div>`;
        return;
    }

    statusEl.innerHTML = `<div style="color: var(--accent-blue);">
                <span class="loading-dots"><span></span><span></span><span></span></span>
                Generating ${format.toUpperCase()} report...
            </div>`;

    try {
        const url = `/api/reports?format=${format}&ai=${includeAI}&download=true&sections=${encodeURIComponent(sections)}`;
        const resp = await fetchWithAuth(url);

        if (!resp.ok) throw new Error('Failed to generate report');

        const blob = await resp.blob();
        const filename = resp.headers.get('Content-Disposition')?.match(/filename=(.+)/)?.[1]
            || `k13d-report-${new Date().toISOString().slice(0, 10)}.${format}`;

        // Trigger download
        const downloadUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(downloadUrl);

        statusEl.innerHTML = `<div style="color: var(--accent-green);">
                    ✓ Report downloaded: ${filename}
                </div>`;

        if (format === 'html') {
            document.getElementById('report-preview').innerHTML = `
                        <p style="color: var(--text-secondary); margin-top: 10px;">
                            💡 <strong>Tip:</strong> Open the HTML file in your browser and use Print → Save as PDF to create a PDF version.
                        </p>
                    `;
        }
    } catch (e) {
        statusEl.innerHTML = `<div style="color: var(--accent-red);">
                    ✕ Failed to download report: ${e.message}
                </div>`;
    }
}

async function generateReport(format) {
    const includeAI = getReportIncludeAI();
    const sections = getReportSections();
    const statusEl = document.getElementById('report-status');
    const previewEl = document.getElementById('report-preview');

    if (!sections && !includeAI) {
        statusEl.innerHTML = `<div style="color: var(--accent-yellow);">Please select at least one section.</div>`;
        return;
    }

    if (includeAI && !llmConnected) {
        statusEl.innerHTML = `<div style="color: var(--accent-red);">
                    AI is not connected. Please configure LLM settings first, or uncheck "AI Analysis".
                </div>`;
        return;
    }

    statusEl.innerHTML = `<div style="color: var(--accent-blue);">
                <span class="loading-dots"><span></span><span></span><span></span></span>
                Generating report... This may take a moment.
            </div>`;
    previewEl.innerHTML = '';

    try {
        const url = `/api/reports?format=${format}&ai=${includeAI}&sections=${encodeURIComponent(sections)}`;

        if (format === 'json') {
            // View JSON in preview
            const resp = await fetchWithAuth(url);
            const report = await resp.json();

            statusEl.innerHTML = `<div style="color: var(--accent-green);">
                        ✓ Report generated successfully at ${formatDateTime(report.generated_at)}
                    </div>`;

            // Calculate total potential savings
            const totalSavings = (report.finops_analysis?.cost_optimizations || [])
                .reduce((sum, opt) => sum + (opt.estimated_saving || 0), 0);

            // Show summary with FinOps
            previewEl.innerHTML = `
                        <div style="background: var(--bg-tertiary); padding: 20px; border-radius: 8px; margin-top: 20px;">
                            <h3 style="margin-bottom: 15px;">📈 Report Summary</h3>
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px;">
                                <div style="background: var(--bg-secondary); padding: 15px; border-radius: 6px; text-align: center;">
                                    <div style="font-size: 22px; font-weight: bold; color: var(--accent-blue);">${report.node_summary?.total || 0}</div>
                                    <div style="font-size: 11px; color: var(--text-secondary);">Nodes (${report.node_summary?.ready || 0} Ready)</div>
                                </div>
                                <div style="background: var(--bg-secondary); padding: 15px; border-radius: 6px; text-align: center;">
                                    <div style="font-size: 22px; font-weight: bold; color: var(--accent-green);">${report.workloads?.total_pods || 0}</div>
                                    <div style="font-size: 11px; color: var(--text-secondary);">Pods (${report.workloads?.running_pods || 0} Running)</div>
                                </div>
                                <div style="background: var(--bg-secondary); padding: 15px; border-radius: 6px; text-align: center;">
                                    <div style="font-size: 22px; font-weight: bold; color: var(--accent-purple);">${report.workloads?.total_deployments || 0}</div>
                                    <div style="font-size: 11px; color: var(--text-secondary);">Deployments</div>
                                </div>
                                <div style="background: var(--bg-secondary); padding: 15px; border-radius: 6px; text-align: center;">
                                    <div style="font-size: 22px; font-weight: bold; color: ${report.health_score >= 90 ? 'var(--accent-green)' : report.health_score >= 70 ? 'var(--accent-yellow)' : 'var(--accent-red)'};">${Math.round(report.health_score || 0)}%</div>
                                    <div style="font-size: 11px; color: var(--text-secondary);">Health Score</div>
                                </div>
                            </div>

                            ${report.included_sections?.finops ? `
                            <!-- FinOps Section -->
                            <div style="margin-top: 25px; background: linear-gradient(135deg, #1a472a 0%, #2d5a3d 100%); padding: 20px; border-radius: 8px; border: 1px solid #4caf50;">
                                <h3 style="margin-bottom: 15px; color: #9ece6a;">💰 FinOps Cost Analysis</h3>
                                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 15px;">
                                    <div style="background: rgba(0,0,0,0.3); padding: 15px; border-radius: 6px; text-align: center;">
                                        <div style="font-size: 24px; font-weight: bold; color: #9ece6a;">$${(report.finops_analysis?.total_estimated_monthly_cost || 0).toFixed(2)}</div>
                                        <div style="font-size: 11px; color: var(--text-secondary);">Est. Monthly Cost</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.3); padding: 15px; border-radius: 6px; text-align: center;">
                                        <div style="font-size: 24px; font-weight: bold; color: #7dcfff;">${(report.finops_analysis?.resource_efficiency?.cpu_requests_vs_capacity || 0).toFixed(1)}%</div>
                                        <div style="font-size: 11px; color: var(--text-secondary);">CPU Utilization</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.3); padding: 15px; border-radius: 6px; text-align: center;">
                                        <div style="font-size: 24px; font-weight: bold; color: #bb9af7;">${(report.finops_analysis?.resource_efficiency?.memory_requests_vs_capacity || 0).toFixed(1)}%</div>
                                        <div style="font-size: 11px; color: var(--text-secondary);">Memory Utilization</div>
                                    </div>
                                    <div style="background: rgba(0,0,0,0.3); padding: 15px; border-radius: 6px; text-align: center;">
                                        <div style="font-size: 24px; font-weight: bold; color: #f7768e;">$${totalSavings.toFixed(2)}</div>
                                        <div style="font-size: 11px; color: var(--text-secondary);">Potential Savings/mo</div>
                                    </div>
                                </div>

                                ${(report.finops_analysis?.cost_optimizations || []).length > 0 ? `
                                    <h4 style="margin: 15px 0 10px 0; color: #e0af68;">⚡ Cost Optimization Recommendations</h4>
                                    <div style="max-height: 200px; overflow-y: auto;">
                                        ${(report.finops_analysis?.cost_optimizations || []).slice(0, 5).map(opt => `
                                            <div style="background: rgba(0,0,0,0.2); padding: 10px; border-radius: 4px; margin-bottom: 8px; border-left: 3px solid ${opt.priority === 'high' ? '#f7768e' : opt.priority === 'medium' ? '#e0af68' : '#9ece6a'};">
                                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                                    <span style="font-weight: bold; color: ${opt.priority === 'high' ? '#f7768e' : opt.priority === 'medium' ? '#e0af68' : '#9ece6a'};">[${opt.priority.toUpperCase()}] ${escapeHtml(opt.category)}</span>
                                                    <span style="color: #9ece6a; font-weight: bold;">Save $${(opt.estimated_saving || 0).toFixed(2)}/mo</span>
                                                </div>
                                                <div style="font-size: 12px; margin-top: 5px; color: var(--text-secondary);">${escapeHtml(opt.description)}</div>
                                            </div>
                                        `).join('')}
                                    </div>
                                ` : '<p style="color: var(--text-secondary);">No optimization recommendations at this time.</p>'}
                            </div>

                            ${report.ai_analysis ? `
                                <div style="margin-top: 20px;">
                                    <h4 style="margin-bottom: 10px;">🤖 AI Analysis with FinOps Insights</h4>
                                    <div style="background: var(--bg-primary); padding: 15px; border-radius: 6px; white-space: pre-wrap; font-size: 13px; max-height: 300px; overflow-y: auto; border-left: 3px solid var(--accent-blue);">
                                        ${escapeHtml(report.ai_analysis)}
                                    </div>
                                </div>
                            ` : ''}

                            <div style="margin-top: 20px;">
                                <h4 style="margin-bottom: 10px;">📊 Cost by Namespace (Top 5)</h4>
                                <table style="width: 100%; font-size: 12px;">
                                    <tr style="background: var(--bg-secondary);"><th style="padding: 8px;">Namespace</th><th style="padding: 8px;">Pods</th><th style="padding: 8px;">CPU</th><th style="padding: 8px;">Memory</th><th style="padding: 8px;">Est. Cost</th></tr>
                                    ${(report.finops_analysis?.cost_by_namespace || []).slice(0, 5).map(ns => `
                                        <tr><td style="padding: 8px;">${escapeHtml(ns.namespace)}</td><td style="padding: 8px;">${ns.pod_count}</td><td style="padding: 8px;">${escapeHtml(ns.cpu_requests)}</td><td style="padding: 8px;">${escapeHtml(ns.memory_requests)}</td><td style="padding: 8px;">$${(ns.estimated_cost || 0).toFixed(2)}</td></tr>
                                    `).join('')}
                                </table>
                            </div>
                            </div>
                            ` : ''}

                            ${report.included_sections?.workloads ? `
                            <div style="margin-top: 20px;">
                                <h4 style="margin-bottom: 10px;">🐳 Top Container Images</h4>
                                <table style="width: 100%; font-size: 12px;">
                                    <tr style="background: var(--bg-secondary);"><th style="padding: 8px;">Image</th><th style="padding: 8px;">Tag</th><th style="padding: 8px;">Pods</th></tr>
                                    ${(report.images || []).slice(0, 8).map(img => `
                                        <tr><td style="padding: 8px;">${escapeHtml(img.repository)}</td><td style="padding: 8px;">${escapeHtml(img.tag)}</td><td style="padding: 8px;">${img.pod_count}</td></tr>
                                    `).join('')}
                                </table>
                            </div>
                            ` : ''}
                        </div>
                    `;
        }
    } catch (e) {
        statusEl.innerHTML = `<div style="color: var(--accent-red);">
                    ✕ Failed to generate report: ${e.message}
                </div>`;
    }
}

// Note: Auto-refresh is now handled by startAutoRefresh() in init()
// with user-configurable interval settings

// Global search across all resources
let searchTimeout = null;
let searchSelectedIndex = -1;
let searchResults = [];
