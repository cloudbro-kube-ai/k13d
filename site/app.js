"use strict";

/* ---------- i18n ---------- */
const I18N = {
  ko: {
    "nav.features": "기능", "nav.download": "다운로드", "nav.install": "설치", "nav.demo": "데모", "nav.docs": "문서",
    "hero.badge": "오픈소스 · MIT",
    "hero.title": "AI 에이전트를 위한 <span class=\"hl\">안전한 Kubernetes</span> 운영 콘솔",
    "hero.meta": "MIT 라이선스 · 단일 바이너리 · macOS / Linux / Windows",
    "hero.sub": "어떤 AI를 쓰든, 클러스터를 바꾸는 모든 행동은 k13d의 승인 게이트를 거칩니다.",
    "hero.download": "다운로드", "hero.demo": "데모보기", "hero.github": "GitHub에서 보기", "hero.copy": "복사", "hero.copied": "복사됨 ✓",
    "preview.title": "오늘의 클러스터", "preview.anomalies": "이상 징후", "preview.pending": "승인 대기",
    "preview.approvalBadge": "승인 대기",
    "preview.reason": "근거: payments-api 파드 3개 CrashLoopBackOff, 최근 배포 후 오류율 18%",
    "preview.approve": "승인", "preview.reject": "거부",
    "preview.approved": "실행 중… 검증 완료 ✓", "preview.rejected": "거부됨 — 에이전트에 사유 전달",
    "preview.timeline": "최근 AI 행동", "preview.topology": "토폴로지",
    "preview.side.resources": "리소스", "preview.side.topology": "토폴로지", "preview.side.policy": "정책", "preview.side.audit": "감사 로그",
    "preview.t1": "로그 조회", "preview.t2": "이벤트 분석", "preview.t3": "재시작 제안", "preview.t3sub": "승인 대기 중",
    "preview.t3done": "재시작 승인·검증 완료",
    "features.title": "핵심 기능", "features.sub": "AI가 클러스터를 바꿀 때 필요한 세 가지 안전장치",
    "features.gate.title": "승인 게이트",
    "features.gate.body": "AI 에이전트의 변경 요청은 정책 판정을 거쳐, 위험한 작업은 사람의 승인을 받아야 실행됩니다.",
    "features.verify.title": "검증 루프",
    "features.verify.body": "승인 후 실행 결과를 자동으로 검증하고, 실패하면 롤백 경로를 제시합니다.",
    "features.audit.title": "감사 로그",
    "features.audit.body": "어떤 에이전트가, 어떤 근거로, 누구의 승인을 받아 무엇을 했는지 전부 기록됩니다.",
    "download.heading": "필요한 만큼만 받으세요",
    "download.sub": "코어(정책·승인·감사)는 하나, 배포 산출물만 나눴습니다. 웹 콘솔까지 한 번에 쓰려면 풀 버전, 보안 스캔까지 포함하려면 Trivy 번들을 고르세요.",
    "download.latest": "최신 버전", "download.allReleases": "모든 릴리스",
    "download.loading": "릴리스 정보를 불러오는 중…",
    "download.failed": "릴리스 정보를 불러오지 못했습니다. GitHub 릴리스 페이지에서 직접 다운로드하세요.",
    "download.col.os": "운영체제", "download.col.arch": "아키텍처",
    "download.col.file": "파일", "download.col.size": "크기", "download.col.get": "받기",
    "download.myOs": "내 OS",
    "download.getBtn": "다운로드",
    "dl.rec": "추천",
    "dl.full.desc": "풀 버전 단일 바이너리. 웹 콘솔 자산까지 포함해 모든 모드를 한 파일로 실행합니다.",
    "dl.full.for": "<b>이런 분께</b> · 처음 시작하는 분, 웹 대시보드를 쓰는 팀",
    "dl.full.cta": "풀 버전 다운로드",
    "dl.trivy.desc": "Trivy 취약점 스캐너가 함께 번들된 빌드. 오프라인·폐쇄망 환경에서도 즉시 이미지 보안 점검을 실행합니다.",
    "dl.trivy.for": "<b>이런 분께</b> · 보안 스캔이 필요한 팀, 에어갭 환경",
    "dl.trivy.cta": "Trivy 번들 다운로드",
    "dl.plugin.desc": "kubectl 플러그인 형태. 익숙한 명령 흐름 그대로 <code>kubectl k13d</code>로 호출합니다.",
    "dl.plugin.for": "<b>이런 분께</b> · krew로 플러그인을 관리하는 분",
    "dl.plugin.cta": "플러그인 다운로드",
    "dl.docker.desc": "팀 공유용 웹 모드를 컨테이너나 클러스터 안에 배포합니다. 승인 인박스를 팀 전체가 함께 봅니다.",
    "dl.docker.for": "<b>이런 분께</b> · 플랫폼 팀, 인클러스터 운영 (Beta)",
    "dl.docker.cta": "컨테이너로 실행",
    "dl.foot.checksums": "체크섬 (SHA-256) 확인",
    "dl.foot.notes": "릴리스 노트",
    "dl.foot.all": "이전 버전 전체 보기",
    "dl.foot.note": "GitHub Releases 최신 릴리스 자산에 실시간으로 연결됩니다",
    "install.heading": "한 줄이면 설치 끝",
    "install.sub": "환경에 맞는 방법을 고르세요. 어떤 경로로 받아도 같은 코어, 같은 정책이 적용됩니다.",
    "install.tab.krew": "kubectl 플러그인",
    "install.tab.docker": "팀 공유 웹 모드",
    "install.curl.desc": "OS와 아키텍처를 자동으로 감지해 최신 릴리스를 설치하고 SHA-256 체크섬을 검증합니다. Trivy 번들을 원하면 <code>K13D_WITH_TRIVY=1</code>을 붙이세요.",
    "install.curl.comment": "# Trivy 포함: curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | K13D_WITH_TRIVY=1 sh",
    "install.brew.desc": "Homebrew tap으로 설치하고 <code>brew upgrade</code>로 업데이트를 관리합니다.",
    "install.krew.desc": "kubectl 플러그인으로 설치합니다. 설치 후에는 <code>kubectl k13d</code>로 호출하세요.",
    "install.docker.desc": "웹 콘솔을 컨테이너로 띄워 팀과 공유합니다. 클러스터 내부 배포는 Helm 차트를 참고하세요.",
    "install.step1.title": "설치 및 kubeconfig 확인",
    "install.step1.desc": "<code>k13d --version</code>으로 설치를 확인하세요. 기존 <code>~/.kube/config</code>가 자동으로 감지됩니다.",
    "install.step2.title": "원하는 모드로 실행",
    "install.step2.desc": "<code>k13d</code> 터미널 TUI, <code>k13d --web --auth-mode local</code> 웹 콘솔, <code>k13d --mcp</code> MCP 서버.",
    "install.step3.title": "에이전트 연결",
    "install.step3.desc": "Claude Code나 Codex의 MCP 설정에 k13d를 등록하면 정책 게이트와 승인 인박스가 바로 적용됩니다.",
    "closing.title": "AI에게 클러스터를 맡기되, 통제는 사람에게",
    "closing.sub": "k13d를 설치하고 승인 게이트부터 켜보세요.",
    "footer.desc": "AI 에이전트를 위한 안전한 Kubernetes 운영 콘솔. MIT License.",
    "footer.project": "프로젝트", "footer.releases": "릴리스"
  },
  en: {
    "nav.features": "Features", "nav.download": "Download", "nav.install": "Install", "nav.demo": "Demo", "nav.docs": "Docs",
    "hero.badge": "Open source · MIT",
    "hero.title": "The <span class=\"hl\">safe Kubernetes</span> operations console for AI agents",
    "hero.meta": "MIT License · Single binary · macOS / Linux / Windows",
    "hero.sub": "Whichever AI you use, every change to your cluster goes through k13d's approval gate.",
    "hero.download": "Download", "hero.demo": "Live Demo", "hero.github": "View on GitHub", "hero.copy": "Copy", "hero.copied": "Copied ✓",
    "preview.title": "Today's Cluster", "preview.anomalies": "Anomalies", "preview.pending": "Pending approvals",
    "preview.approvalBadge": "Approval pending",
    "preview.reason": "Evidence: 3 payments-api pods in CrashLoopBackOff, 18% error rate since the last deploy",
    "preview.approve": "Approve", "preview.reject": "Reject",
    "preview.approved": "Running… verified ✓", "preview.rejected": "Rejected — reason sent to the agent",
    "preview.timeline": "Recent AI actions", "preview.topology": "Topology",
    "preview.side.resources": "Resources", "preview.side.topology": "Topology", "preview.side.policy": "Policy", "preview.side.audit": "Audit log",
    "preview.t1": "Fetched logs", "preview.t2": "Analyzed events", "preview.t3": "Proposed restart", "preview.t3sub": "Awaiting approval",
    "preview.t3done": "Restart approved & verified",
    "features.title": "Core features", "features.sub": "Three safeguards for when AI changes your cluster",
    "features.gate.title": "Approval Gate",
    "features.gate.body": "Change requests from AI agents pass a policy check first; risky operations run only after a human approves them.",
    "features.verify.title": "Verification Loop",
    "features.verify.body": "After approval, k13d verifies the result automatically and suggests a rollback path when something fails.",
    "features.audit.title": "Audit Log",
    "features.audit.body": "Every action is recorded: which agent, on what evidence, approved by whom, and what it did.",
    "download.heading": "Download only what you need",
    "download.sub": "One core for policy, approvals, and audit — packaged for your workflow. Choose the full single binary for Web + TUI, or the Trivy bundle for built-in security scans.",
    "download.latest": "Latest version", "download.allReleases": "All releases",
    "download.loading": "Loading release information…",
    "download.failed": "Could not load release information. Download directly from the GitHub releases page.",
    "download.col.os": "OS", "download.col.arch": "Arch",
    "download.col.file": "File", "download.col.size": "Size", "download.col.get": "Get",
    "download.myOs": "Your OS",
    "download.getBtn": "Download",
    "dl.rec": "Recommended",
    "dl.full.desc": "Full single binary with embedded Web UI assets. Run CLI, TUI, Web, and MCP from one file.",
    "dl.full.for": "<b>Best for</b> · Getting started, teams using the Web console",
    "dl.full.cta": "Download Full",
    "dl.trivy.desc": "Full build bundled with Trivy vulnerability scanner for instant image security audits, even offline.",
    "dl.trivy.for": "<b>Best for</b> · Security-focused teams, air-gapped clusters",
    "dl.trivy.cta": "Download with Trivy",
    "dl.plugin.desc": "Native kubectl plugin. Invoke seamlessly as <code>kubectl k13d</code> in your existing workflow.",
    "dl.plugin.for": "<b>Best for</b> · krew plugin users and terminal workflows",
    "dl.plugin.cta": "Download Plugin",
    "dl.docker.desc": "Deploy the shared Web console in a container or cluster so your whole team shares one Approval Inbox.",
    "dl.docker.for": "<b>Best for</b> · Platform teams, in-cluster sharing (Beta)",
    "dl.docker.cta": "Run in Container",
    "dl.foot.checksums": "Verify Checksums (SHA-256)",
    "dl.foot.notes": "Release Notes",
    "dl.foot.all": "View all releases",
    "dl.foot.note": "Linked live to the latest GitHub Releases assets",
    "install.heading": "Install in one line",
    "install.sub": "Pick the method that fits your setup. Every package runs the same policy gate and audit core.",
    "install.tab.krew": "kubectl plugin",
    "install.tab.docker": "Shared Web mode",
    "install.curl.desc": "Auto-detects OS & architecture, downloads the latest release, and verifies SHA-256 checksums. Add <code>K13D_WITH_TRIVY=1</code> for the Trivy bundle.",
    "install.curl.comment": "# With Trivy: curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | K13D_WITH_TRIVY=1 sh",
    "install.brew.desc": "Install via Homebrew tap and manage updates with <code>brew upgrade</code>.",
    "install.krew.desc": "Install as a kubectl plugin and launch it directly with <code>kubectl k13d</code>.",
    "install.docker.desc": "Launch the Web console in a container for team access. See Helm charts for in-cluster deployments.",
    "install.step1.title": "Verify install & kubeconfig",
    "install.step1.desc": "Run <code>k13d --version</code> to verify. Your existing <code>~/.kube/config</code> is auto-detected.",
    "install.step2.title": "Launch your mode",
    "install.step2.desc": "<code>k13d</code> for TUI, <code>k13d --web --auth-mode local</code> for Web UI, <code>k13d --mcp</code> for MCP server.",
    "install.step3.title": "Connect your agent",
    "install.step3.desc": "Register k13d in Claude Code or Codex MCP settings to enforce Policy Gate and Approval Inbox immediately.",
    "closing.title": "Let AI run the cluster. Keep humans in control.",
    "closing.sub": "Install k13d and turn on the approval gate first.",
    "footer.desc": "The safe Kubernetes operations console for AI agents. MIT License.",
    "footer.project": "Project", "footer.releases": "Releases"
  }
};

