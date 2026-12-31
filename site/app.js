"use strict";

/* ---------- i18n ---------- */
const I18N = {
  ko: {
    "nav.features": "기능", "nav.download": "다운로드", "nav.docs": "문서",
    "hero.badge": "오픈소스 · MIT",
    "hero.title": "AI 에이전트를 위한 <span class=\"hl\">안전한 Kubernetes</span> 운영 콘솔",
    "hero.meta": "MIT 라이선스 · 단일 바이너리 · macOS / Linux / Windows",
    "hero.sub": "어떤 AI를 쓰든, 클러스터를 바꾸는 모든 행동은 k13d의 승인 게이트를 거칩니다.",
    "hero.download": "다운로드", "hero.github": "GitHub에서 보기", "hero.copy": "복사", "hero.copied": "복사됨",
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
    "download.title": "다운로드", "download.latest": "최신 버전", "download.allReleases": "모든 릴리스",
    "download.loading": "릴리스 정보를 불러오는 중…",
    "download.failed": "릴리스 정보를 불러오지 못했습니다. GitHub 릴리스 페이지에서 직접 다운로드하세요.",
    "download.col.kind": "종류", "download.col.arch": "아키텍처",
    "download.col.file": "파일", "download.col.size": "크기",
    "download.kind.full": "k13d (풀 버전)", "download.kind.trivy": "k13d + Trivy 보안 스캔",
    "download.kind.plugin": "kubectl 플러그인", "download.kind.checksums": "체크섬",
    "download.myOs": "내 OS",
    "install.title": "설치",
    "closing.title": "AI에게 클러스터를 맡기되, 통제는 사람에게",
    "closing.sub": "k13d를 설치하고 승인 게이트부터 켜보세요.",
    "footer.desc": "AI 에이전트를 위한 안전한 Kubernetes 운영 콘솔. MIT License.",
    "footer.project": "프로젝트", "footer.releases": "릴리스"
  },
  en: {
    "nav.features": "Features", "nav.download": "Download", "nav.docs": "Docs",
    "hero.badge": "Open source · MIT",
    "hero.title": "The <span class=\"hl\">safe Kubernetes</span> operations console for AI agents",
    "hero.meta": "MIT License · Single binary · macOS / Linux / Windows",
    "hero.sub": "Whichever AI you use, every change to your cluster goes through k13d's approval gate.",
    "hero.download": "Download", "hero.github": "View on GitHub", "hero.copy": "Copy", "hero.copied": "Copied",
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
    "download.title": "Download", "download.latest": "Latest version", "download.allReleases": "All releases",
    "download.loading": "Loading release information…",
    "download.failed": "Could not load release information. Download directly from the GitHub releases page.",
    "download.col.kind": "Package", "download.col.arch": "Arch",
    "download.col.file": "File", "download.col.size": "Size",
    "download.kind.full": "k13d (full)", "download.kind.trivy": "k13d + Trivy scan",
    "download.kind.plugin": "kubectl plugin", "download.kind.checksums": "Checksums",
    "download.myOs": "Your OS",
    "install.title": "Install",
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
  renderAssets(); // 종류 라벨·내 OS 배지 등 동적 문구 갱신
}
document.getElementById("lang-ko").addEventListener("click", () => applyLang("ko"));
document.getElementById("lang-en").addEventListener("click", () => applyLang("en"));

/* ---------- curl 복사 ---------- */
document.getElementById("copy-curl").addEventListener("click", async (e) => {
  try {
    await navigator.clipboard.writeText(document.getElementById("curl-cmd").textContent.trim());
    e.target.textContent = t("hero.copied");
    setTimeout(() => { e.target.textContent = t("hero.copy"); }, 1500);
  } catch (_) { /* 클립보드 불가 환경에서는 무시 */ }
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
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === tab));
    document.querySelectorAll(".tab-panel").forEach((p) => {
      p.hidden = p.getAttribute("data-panel") !== tab.getAttribute("data-tab");
    });
  });
});

/* ---------- 다운로드: GitHub Releases API ---------- */
const RELEASE_API = "https://api.github.com/repos/cloudbro-kube-ai/k13d/releases/latest";
const RELEASE_PAGE = "https://github.com/cloudbro-kube-ai/k13d/releases/latest";
let releaseAssets = null; // 파싱된 자산 목록
let releaseTag = null;

function detectOs() {
  const p = ((navigator.userAgentData && navigator.userAgentData.platform)
    || navigator.platform || navigator.userAgent || "").toLowerCase();
  if (p.includes("mac")) return "darwin";
  if (p.includes("win")) return "windows";
  if (p.includes("linux")) return "linux";
  return null;
}
function detectArch() {
  const ua = (navigator.userAgent || "").toLowerCase();
  if (ua.includes("arm64") || ua.includes("aarch64")) return "arm64";
  return "amd64"; // 브라우저에서 정확히 알 수 없어 기본값, 표에서 다른 아키텍처 선택 가능
}
const myOs = detectOs();
const myArch = detectArch();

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

const KIND_ORDER = { full: 0, trivy: 1, plugin: 2, checksums: 3 };
const OS_LABEL = { darwin: "macOS", linux: "Linux", windows: "Windows" };

function renderAssets() {
  const status = document.getElementById("download-status");
  const table = document.getElementById("asset-table");
  const rows = document.getElementById("asset-rows");
  if (!releaseAssets) return; // 아직 로딩 중/실패 상태 문구는 loadRelease가 관리
  status.hidden = true;
  table.hidden = false;
  document.getElementById("release-tag").textContent = releaseTag || "—";
  rows.innerHTML = "";
  const sorted = [...releaseAssets].sort((a, b) =>
    (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) || a.os.localeCompare(b.os) || a.arch.localeCompare(b.arch));
  for (const a of sorted) {
    const tr = document.createElement("tr");
    if (a.os === myOs && a.arch === myArch && a.kind === "full") tr.className = "my-os";
    const badge = tr.className ? ` <span class="my-os-badge">${t("download.myOs")}</span>` : "";
    tr.innerHTML =
      `<td>${t("download.kind." + a.kind)}${badge}</td>` +
      `<td>${OS_LABEL[a.os] || a.os}</td><td>${a.arch}</td>` +
      `<td><a href="${a.url}">${a.name}</a></td><td>${fmtSize(a.size)}</td>`;
    rows.appendChild(tr);
  }
  // 히어로 버튼: 내 OS/아키텍처 풀 버전으로 연결
  const hero = document.getElementById("hero-download");
  const mine = releaseAssets.find((a) => a.kind === "full" && a.os === myOs && a.arch === myArch)
    || releaseAssets.find((a) => a.kind === "full" && a.os === myOs);
  if (mine) {
    hero.href = mine.url;
    document.getElementById("hero-download-meta").textContent =
      `${releaseTag} · ${OS_LABEL[mine.os]} ${mine.arch} · ${fmtSize(mine.size)}`;
  } else {
    hero.href = RELEASE_PAGE;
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
    document.getElementById("release-link").href = data.html_url || RELEASE_PAGE;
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
