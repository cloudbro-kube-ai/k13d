// Topology mockup presentation (#153): rebuilds the topology DOM
// into the mockup layout (k13d.html #view-topology) without touching
// index.html — page head, stat strip, segmented toolbar, edge
// legend, canvas + context split — and drives traffic-flow
// play/stop (edge dash flow + bad-node blink), zoom segment and
// fullscreen stage. Graph/data stay in insights.js (/api/topology).
// Loaded after insights.js; wraps showTopology/renderTopologyGraph/
// showTopologyDetail.
(function () {
    'use strict';
    var flowPlaying = false;
    var flowRaf = null;
    var flowOffset = 0;
    var lastTs = 0;
    var refreshTimer = null;
    var lastNodes = [];
    var lastEdges = [];
    var autoSelected = false;
    var fitZoom = null;
    var reducedMotion = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // insights.js declares topologyGraph with `let`, so it is a lexical
    // global, not window.topologyGraph.
    function graph() {
        return typeof topologyGraph !== 'undefined' ? topologyGraph : null;
    }
    function statusClass(node) {
        if (typeof topoStatusClass === 'function') return topoStatusClass(node && node.status);
        var s = String((node && node.status) || '').toLowerCase();
        return s === 'failed' ? 'bad' : s === 'pending' ? 'warn' : 'ok';
    }
    function edgeCategory(type) {
        return typeof topoEdgeCategory === 'function' ? topoEdgeCategory(type) : 'traffic';
    }
    function tokens() {
        return typeof topoTokens === 'function' ? topoTokens() : {
            accent: '#6e7cf5', amber: '#e8a13a', red: '#f26d6d', text3: '#6f7684'
        };
    }
    function el(id) { return document.getElementById(id); }

    /* ---------- DOM reconstruction into the mockup layout ---------- */
    function ensureStage() {
        var container = el('topology-container');
        var toolbar = el('topology-toolbar');
        var graphEl = el('topology-graph');
        var detail = el('topology-detail');
        if (!container || !toolbar || !graphEl || !detail) return;
        if (el('topology-stage')) { updateClusterName(); return; }
        container.classList.add('topo-mockup');

        // Page head: 토폴로지 + subtitle + flow tag (mockup .page-head)
        var head = document.createElement('div');
        head.className = 'topo-page-head';
        head.innerHTML =
            '<div><h1>토폴로지</h1>' +
            '<p class="topo-page-date"><span id="topology-cluster-name"></span> · ' +
            'Ingress → Service → Deployment → ReplicaSet → Pods 흐름과 참조·스케줄 관계를 한눈에 봅니다</p></div>' +
            '<span class="topo-spacer"></span>' +
            '<span class="topo-tag" id="topology-flow-tag"></span>';
        container.insertBefore(head, container.firstChild);

        var stage = document.createElement('div');
        stage.id = 'topology-stage';
        container.appendChild(stage);

        // Stat strip (mockup .stat-strip). rps/latency have no API
        // source, so the last two stats show namespace count and the
        // healthy-resource ratio derived from /api/topology instead.
        var stats = document.createElement('div');
        stats.className = 'topo-stat-strip';
        stats.setAttribute('aria-label', '토폴로지 요약 지표');
        stats.innerHTML =
            '<div class="topo-stat"><div class="topo-stat-value" id="topo-stat-nodes">—</div>' +
            '<div class="topo-stat-label">리소스 노드 · 연결 엣지</div></div>' +
            '<div class="topo-stat"><div class="topo-stat-value"><span class="topo-dot red"></span>' +
            '<span id="topo-stat-abnormal">—</span></div>' +
            '<div class="topo-stat-label">비정상 리소스 (심각 · 주의)</div></div>' +
            '<div class="topo-stat"><div class="topo-stat-value" id="topo-stat-ns">—</div>' +
            '<div class="topo-stat-label">네임스페이스</div></div>' +
            '<div class="topo-stat"><div class="topo-stat-value" id="topo-stat-healthy">—</div>' +
            '<div class="topo-stat-label">정상 리소스 비율</div></div>';
        stage.appendChild(stats);

        // Toolbar: mockup order ns select / flow segment / zoom
        // segment / fullscreen / close / grow / edge legend. Existing
        // extra controls move to a secondary row below.
        stage.appendChild(toolbar);
        var extra = document.createElement('div');
        extra.className = 'topo-toolbar-extra';
        extra.innerHTML = '<span class="topo-extra-label">추가 필터</span>';
        stage.appendChild(extra);

        var nsSelect = el('topology-ns-select');
        if (nsSelect) {
            nsSelect.setAttribute('aria-label', '네임스페이스 필터');
            toolbar.appendChild(nsSelect);
        }

        var flowControls = document.createElement('div');
        flowControls.className = 'topo-flow-controls';
        flowControls.setAttribute('role', 'group');
        flowControls.setAttribute('aria-label', '트래픽 흐름 재생/중지');
        flowControls.innerHTML =
            '<button type="button" id="topology-flow-play"><span class="topo-flow-icon" aria-hidden="true">▶</span>흐름 재생</button>' +
            '<button type="button" id="topology-flow-stop" class="stop"><span class="topo-flow-icon" aria-hidden="true">■</span>흐름 중지</button>';
        toolbar.appendChild(flowControls);

        var zoomControls = document.createElement('div');
        zoomControls.className = 'topo-zoom-controls';
        zoomControls.setAttribute('role', 'group');
        zoomControls.setAttribute('aria-label', '줌 조절');
        zoomControls.innerHTML =
            '<button type="button" id="topology-zoom-out" aria-label="줌 아웃">−</button>' +
            '<button type="button" class="topo-zoom-level" id="topology-zoom-level" aria-label="현재 줌 배율">100%</button>' +
            '<button type="button" id="topology-zoom-in" aria-label="줌 인">+</button>' +
            '<button type="button" id="topology-zoom-fit" aria-label="화면 맞춤" title="화면 맞춤" class="topo-zoom-fit">맞춤</button>';
        toolbar.appendChild(zoomControls);

        var fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.id = 'topology-fullscreen';
        fsBtn.className = 'topo-fs-btn';
        fsBtn.setAttribute('aria-pressed', 'false');
        fsBtn.title = '토폴로지를 전체 화면으로 보기';
        fsBtn.innerHTML =
            '<svg id="topology-fullscreen-icon" viewBox="0 0 24 24" fill="none" stroke-width="1.8" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg>' +
            '<span id="topology-fullscreen-label">전체 화면</span>';
        toolbar.appendChild(fsBtn);

        var closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.id = 'topology-stage-close';
        closeBtn.className = 'topo-close-btn';
        closeBtn.setAttribute('aria-label', '확장 보기 닫기');
        closeBtn.textContent = '✕ 닫기';
        toolbar.appendChild(closeBtn);

        var grow = document.createElement('span');
        grow.className = 'topo-grow';
        toolbar.appendChild(grow);

        // Edge legend replaces the old status-dot legend (mockup .topo-legend).
        var legend = toolbar.querySelector('.topology-legend');
        if (!legend) {
            legend = document.createElement('div');
            legend.className = 'topology-legend';
            toolbar.appendChild(legend);
        }
        legend.className = 'topology-legend topo-legend';
        legend.setAttribute('aria-label', '범례');
        legend.innerHTML =
            '<span><i class="topo-legend-line"></i>트래픽</span>' +
            '<span><i class="topo-legend-line ref"></i>참조 (Config·Secret·PVC)</span>' +
            '<span><i class="topo-legend-line sched"></i>스케줄 (Node)</span>' +
            '<span><i class="topo-legend-line err"></i>끊긴 흐름</span>';
        toolbar.appendChild(legend);

        // Remaining original toolbar children -> secondary row.
        Array.prototype.slice.call(toolbar.children).forEach(function (child) {
            if (child === nsSelect || child === flowControls || child === zoomControls ||
                child === fsBtn || child === closeBtn || child === grow || child === legend) return;
            if (child.classList && child.classList.contains('toolbar-separator')) {
                child.remove();
                return;
            }
            extra.appendChild(child);
        });
        relabelExtraControls(extra);

        // Split: canvas column + context aside (mockup .split.wide-left)
        var split = document.createElement('div');
        split.className = 'topo-split';
        stage.appendChild(split);
        var canvasCol = document.createElement('div');
        canvasCol.className = 'topo-canvas-col';
        split.appendChild(canvasCol);
        var wrap = document.createElement('div');
        wrap.className = 'topo-canvas-wrap';
        wrap.id = 'topology-canvas-wrap';
        canvasCol.appendChild(wrap);
        wrap.appendChild(graphEl);
        var live = document.createElement('span');
        live.className = 'topo-live';
        live.innerHTML = '<span class="topo-dot green pulse" id="topology-live-dot"></span>' +
            '<span id="topology-live-text">LIVE · 흐름 재생 중</span>';
        wrap.appendChild(live);
        var hint = document.createElement('span');
        hint.className = 'topo-hint';
        hint.textContent = '드래그: 이동 · 노드 호버: 연결 강조 · 클릭: 상세 보기';
        wrap.appendChild(hint);
        var foot = document.createElement('p');
        foot.className = 'topo-main-foot';
        foot.textContent = '엣지 대시 흐름은 트래픽 방향을 나타냅니다. 붉게 깜빡이는 노드는 비정상 상태로, ' +
            '해당 엣지의 흐름이 끊긴 것으로 표시됩니다.';
        canvasCol.appendChild(foot);
        split.appendChild(detail);

        // Context head: 컨텍스트 + kind (mockup .context-head)
        var detailHeader = detail.querySelector('.topology-detail-header');
        if (detailHeader && !el('topology-detail-kind')) {
            var title = el('topology-detail-title');
            if (title) title.textContent = '컨텍스트';
            var kind = document.createElement('span');
            kind.id = 'topology-detail-kind';
            kind.className = 'topo-detail-kind';
            detailHeader.appendChild(kind);
        }
        var dashBtn = el('topology-view-dashboard-btn');
        if (dashBtn) dashBtn.textContent = '리소스 목록에서 보기';

        el('topology-flow-play').addEventListener('click', function () { setFlow(true); });
        el('topology-flow-stop').addEventListener('click', function () { setFlow(false); });
        el('topology-zoom-in').addEventListener('click', function () { zoomBy(1.25); });
        el('topology-zoom-out').addEventListener('click', function () { zoomBy(0.8); });
        el('topology-zoom-fit').addEventListener('click', function () {
            if (typeof topologyFitView === 'function') topologyFitView();
        });
        fsBtn.addEventListener('click', toggleFullscreen);
        closeBtn.addEventListener('click', exitFullscreen);
        graphEl.addEventListener('wheel', function () {
            setTimeout(updateZoomLabel, 60);
        }, { passive: true });

        updateClusterName();
        updateFlowUi();
        updateFsUi();
    }

    function relabelExtraControls(extra) {
        var search = el('topology-search');
        if (search) search.placeholder = '리소스 검색';
        extra.querySelectorAll('button').forEach(function (btn) {
            var text = btn.textContent.trim();
            if (text === 'Fit') btn.textContent = '맞춤';
            else if (text === 'Show All') btn.textContent = '전체 보기';
            else if (text.indexOf('Refresh') >= 0) btn.textContent = '↻ 새로고침';
            else if (text.indexOf('Tree') >= 0) btn.textContent = '트리 뷰';
        });
    }

    function updateClusterName() {
        var slot = el('topology-cluster-name');
        var src = el('cluster-name');
        if (slot) slot.textContent = (src && src.textContent.trim()) || '클러스터';
    }

    /* ---------- Summary stats (mockup updateTopoStats) ---------- */
    function updateStats() {
        var bad = 0, warn = 0, ns = {};
        lastNodes.forEach(function (n) {
            var cls = statusClass(n);
            if (cls === 'bad') bad++;
            else if (cls === 'warn') warn++;
            if (n.namespace) ns[n.namespace] = true;
        });
        var set = function (id, text) { var e = el(id); if (e) e.textContent = text; };
        var nodeIds = {};
        lastNodes.forEach(function (n) { nodeIds[n.id] = true; });
        var drawnEdges = lastEdges.filter(function (e) {
            return nodeIds[e.source] && nodeIds[e.target];
        }).length;
        set('topo-stat-nodes', lastNodes.length + '개 · ' + drawnEdges + '개');
        set('topo-stat-abnormal', (bad + warn) + '개 (심각 ' + bad + ' · 주의 ' + warn + ')');
        set('topo-stat-ns', Object.keys(ns).length + '개');
        var healthy = lastNodes.length
            ? Math.round((lastNodes.length - bad - warn) / lastNodes.length * 100) : 100;
        set('topo-stat-healthy', healthy + '%');
        updateClusterName();
    }

    /* ---------- Flow play/stop (mockup setTopoFlow) ---------- */
    function updateFlowUi() {
        var play = el('topology-flow-play');
        var stop = el('topology-flow-stop');
        if (play) {
            play.classList.toggle('active', flowPlaying);
            play.setAttribute('aria-pressed', flowPlaying ? 'true' : 'false');
        }
        if (stop) {
            stop.classList.toggle('active', !flowPlaying);
            stop.setAttribute('aria-pressed', flowPlaying ? 'false' : 'true');
        }
        var wrap = el('topology-canvas-wrap');
        if (wrap) wrap.classList.toggle('flow-paused', !flowPlaying);
        var liveText = el('topology-live-text');
        if (liveText) {
            liveText.textContent = window.innerWidth < 760
                ? (flowPlaying ? 'LIVE · 흐름 재생 중' : '흐름 중지됨')
                : (flowPlaying ? 'LIVE · 흐름 재생 중 · 대시 = 요청 흐름' : '흐름 중지됨 · 대시 = 요청 흐름');
        }
        var liveDot = el('topology-live-dot');
        if (liveDot) liveDot.className = 'topo-dot ' + (flowPlaying ? 'green pulse' : 'amber');
        var tag = el('topology-flow-tag');
        if (tag) {
            tag.innerHTML = flowPlaying
                ? '<span class="topo-dot green pulse"></span>실시간 흐름 표시 중'
                : '<span class="topo-dot amber"></span>흐름 중지됨';
        }
    }

    function setFlow(play) {
        flowPlaying = play;
        updateFlowUi();
        if (play) {
            startFlowAnim();
            if (!refreshTimer) {
                refreshTimer = setInterval(function () {
                    var c = el('topology-container');
                    if (flowPlaying && c && c.style.display !== 'none' &&
                        typeof loadTopology === 'function') loadTopology();
                }, 20000);
            }
        } else {
            stopFlowAnim();
            if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
        }
    }

    // Dash flow on traffic edges (mockup topoFlowDash: -14px / 0.8s)
    // + bad-node blink (mockup topoBlink 1.1s). Ref/sched edges and
    // broken edges stay static, as in the mockup.
    function startFlowAnim() {
        if (flowRaf) return;
        lastTs = 0;
        var step = function (ts) {
            if (!flowPlaying) { flowRaf = null; return; }
            var dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
            lastTs = ts;
            var c = el('topology-container');
            if (!document.hidden && c && c.style.display !== 'none') {
                flowOffset = (flowOffset + dt * 17.5) % 14;
                applyFlowStyles(ts);
            }
            flowRaf = requestAnimationFrame(step);
        };
        flowRaf = requestAnimationFrame(step);
    }
    function stopFlowAnim() {
        if (flowRaf) cancelAnimationFrame(flowRaf);
        flowRaf = null;
        applyFlowStyles(0);
    }

    function applyFlowStyles(ts) {
        var g = graph();
        if (!g || !lastEdges.length) return;
        var t = tokens();
        var clsById = {};
        lastNodes.forEach(function (n) { clsById[n.id] = statusClass(n); });
        var updates = [];
        // insights.js assigns edge ids after dropping edges whose
        // endpoints are not in the node set; mirror that here.
        lastEdges.filter(function (e) {
            return clsById[e.source] !== undefined && clsById[e.target] !== undefined;
        }).forEach(function (e, i) {
            var broken = clsById[e.source] === 'bad' || clsById[e.target] === 'bad';
            var warn = clsById[e.source] === 'warn' || clsById[e.target] === 'warn';
            var category = edgeCategory(e.type);
            if (category !== 'traffic') return; // ref/sched: static
            updates.push({
                id: 'edge-' + i,
                style: broken
                    ? { stroke: t.red, lineDash: [5, 6], lineDashOffset: 0, endArrowFill: t.red }
                    : {
                        stroke: warn ? t.amber : t.accent,
                        lineDash: [8, 6],
                        lineDashOffset: flowPlaying ? -flowOffset : 0,
                        endArrowFill: warn ? t.amber : t.accent,
                    },
            });
        });
        try {
            if (updates.length && g.updateEdgeData) g.updateEdgeData(updates);
            var badNodes = lastNodes.filter(function (n) { return statusClass(n) === 'bad'; });
            if (badNodes.length && g.updateNodeData) {
                var opacity = flowPlaying && ts
                    ? 0.65 + 0.35 * Math.cos(ts / 1100 * Math.PI * 2) : 1;
                g.updateNodeData(badNodes.map(function (n) {
                    return { id: n.id, style: { strokeOpacity: opacity } };
                }));
            }
            if (g.draw) g.draw();
        } catch (e) { /* canvas mid-render */ }
    }

    /* ---------- Zoom segment (mockup topoZoom) ---------- */
    function zoomBy(factor) {
        var g = graph();
        if (!g || !g.getZoom || !g.zoomTo) return;
        try {
            var base = fitZoom || g.getZoom();
            var next = Math.max(base * 0.55, Math.min(base * 2.6, g.getZoom() * factor));
            g.zoomTo(next);
        } catch (e) { /* G6 version differences */ }
        setTimeout(updateZoomLabel, 60);
    }
    function updateZoomLabel() {
        var g = graph();
        var label = el('topology-zoom-level');
        if (!g || !label || !g.getZoom) return;
        try {
            var base = fitZoom || g.getZoom();
            label.textContent = Math.round(g.getZoom() / base * 100) + '%';
        } catch (e) { /* ignore */ }
    }
    document.addEventListener('topology-zoom-change', function (evt) {
        setTimeout(function () {
            var g = graph();
            if (evt.detail && evt.detail.fit && g && g.getZoom) {
                try { fitZoom = g.getZoom(); } catch (e) { /* ignore */ }
            }
            updateZoomLabel();
        }, 80);
    });

    /* ---------- Fullscreen stage (mockup #topoStage) ---------- */
    var ICON_EXPAND = '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/>' +
        '<path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>';
    var ICON_COMPRESS = '<path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/>' +
        '<path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/>';

    function fsActive() {
        var stage = el('topology-stage');
        return !!stage && (document.fullscreenElement === stage ||
            document.webkitFullscreenElement === stage ||
            stage.classList.contains('topo-expanded'));
    }
    function updateFsUi() {
        var active = fsActive();
        var btn = el('topology-fullscreen');
        if (btn) {
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            btn.title = active ? '전체 화면 종료 (Esc)' : '토폴로지를 전체 화면으로 보기';
        }
        var label = el('topology-fullscreen-label');
        if (label) label.textContent = active ? '전체 화면 종료' : '전체 화면';
        var icon = el('topology-fullscreen-icon');
        if (icon) icon.innerHTML = active ? ICON_COMPRESS : ICON_EXPAND;
    }
    function refit() {
        setTimeout(function () {
            var g = graph();
            if (!g) return;
            try {
                var c = el('topology-graph');
                if (g.resize && c) g.resize(c.clientWidth, c.clientHeight);
                if (g.fitView) g.fitView();
                document.dispatchEvent(new CustomEvent('topology-zoom-change',
                    { detail: { fit: true } }));
            } catch (e) { /* ignore */ }
        }, 140);
    }
    function enterExpanded() {
        var stage = el('topology-stage');
        if (!stage || fsActive()) return;
        stage.classList.add('topo-expanded');
        document.body.style.overflow = 'hidden';
        updateFsUi();
        refit();
    }
    function exitFullscreen() {
        var stage = el('topology-stage');
        if (document.fullscreenElement || document.webkitFullscreenElement) {
            var p = document.exitFullscreen ? document.exitFullscreen()
                : document.webkitExitFullscreen && document.webkitExitFullscreen();
            if (p && p.catch) p.catch(function () { /* ignore */ });
        } else if (stage && stage.classList.contains('topo-expanded')) {
            stage.classList.remove('topo-expanded');
            document.body.style.overflow = '';
            updateFsUi();
            refit();
        }
    }
    function toggleFullscreen() {
        var stage = el('topology-stage');
        if (!stage) return;
        if (fsActive()) { exitFullscreen(); return; }
        var req = stage.requestFullscreen || stage.webkitRequestFullscreen;
        if (!req || document.fullscreenEnabled === false) { enterExpanded(); return; }
        try {
            var p = req.call(stage);
            if (p && p.catch) p.catch(enterExpanded);
            else setTimeout(function () { if (!fsActive()) enterExpanded(); }, 400);
        } catch (e) { enterExpanded(); }
    }
    function onFsChange() {
        updateFsUi();
        refit();
    }
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        var stage = el('topology-stage');
        if (stage && stage.classList.contains('topo-expanded')) exitFullscreen();
    });

    window.exitTopologyFullscreen = exitFullscreen;

    /* ---------- Wrapping insights.js entry points ---------- */
    if (typeof window.hideTopologyView === 'function') {
        var origHide = window.hideTopologyView;
        window.hideTopologyView = function () {
            if (fsActive()) exitFullscreen();
            stopFlowAnim();
            return origHide.apply(this, arguments);
        };
    }

    if (typeof window.showTopology === 'function') {
        var origShow = window.showTopology;
        window.showTopology = function () {
            ensureStage();
            autoSelected = false; // mockup default-selects on entry
            origShow();
            updateFlowUi();
        };
    }

    if (typeof window.renderTopologyGraph === 'function') {
        var origRender = window.renderTopologyGraph;
        window.renderTopologyGraph = function (nodes, edges) {
            ensureStage();
            lastNodes = nodes || [];
            lastEdges = edges || [];
            origRender(nodes, edges);
            updateStats();
            applyFlowStyles(0);
            if (flowPlaying) startFlowAnim();
            // Mockup context always shows a node: default to the
            // first abnormal resource, else the first node.
            if (!autoSelected && lastNodes.length &&
                typeof showTopologyDetail === 'function') {
                autoSelected = true;
                var focusId = typeof topologyFocusNodeId !== 'undefined'
                    ? topologyFocusNodeId : null;
                var pick = lastNodes.filter(function (n) {
                    return n.id === focusId;
                })[0] || lastNodes.filter(function (n) {
                    return statusClass(n) === 'bad';
                })[0] || lastNodes.filter(function (n) {
                    return statusClass(n) === 'warn';
                })[0] || lastNodes[0];
                showTopologyDetail(pick);
                var g = graph();
                if (g) {
                    Promise.resolve(g.__renderPromise).then(function () {
                        if (graph() !== g) return;
                        try { g.setElementState(pick.id, ['selected']); } catch (e) { /* ignore */ }
                    });
                }
            }
        };
    }

    // AI analysis shortcut in the context panel (mockup topoAskAi).
    if (typeof window.showTopologyDetail === 'function') {
        var origDetail = window.showTopologyDetail;
        window.showTopologyDetail = function (nodeData) {
            ensureStage();
            origDetail(nodeData);
            var actions = document.querySelector('#topology-detail .topology-detail-actions');
            if (!actions || el('topology-ai-analyze-btn')) return;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'topology-ai-analyze-btn';
            btn.textContent = 'AI에게 분석 요청';
            btn.addEventListener('click', function () {
                var node = (typeof topologySelectedNode !== 'undefined' && topologySelectedNode) || nodeData;
                if (!node) return;
                if (typeof window.shellNavChat === 'function') {
                    window.shellNavChat();
                }
                var input = el('ai-input');
                if (!input) return;
                var promptText = node.name + ' (' + node.kind + ', ' +
                    (node.namespace ? node.namespace + ' 네임스페이스' : '클러스터 범위') +
                    ') 상태가 ' + (node.status || 'unknown') +
                    '인데, 토폴로지에서 연결된 흐름까지 포함해 원인과 대응 순서를 알려줘';
                input.value = typeof window.k13dTranslateText === 'function'
                    ? window.k13dTranslateText(promptText)
                    : promptText;
                input.focus();
            });
            actions.insertBefore(btn, actions.firstChild);
        };
    }

    /* ---------- Resize / theme: re-layout like the mockup ---------- */
    var wasStacked = window.innerWidth < 760;
    var resizeTimer = null;
    window.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
            var stacked = window.innerWidth < 760;
            updateFlowUi();
            if (stacked !== wasStacked) {
                wasStacked = stacked;
                var c = el('topology-container');
                if (c && c.style.display !== 'none' && lastNodes.length &&
                    typeof renderTopologyGraph === 'function') {
                    renderTopologyGraph(lastNodes, lastEdges);
                }
            }
        }, 180);
    });
    if (window.MutationObserver) {
        new MutationObserver(function () {
            var c = el('topology-container');
            if (c && c.style.display !== 'none' && lastNodes.length &&
                typeof renderTopologyGraph === 'function') {
                renderTopologyGraph(lastNodes, lastEdges);
            }
        }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    ensureStage();
    // Default: play unless the user prefers reduced motion
    // (manual play overrides, as in the mockup).
    setFlow(!reducedMotion);
})();