let lang = localStorage.getItem("k13d_site_lang")
  || ((navigator.language || "en").toLowerCase().startsWith("ko") ? "ko" : "en");
if (!I18N[lang]) lang = "en";

function t(key) { return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key; }

function applyLang(next) {
  lang = next;
  localStorage.setItem("k13d_site_lang", lang);
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    el.innerHTML = t(el.getAttribute("data-i18n-html"));
  });
  document.getElementById("lang-ko").classList.toggle("active", lang === "ko");
  document.getElementById("lang-en").classList.toggle("active", lang === "en");
  renderAssets();
}
document.getElementById("lang-ko").addEventListener("click", () => applyLang("ko"));
document.getElementById("lang-en").addEventListener("click", () => applyLang("en"));

/* ---------- 복사 버튼 (히어로 + 설치 탭 공통) ---------- */
function copyWithFeedback(btn, text) {
  const done = () => {
    btn.textContent = t("hero.copied");
    btn.classList.add("done");
    setTimeout(() => {
      btn.textContent = t("hero.copy");
      btn.classList.remove("done");
    }, 1600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}

function fallbackCopy(text, onDone) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); } catch (_) {}
  document.body.removeChild(ta);
  onDone();
}

const heroCopyBtn = document.getElementById("copy-curl");
if (heroCopyBtn) {
  heroCopyBtn.addEventListener("click", () => {
    copyWithFeedback(heroCopyBtn, document.getElementById("curl-cmd").textContent.trim());
  });
}

