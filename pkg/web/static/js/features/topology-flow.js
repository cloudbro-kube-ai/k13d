// Topology flow enhancements (#153): traffic flow play/pause, fullscreen,
// abnormal-edge emphasis, summary metrics, AI analysis shortcut.
// Loaded after insights.js; wraps renderTopologyGraph/showTopologyDetail.
(function () {
    'use strict';
    var flowPlaying = false;
    var flowRaf = null;
    var flowOffset = 0;
    var refreshTimer = null;
    var lastNodes = [];
    var lastEdges = [];
    var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function isAbnormal(node) {
        var s = String((node && node.status) || '').toLowerCase();
        return s === 'failed' || s === 'crashloopbackoff' || s === 'error' || s === 'pending';
    }

    function ensureToolbar() {
        var toolbar = document.getElementById('topology-toolbar');
        if (!toolbar || document.getElementById('topology-flow-controls')) return;
        var wrap = document.createElement('span');
        wrap.id = 'topology-flow-controls';
        wrap.className = 'topology-flow-controls';
        wrap.innerHTML =
            '<button type="button" id="topology-flow-play" title="흐름 재생">▶ 흐름 재생</button>' +
            '<button type="button" id="topology-flow-pause" title="흐름 중지">⏸ 중지</button>' +
            '<button type="button" id="topology-zoom-in" title="줌 인">＋</button>' +
            '<button type="button" id="topology-zoom-out" title="줌 아웃">－</button>' +
            '<button type="button" id="topology-fullscreen" title="전체 화면">⛶ 전체 화면</button>' +
            '<span id="topology-flow-metrics" class="topology-flow-metrics"></span>';
        toolbar.appendChild(wrap);
        document.getElementById('topology-flow-play').addEventListener('click', function () { setFlow(true); });
        document.getElementById('topology-flow-pause').addEventListener('click', function () { setFlow(false); });
        document.getElementById('topology-fullscreen').addEventListener('click', toggleFullscreen);
        document.getElementById('topology-zoom-in').addEventListener('click', function () { zoomBy(1.2); });
        document.getElementById('topology-zoom-out').addEventListener('click', function () { zoomBy(0.8); });
        updateButtons();
    }

    function updateButtons() {
        var play = document.getElementById('topology-flow-play');
        var pause = document.getElementById('topology-flow-pause');
        if (play) play.classList.toggle('active', flowPlaying);
        if (pause) pause.classList.toggle('active', !flowPlaying);
    }

    function zoomBy(factor) {
        if (!window.topologyGraph) return;
        try {
            var z = topologyGraph.getZoom ? topologyGraph.getZoom() : 1;
            if (topologyGraph.zoomTo) topologyGraph.zoomTo(z * factor);
        } catch (e) { /* G6 version differences */ }
    }

    function setFlow(play) {
        flowPlaying = play;
        updateButtons();
        if (play) {
            startParticles();
            if (!refreshTimer) {
                refreshTimer = setInterval(function () {
                    var c = document.getElementById('topology-container');
                    if (flowPlaying && c && c.style.display !== 'none' && typeof loadTopology === 'function') loadTopology();
                }, 20000);
            }
        } else {
            stopParticles();
            if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
        }
    }

    // Traffic particles: animate edge dash offset so flow direction is visible.
    // Edges into abnormal nodes get a broken (red, wide-dash) style and do not flow.
    function startParticles() {
        if (flowRaf) return;
        var step = function () {
            if (!flowPlaying) { flowRaf = null; return; }
            flowOffset = (flowOffset + 1.2) % 24;
            applyEdgeStyles(true);
            flowRaf = requestAnimationFrame(step);
        };
        flowRaf = requestAnimationFrame(step);
    }
    function stopParticles() {
        if (flowRaf) cancelAnimationFrame(flowRaf);
        flowRaf = null;
        applyEdgeStyles(false);
    }

    function applyEdgeStyles(animate) {
        if (!window.topologyGraph || !lastEdges.length) return;
        var abnormalIds = {};
        lastNodes.forEach(function (n) { if (isAbnormal(n)) abnormalIds[n.id] = true; });
        var updates = lastEdges.map(function (e, i) {
            var broken = abnormalIds[e.target] || abnormalIds[e.source];
            return {
                id: 'edge-' + i,
                style: broken
                    ? { stroke: 'var(--status-danger, #f85149)', lineDash: [6, 6], lineDashOffset: 0, lineWidth: 1.5, opacity: 0.85 }
                    : { lineDash: animate ? [4, 8] : 0, lineDashOffset: animate ? -flowOffset : 0, lineWidth: 1.4 }
            };
        });
        try {
            if (topologyGraph.updateEdgeData) { topologyGraph.updateEdgeData(updates); topologyGraph.draw(); }
        } catch (e) { /* canvas may be mid-render */ }
    }

    function updateMetrics() {
        var el = document.getElementById('topology-flow-metrics');
        if (!el) return;
        var abnormal = lastNodes.filter(isAbnormal).length;
        var ns = {};
        lastNodes.forEach(function (n) { if (n.namespace) ns[n.namespace] = true; });
        el.textContent = '노드 ' + lastNodes.length + ' · 연결 ' + lastEdges.length +
            ' · 네임스페이스 ' + Object.keys(ns).length + ' · 비정상 ' + abnormal;
        el.classList.toggle('has-abnormal', abnormal > 0);
    }

    function toggleFullscreen() {
        var container = document.getElementById('topology-container');
        if (!container) return;
        var btn = document.getElementById('topology-fullscreen');
        if (document.fullscreenElement) { document.exitFullscreen(); return; }
        if (container.classList.contains('topology-overlay-fullscreen')) {
            container.classList.remove('topology-overlay-fullscreen');
            if (btn) btn.textContent = '⛶ 전체 화면';
            refit();
            return;
        }
        var done = function () { if (btn) btn.textContent = '⛶ 전체 화면 종료'; refit(); };
        if (container.requestFullscreen) {
            container.requestFullscreen().then(done).catch(function () {
                container.classList.add('topology-overlay-fullscreen'); done();
            });
        } else {
            container.classList.add('topology-overlay-fullscreen'); done();
        }
    }
    function refit() {
        setTimeout(function () {
            if (!window.topologyGraph) return;
            try {
                var c = document.getElementById('topology-graph');
                if (topologyGraph.resize && c) topologyGraph.resize(c.clientWidth, c.clientHeight);
                if (topologyGraph.fitView) topologyGraph.fitView();
            } catch (e) { /* ignore */ }
        }, 120);
    }
    document.addEventListener('fullscreenchange', function () {
        var btn = document.getElementById('topology-fullscreen');
        if (btn && !document.fullscreenElement) btn.textContent = '⛶ 전체 화면';
        refit();
    });

    // Wrap render: remember data, inject toolbar/metrics, emphasize abnormal edges.
    if (typeof window.renderTopologyGraph === 'function') {
        var origRender = window.renderTopologyGraph;
        window.renderTopologyGraph = function (nodes, edges) {
            lastNodes = nodes || [];
            lastEdges = edges || [];
            origRender(nodes, edges);
            ensureToolbar();
            updateMetrics();
            applyEdgeStyles(flowPlaying);
            if (flowPlaying) startParticles();
        };
    }
    // Default: play unless the user prefers reduced motion (manual play overrides).
    if (!reducedMotion) flowPlaying = true;

    // AI analysis shortcut in the detail panel.
    if (typeof window.showTopologyDetail === 'function') {
        var origDetail = window.showTopologyDetail;
        window.showTopologyDetail = function (nodeData) {
            origDetail(nodeData);
            var actions = document.querySelector('.topology-detail-actions');
            if (!actions || document.getElementById('topology-ai-analyze-btn')) return;
            var btn = document.createElement('button');
            btn.id = 'topology-ai-analyze-btn';
            btn.textContent = 'AI에게 분석 요청';
            btn.addEventListener('click', function () {
                var input = document.getElementById('ai-input');
                var node = window.topologySelectedNode || nodeData;
                var prompt = node.kind + ' ' + node.name + (node.namespace ? ' (namespace: ' + node.namespace + ')' : '') +
                    ' 상태가 ' + (node.status || 'unknown') + '입니다. 원인과 조치 방법을 분석해줘.';
                if (input) {
                    input.value = prompt;
                    input.focus();
                    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            });
            actions.appendChild(btn);
        };
    }
})();