document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.addEventListener("click", () => {
    copyWithFeedback(btn, btn.getAttribute("data-copy"));
  });
});

/* ---------- 승인 데모 ---------- */
let demoDone = false;
function finishDemo(approved) {
  if (demoDone) return;
  demoDone = true;
  const status = document.getElementById("approval-status");
  status.textContent = approved ? t("preview.approved") : t("preview.rejected");
  status.style.color = approved ? "var(--ok)" : "var(--danger)";
  document.getElementById("pending-count").textContent = "0";
  document.getElementById("sidebar-pending").textContent = "0";
  if (approved) {
    const items = document.querySelectorAll("#timeline li");
    const last = items[items.length - 1];
    last.querySelector(".dot").className = "dot ok";
    last.querySelector("small").textContent = t("preview.t3done");
    last.querySelector("small").removeAttribute("data-i18n");
  }
}
document.getElementById("approve-btn").addEventListener("click", () => finishDemo(true));
document.getElementById("reject-btn").addEventListener("click", () => finishDemo(false));

/* ---------- 설치 탭 ---------- */
function activateInstallTab(key) {
  document.querySelectorAll(".tab").forEach((tab) => {
    const on = tab.getAttribute("data-tab") === key;
    tab.classList.toggle("active", on);
    tab.setAttribute("aria-selected", on ? "true" : "false");
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.hidden = panel.getAttribute("data-panel") !== key;
  });
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => activateInstallTab(tab.getAttribute("data-tab")));
});

document.querySelectorAll("[data-jump-tab]").forEach((link) => {
  link.addEventListener("click", () => {
    activateInstallTab(link.getAttribute("data-jump-tab"));
  });
});

/* ---------- 다운로드: GitHub Releases API ---------- */
const RELEASE_API = "https://api.github.com/repos/cloudbro-kube-ai/k13d/releases/latest";
const RELEASE_PAGE = "https://github.com/cloudbro-kube-ai/k13d/releases/latest";
let releaseAssets = null;
let releaseTag = null;
let releaseHtmlUrl = RELEASE_PAGE;

function detectOs() {
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|Android/i.test(ua)) return null;
  const p = ((navigator.userAgentData && navigator.userAgentData.platform)
    || navigator.platform || ua).toLowerCase();
  if (p.includes("mac")) return "darwin";
  if (p.includes("win")) return "windows";
  if (p.includes("linux")) return "linux";
  return null;
}

let myOs = detectOs();
let myArch = /arm64|aarch64/i.test(navigator.userAgent || "") ? "arm64" : null;

if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
  navigator.userAgentData.getHighEntropyValues(["architecture", "bitness"]).then((v) => {
    if (v.architecture === "arm") myArch = "arm64";
    else if (v.architecture === "x86" && v.bitness === "64") myArch = "amd64";
    if (releaseAssets) renderAssets();
  }).catch(() => {});
}

function parseAsset(asset) {
  const name = asset.name;
  if (name === "checksums.txt") {
    return { kind: "checksums", os: "—", arch: "—", name, size: asset.size, url: asset.browser_download_url };
  }
  const m = name.match(/^(k13d(?:-with-trivy|-plugin)?)_v[^_]+_(darwin|linux|windows)_(amd64|arm64)\.(tar\.gz|zip)$/);
  if (!m) return null;
  const kind = m[1] === "k13d" ? "full" : m[1] === "k13d-with-trivy" ? "trivy" : "plugin";
  return { kind, os: m[2], arch: m[3], name, size: asset.size, url: asset.browser_download_url };
}

function fmtSize(bytes) {
  if (!bytes && bytes !== 0) return "—";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

const OS_ORDER = { darwin: 0, linux: 1, windows: 2 };
const ARCH_ORDER = { arm64: 0, amd64: 1 };
const OS_LABEL = { darwin: "macOS", linux: "Linux", windows: "Windows" };

function pickForMyOs(kind) {
  if (!releaseAssets) return null;
  return releaseAssets.find((a) => a.kind === kind && a.os === myOs && myArch && a.arch === myArch)
    || releaseAssets.find((a) => a.kind === kind && a.os === myOs && a.arch === "arm64")
    || releaseAssets.find((a) => a.kind === kind && a.os === myOs)
    || null;
}

function renderAssets() {
  const status = document.getElementById("download-status");
  const table = document.getElementById("asset-table");
  const rows = document.getElementById("asset-rows");
  if (!releaseAssets) return;

  status.hidden = true;
  table.hidden = false;
  document.getElementById("release-tag").textContent = releaseTag || "—";

  // Update 4-card direct download links
  const fullMine = pickForMyOs("full");
  const trivyMine = pickForMyOs("trivy");
  const pluginMine = pickForMyOs("plugin");

  const fullBtn = document.getElementById("dl-btn-full");
  if (fullBtn) fullBtn.href = fullMine ? fullMine.url : releaseHtmlUrl;
  const trivyBtn = document.getElementById("dl-btn-trivy");
  if (trivyBtn) trivyBtn.href = trivyMine ? trivyMine.url : releaseHtmlUrl;
  const pluginBtn = document.getElementById("dl-btn-plugin");
  if (pluginBtn && pluginMine) {
    pluginBtn.href = pluginMine.url;
    pluginBtn.removeAttribute("data-jump-tab");
  }

  // Update checksums & release notes links
  const checksumAsset = releaseAssets.find((a) => a.kind === "checksums");
  const checksumsLink = document.getElementById("checksums-link");
  if (checksumsLink) checksumsLink.href = checksumAsset ? checksumAsset.url : releaseHtmlUrl;
  const notesLink = document.getElementById("notes-link");
  if (notesLink) notesLink.href = releaseHtmlUrl;

  // Render clean 5-column OS/Arch table for full binaries (matching mockup)
  const fullAssets = releaseAssets
    .filter((a) => a.kind === "full")
    .sort((a, b) =>
      ((OS_ORDER[a.os] ?? 9) - (OS_ORDER[b.os] ?? 9))
      || ((ARCH_ORDER[a.arch] ?? 9) - (ARCH_ORDER[b.arch] ?? 9)));

  rows.innerHTML = "";
  for (const a of fullAssets) {
    const row = document.createElement("div");
    const isMine = a.os === myOs && (!myArch || a.arch === myArch);
    row.className = "os-row" + (isMine ? " is-mine" : "");
    row.setAttribute("role", "row");
    row.innerHTML =
      `<span class="os">${OS_LABEL[a.os] || a.os} <span class="mine">${t("download.myOs")}</span></span>` +
      `<span class="arch">${a.arch}</span>` +
      `<span class="file" title="${a.name}">${a.name}</span>` +
      `<span class="size">${fmtSize(a.size)}</span>` +
      `<a class="get" href="${a.url}">${t("download.getBtn")}</a>`;
    rows.appendChild(row);
  }

  // Hero primary download button
  const hero = document.getElementById("hero-download");
  if (fullMine) {
    hero.href = fullMine.url;
    document.getElementById("hero-download-meta").textContent =
      `${releaseTag} · ${OS_LABEL[fullMine.os]} ${fullMine.arch} · ${fmtSize(fullMine.size)}`;
  } else {
    hero.href = releaseHtmlUrl;
    document.getElementById("hero-download-meta").textContent = releaseTag || "";
  }
}

async function loadRelease() {
  const status = document.getElementById("download-status");
  try {
    const res = await fetch(RELEASE_API, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    releaseTag = data.tag_name;
    releaseHtmlUrl = data.html_url || RELEASE_PAGE;
    document.getElementById("release-link").href = releaseHtmlUrl;
    releaseAssets = (data.assets || []).map(parseAsset).filter(Boolean);
    if (!releaseAssets.length) throw new Error("no assets");
    renderAssets();
  } catch (_) {
    status.hidden = false;
    status.textContent = t("download.failed");
    document.getElementById("hero-download").href = RELEASE_PAGE;
  }
}

applyLang(lang);
loadRelease();
