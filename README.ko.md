<h1 align="center">k13d</h1>

<p align="center">
  <strong>AI 에이전트를 위한 안전한 Kubernetes 운영 콘솔</strong><br>
  어떤 AI를 쓰든, 클러스터를 건드리는 일은 k13d를 거칩니다.
</p>

<p align="center">
  AI 에이전트는 <code>kubectl</code> 명령을 <em>제안</em>하는 데 능합니다. k13d는 그 명령이
  <strong>승인되고, 실행되고, 검증되며, 기록되는 곳</strong>입니다 —<br>
  Web UI, TUI, CLI, MCP 서버를 하나의 단일 바이너리로 제공합니다.
</p>

<p align="center">
  <code><b>k</b>ubeaidashboar<b>d</b></code> = <code><b>k</b></code> + <code>13글자</code> + <code><b>d</b></code> = <code><b>k13d</b></code>
</p>

<p align="center">
  <a href="https://github.com/cloudbro-kube-ai/k13d/releases"><img src="https://img.shields.io/github/v/release/cloudbro-kube-ai/k13d?style=flat-square&color=blue" alt="Release"></a>
  <img src="https://img.shields.io/badge/Go-1.25+-00ADD8?style=flat-square&logo=go" alt="Go">
  <img src="https://img.shields.io/badge/Kubernetes-1.29+-326CE5?style=flat-square&logo=kubernetes" alt="K8s">
  <img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="License">
  <img src="https://img.shields.io/badge/AI-OpenAI%20·%20Ollama%20·%20Anthropic%20·%20Gemini%20·%20Solar%20·%20Bedrock-orange?style=flat-square" alt="AI">
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>한국어</strong>
</p>

<p align="center">
  <a href="https://cloudbro-kube-ai.github.io/"><strong>웹사이트</strong></a> ·
  <a href="https://cloudbro-kube-ai.github.io/demo.html"><strong>라이브 데모</strong></a> ·
  <a href="https://cloudbro-kube-ai.github.io/k13d/"><strong>공식 문서</strong></a> ·
  <a href="https://github.com/cloudbro-kube-ai/k13d/releases"><strong>다운로드</strong></a> ·
  <a href="docs-site/docs/user-guide/web.md"><strong>Web UI 가이드</strong></a> ·
  <a href="docs-site/docs/user-guide/tui.md"><strong>TUI 가이드</strong></a> ·
  <a href="docs-site/docs/ko/index.md"><strong>한국어 문서</strong></a>
</p>

---

## 왜 k13d인가요?

"AI와 채팅하며 kubectl 실행하기"는 이제 기본입니다. 정말 어려운 부분은 에이전트에게
**클러스터 권한을 통째로 넘기지 않으면서** 실제 클러스터를 다루게 하는 것입니다:

- **승인 게이트 (Approval Gate)** — AI가 제안한 변경 작업은 반드시 사용자의 명시적 승인을 기다립니다. 읽기 전용 조회는 원할 때만 자동 승인하도록 설정할 수 있으며, 쓰기·셸 접근·MCP 도구는 옵트인 방식이고, 지원되지 않는 대화형 명령(`kubectl edit`, `exec -it`, `port-forward`)은 대기열에 넣지 않고 즉시 차단합니다.
- **감사 로그 (Audit Trail)** — 어떤 에이전트/모델이 무엇을 실행했고, 누가 승인했으며, 결과가 어떠했는지 모든 AI 동작이 기록됩니다.
- **검증 루프 (Verify Loop)** — 변경 실행 후 롤아웃 및 헬스 상태를 확인하여 "실행했다"를 넘어 "정상 동작을 확인했다"까지 이어집니다 *(v2.0 확장 예정)*.
- **정책 게이트 (Policy Gate)** — 네임스페이스·리소스·동작 단위의 `ALLOW` / `ASK` / `DENY` 규칙으로 제어하며, 프로덕션 컨텍스트는 더 엄격하게 보호합니다 *(v1.3 확장)*.

사용 중인 에이전트를 그대로 연결하세요: Claude Code, Cursor, Codex 등 외부 에이전트를 **MCP**로 붙이거나, OpenAI, Anthropic, Gemini, Upstage Solar, AWS Bedrock 또는 로컬 Ollama 모델을 내장 어시스턴트로 사용할 수 있습니다. k13d는 단일 바이너리로 로컬에서 실행되므로 kubeconfig와 클러스터 데이터는 로컬 머신을 떠나지 않습니다.

> [!WARNING]
> **현재 지원 상태**
> k13d는 현재 **TUI**와 **Web UI**의 **로컬 단일 바이너리 실행**을 공식 지원 및 권장합니다.
> **Docker, Docker Compose, Kubernetes, Helm 등 컨테이너/인클러스터 배포 경로는 아직 Beta/준비 단계이며 공식 지원되지 않습니다.**
> 현재 엔드유저용 공식 공개 Docker 이미지 저장소도 제공되지 않으므로, 배포 관련 문서는 로드맵/참고 자료로만 활용해 주세요.

## Web UI

### 오늘의 클러스터 (홈)

<p align="center">
  <img src="docs-site/docs/images/webui-full-screen.png" alt="Web UI — 오늘의 클러스터 홈" width="100%">
</p>

### 개편된 주요 화면

| 화면 | 미리보기 |
| --- | --- |
| **토폴로지**<br>리소스 관계, 트래픽 흐름, Graph/Tree 뷰 및 실시간 컨텍스트 패널 | <img src="docs-site/docs/images/webui-topology-view-all.png" alt="토폴로지 화면" width="100%"> |
| **승인 대기함 (Approval Inbox)**<br>AI가 제안한 명령, dry-run diff, 근거를 한 화면에서 검토하고 승인/거부 | <img src="docs-site/docs/images/webui-approvals.png" alt="승인 대기함" width="100%"> |
| **인시던트 모드**<br>알림, AI 가설, 관련 리소스, 이벤트, 실시간 로그를 한눈에 모아 트리아지 | <img src="docs-site/docs/images/webui-incident.png" alt="인시던트 모드" width="100%"> |
| **리소스**<br>핵심 Pods / Deployments / Services 탭 + 22+ K8s 리소스 더보기 드롭다운 & 고정 컨텍스트 패널 | <img src="docs-site/docs/images/webui-resources.png" alt="리소스 화면" width="100%"> |
| **정책 게이트**<br>`ALLOW` / `ASK` / `DENY` 도구 승인 규칙과 프로덕션 안전장치 설정 | <img src="docs-site/docs/images/webui-policy.png" alt="정책 게이트" width="100%"> |
| **감사 로그**<br>에이전트 명령, 승인자, 실행 결과를 세션 단위로 묶어 조회 | <img src="docs-site/docs/images/webui-audit.png" alt="감사 로그" width="100%"> |
| **MCP 연결**<br>Claude Code, Cursor, Codex 연동 및 외부 MCP 서버·노출 도구 관리 | <img src="docs-site/docs/images/webui-settings-mcp.png" alt="MCP 연결" width="100%"> |
| **AI 대화**<br>클러스터 맞춤 추천 질문과 승인 게이트가 연동된 전체 화면 AI 어시스턴트 | <img src="docs-site/docs/images/webui-assistant-pannel.png" alt="AI 대화" width="100%"> |
| **설정 (AI 프로바이더 및 테마)**<br>프로바이더별 독립 설정 저장, 기본 모델 전환, 라이트/다크 테마, 인증 상태 | <img src="docs-site/docs/images/webui-settings-llm.png" alt="설정 화면" width="100%"> |
| **로그인**<br>로컬 우선 단일 바이너리 콘솔 로그인 및 클러스터 컨텍스트 선택 | <img src="docs-site/docs/images/webui-login-page.png" alt="로그인 화면" width="100%"> |

## TUI

<p align="center">
  <img src="docs-site/docs/images/tui_auto_complete.png" alt="TUI 대시보드" width="100%">
</p>

---

## 30초 만에 시작하기

**1. 원클릭 설치** (macOS / Linux — OS·아키텍처 자동 감지 및 SHA-256 검증):

```bash
curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | sh
```

또는 [k13d 웹사이트](https://cloudbro-kube-ai.github.io/) / [GitHub Releases](https://github.com/cloudbro-kube-ai/k13d/releases)에서 의존성 없는 단일 바이너리를 직접 다운로드할 수 있습니다:

```bash
tar xzf k13d_*.tar.gz && chmod +x k13d
```

> macOS에서 보안 경고가 표시되면 `xattr -d com.apple.quarantine ./k13d`를 실행하세요.

**2. 실행하기**

#### TUI 모드 — Vim 탐색 + AI 패널이 결합된 터미널 대시보드

```bash
./k13d
```

풀 기능 터미널 대시보드가 열립니다. `j/k`로 이동하고, `Enter` 또는 `→`로 관련 리소스를 열며, `Ctrl+E`로 AI 패널을 토글하고, `Alt+F`로 AI 패널을 전체 화면으로 임시 확장할 수 있습니다. AI 패널이 열린 상태에서 선택한 행에 `Enter`를 누르면 해당 리소스가 AI 컨텍스트로 첨부됩니다.

#### Web UI 모드 — 브라우저 대시보드 (로컬 / 데스크톱)

```bash
./k13d --web --auth-mode local
# http://localhost:8080 접속 — 사용자: admin / 비밀번호: 터미널에 출력됨
```

Web UI는 작은 화면에도 반응형으로 동작하며, stale-first 방식으로 최근 조회한 데이터를 먼저 표시한 뒤 백그라운드에서 최신 상태를 갱신합니다.

**`--auth-mode local`**은 인메모리 기반의 간편한 아이디/비밀번호 인증을 사용하므로 로컬 개발 및 데스크톱 환경에 적합합니다. 별도의 Kubernetes 토큰이나 외부 인증 프로바이더 없이 바로 로그인할 수 있습니다.

> `--admin-user`와 `--admin-password`를 지정하지 않으면 기본 사용자명은 `admin`이며, 시작 시 **안전한 랜덤 비밀번호가 자동 생성**되어 터미널에 출력됩니다. `K13D_USERNAME`, `K13D_PASSWORD` 환경변수로도 지정할 수 있습니다.

#### CLI REPL 모드 — 대화형 셸

```bash
./k13d --cli
```

전체 TUI나 Web UI 없이 AI의 도움을 받아 Kubernetes 리소스를 빠르게 조회·관리할 수 있는 대화형 명령줄 REPL을 엽니다.

#### 동시 실행 — Web UI + TUI 함께 사용하기

```bash
./k13d --web --auth-mode local &   # 백그라운드에서 Web UI 실행
./k13d                            # 포그라운드에서 TUI 실행
```

Web UI를 백그라운드로 띄운 뒤 TUI를 동시에 실행할 수 있으며, 두 모드 모두 동일한 kubeconfig를 공유합니다.

CLI REPL 모드도 함께 실행할 수 있습니다:

```bash
./k13d --web --auth-mode local &   # 백그라운드에서 Web UI 실행
./k13d --cli                       # 포그라운드에서 CLI REPL 실행
```

#### 인증 모드

| 모드        | 플래그              | 상태 / 용도                                                     |
| ----------- | ------------------- | --------------------------------------------------------------- |
| **Local**   | `--auth-mode local` | 공식 지원. 로컬 데스크톱 Web UI 사용에 권장                     |
| **Token**   | `--auth-mode token` | Preview 전용. 배포 환경용 경로는 아직 공식 지원되지 않음        |
| **LDAP**    | `--auth-mode ldap`  | Preview 전용. 프로바이더 연동 일부 미완성                       |
| **OIDC**    | `--auth-mode oidc`  | Preview 전용. 프로바이더 연동 일부 미완성                       |
| **No Auth** | `--no-auth`         | 개발/테스트 전용 (권장하지 않음)                                |

`--auth-mode ldap`과 `--auth-mode oidc`로 해당 로그인 경로를 선택할 수 있으나, 현재 기본 바이너리는 모든 LDAP/OIDC 세부 필드를 전용 CLI 플래그로 노출하지 않으며 Web UI 인증 설정 화면은 현재 런타임 상태 표시용으로 동작합니다.

지금 k13d를 사용해 보신다면 아래 경로를 권장합니다:

- 기존 kubeconfig로 바로 실행하는 로컬 **TUI**
- `./k13d --web --auth-mode local` 기반의 로컬 **Web UI**
- 공식 문서: [cloudbro-kube-ai.github.io/k13d](https://cloudbro-kube-ai.github.io/k13d/)

#### 주요 CLI 플래그

| 플래그                  | 설명                                                       |
| ----------------------- | ---------------------------------------------------------- |
| `--web`                 | Web UI 서버 시작 (기본 포트 8080)                          |
| `--tui`                 | TUI 모드 명시적 시작 (`--web` 미지정 시 기본값)            |
| `--cli`                 | CLI REPL 모드 시작 (대화형 셸)                             |
| `--mcp`                 | MCP 서버 모드 시작 (stdio 전송)                            |
| `--port <N>`            | Web UI 커스텀 포트 지정                                    |
| `--config <path>`       | 기본 경로 외 별도 `config.yaml` 파일 경로 지정             |
| `--auth-mode <mode>`    | 인증 모드: `local`, `token`, `ldap`, `oidc`                |
| `--admin-user <name>`   | 로컬 인증 관리자 이름 (환경변수: `K13D_USERNAME`)          |
| `--admin-password <pw>` | 로컬 인증 관리자 비밀번호 (환경변수: `K13D_PASSWORD`)      |
| `--no-auth`             | 인증 비활성화 (개발 전용)                                  |
| `-n <namespace>`        | 특정 네임스페이스에서 시작                                 |
| `-A`                    | 전체 네임스페이스로 시작                                   |
| `--version`             | 버전 정보 출력                                             |
| `--completion <shell>`  | 셸 자동완성 스크립트 생성 (`bash`, `zsh`, `fish`)          |
| `--storage-info`        | 스토리지 설정 및 데이터 경로 출력                          |
| `--db-path <path>`      | 커스텀 SQLite 데이터베이스 경로 지정                       |
| `--no-db`               | 데이터베이스 영구 저장 비활성화                            |
| `--experimental`        | 실험적 기능 활성화 (불안정, 변경 가능)                     |

별도 설정 없이 기존 kubeconfig를 자동으로 감지합니다.

#### 설정 파일 경로

k13d는 기본적으로 OS별 표준 설정 디렉터리에 `config.yaml`을 저장하며, Web UI·TUI 또는 내부 `Save()`가 처음 성공할 때 파일을 자동 생성합니다.

| 플랫폼  | 기본 설정 파일 경로                              |
| ------- | ------------------------------------------------ |
| Linux   | `${XDG_CONFIG_HOME:-~/.config}/k13d/config.yaml` |
| macOS   | `~/.config/k13d/config.yaml`                     |
| Windows | `%AppData%\k13d\config.yaml`                     |

설정 상세, 모델 프로필, 스토리지 경로, 예제 `config.yaml`은 공식 문서를 참고하세요:

- [공식 문서 (GitHub Pages)](https://cloudbro-kube-ai.github.io/k13d/)
- [설치 가이드](docs-site/docs/getting-started/installation.md)
- [설정 가이드](docs-site/docs/getting-started/configuration.md)
- [Web UI 가이드](docs-site/docs/user-guide/web.md)
- [TUI 가이드](docs-site/docs/user-guide/tui.md)
- [MCP 연동 가이드](docs-site/docs/concepts/mcp-integration.md)
- [한국어 문서 인덱스](docs-site/docs/ko/index.md)

---

## 주요 기능

### Core — 일상 운영을 위한 핵심 콘솔

- **오늘의 클러스터 (홈)** — 가장 먼저 확인해야 할 항목을 보여주는 2단 대시보드:
  가중 평균 기반 **클러스터 건강 점수**(노드 Ready 40% · 정상 파드 30%, 완료된 `Succeeded` Job/CronJob 파드 정상 포함 · 정상 디플로이먼트 30%)와 **마우스 호버 산출 근거 팝오버**, **클릭 시 우측 컨텍스트 패널 감점 원인 상세 보기**, 승인 대기, 이상 징후, 최근 AI 활동을 한눈에 제공
- **명령 팔레트 (`Cmd+K` / `Ctrl+K`)** — 키보드 입력만으로 원하는 화면, 리소스, 액션으로 즉시 이동
- **승인 대기함 (Approval Inbox)** — AI 도구 호출 및 접근 요청의 실행 명령, 근거, 정책 판정, 복구 가이드를 확인하고 승인/거절
- **인시던트 모드** — Warning 이벤트, 비정상 워크로드, 관련 리소스, 실시간 파드 로그를 한 화면에서 트리아지
- **정책 게이트 (Policy Gate)** — 읽기 전용·쓰기·위험·미분류 명령별 `ALLOW` / `ASK` / `DENY` 실시간 정책 제어, 승인 타임아웃 및 차단 정규식 설정
- **감사 로그 (Audit Log)** — 모든 AI 도구 호출, 승인자, 실행 결과를 세션 단위로 추적
- **리소스** — 핵심 `Pods` / `Deployments` / `Services` 탭과 22종 이상의 Kubernetes 리소스·CRD를 묶은 **더보기** 드롭다운, 그리고 우측 고정 **컨텍스트 패널**(상태, 이벤트, 실시간 로그, 터미널, 포트포워딩)
- **토폴로지** — 리소스 관계와 트래픽 흐름을 시각화하는 **Graph / Tree 뷰**, 전체 화면 모드, 실시간 컨텍스트 패널
- **전체 화면 AI 대화** — 크래시 원인 진단, 클러스터 상태 기반 추천 질문, 사용자 승인을 거친 안전한 `kubectl` 실행 ([AI 설정](#ai-설정-선택-사항) 참고)
- **MCP 연결** — 외부 MCP 서버/프로필 관리 및 stdio 기반 MCP 서버 모드(`--mcp`)로 외부 에이전트에 클러스터 도구 노출
- **프로바이더별 독립 AI 설정** — AI 프로바이더마다 API 키·엔드포인트·기본 모델을 독립 저장(`config.yaml`의 `llm_providers`)하고, 키 오염 없이 원클릭으로 실제 사용 모델 전환
- **Helm 및 GitOps 상태** — 릴리스 관리·롤백과 ArgoCD / Flux 애플리케이션 동기화 상태 확인
- **멀티 클러스터 · 한/영 전환 · 테마** — kubeconfig 컨텍스트 전환, **설정 > 화면**에서 즉시 전환되는 한국어/English 전체 UI 및 AI 응답 언어, 라이트/다크 테마, 프로덕션 컨텍스트 경고 배지 지원

### TUI — 터미널에서도 동일한 운영 콘솔

- **Vim 스타일 탐색** — `j/k`, `g/G`, `/` 필터, `:` 명령, 별칭(alias), 플러그인, 핫키
- **AI 패널** — `Tab`으로 채팅하며, 모든 변경 명령은 동일하게 승인 게이트를 통과
- **클러스터 브리핑** — 0–100점 건강 점수와 자연어 클러스터 요약
- **노드 인사이트** — Control-Plane / Worker 역할과 CPU, 메모리, GPU 사용량 표시
- **다국어 지원 (i18n)** — 한국어, 영어, 중국어, 일본어

### 실험적 기능 (Experimental)

바이너리에 포함되어 있으며(일부는 `--experimental` 플래그 필요) 최선 노력(best-effort) 기준으로 유지됩니다. k13d가 안전한 운영 핵심 기능에 집중함에 따라 위치가 이동되거나 변경·제거될 수 있습니다:

- 리포트 및 FinOps 비용 추정, 과거 메트릭 이력 (SQLite, 7일 보관)
- 보안 스캔(Trivy), 워크로드 SecurityContext 점검, RBAC 뷰어, 네트워크 정책 맵, Validate 뷰, XRay 탐색기, 리소스 Diff
- 자동 복구(Auto-healing) 규칙, 알림(Slack / Discord / Teams / Email), 리소스 템플릿
- Velero 백업 관리, 접근 요청, Applications 뷰, 이벤트 타임라인
- GitHub 이슈 자동화 (아래 참고)

### 로드맵

- **v1.2 (현재)** — 차분하고 직관적인 콘솔 UI 개편: 건강 점수 근거 팝오버/상세 패널이 통합된 오늘의 클러스터 홈, 홈·리소스·토폴로지 고정 컨텍스트 패널, 승인 대기함, 인시던트 모드, 정책 게이트, 감사 로그, MCP 연결, 전체 화면 AI 대화, 프로바이더별 독립 AI 설정, 명령 팔레트, Graph/Tree 토폴로지
- **v1.3 (게이트웨이)** — MCP 일급 시민화, Git 관리형 `k13d-policy.yaml` 정책 엔진 확장, dry-run diff 미리보기, 세션 재생(Replay)
- **v2.0 (신뢰 루프)** — 자동 검증 루프(Verify Loop), 인시던트 메모리, 평가 하네스

|                          |  k13d   | k9s | Lens | kubectl |
| ------------------------ | :-----: | :-: | :--: | :-----: |
| 터미널 UI (TUI)          | **Yes** | Yes |  -   |    -    |
| 웹 UI (Web UI)           | **Yes** |  -  | Yes  |    -    |
| CLI REPL                 | **Yes** |  -  |  -   |   Yes   |
| 승인 게이트 기반 AI      | **Yes** |  -  |  -   |    -    |
| 에이전트용 MCP 서버      | **Yes** |  -  |  -   |    -    |
| 단일 바이너리, 무의존성  | **Yes** | Yes |  -   |   Yes   |
| 무료 & 오픈소스          | **Yes** | Yes | 유료 |   Yes   |

---

## AI 설정 (선택 사항)

Web UI의 **설정 > AI 프로바이더**에서 여러 AI 프로바이더를 독립적으로 설정할 수 있습니다(각 프로바이더의 API 키, 엔드포인트, 모델이 `config.yaml`의 `llm_providers` 아래에 분리 저장되며, 원클릭 기본 모델 전환과 비활성 프로바이더 연결 테스트·모델 조회를 지원합니다). 또는 환경변수로 직접 지정할 수도 있습니다:

```bash
# OpenAI
export K13D_LLM_PROVIDER=openai
export K13D_LLM_MODEL=gpt-4o
export K13D_LLM_API_KEY=sk-...
./k13d --web --auth-mode local

# Anthropic
export K13D_LLM_PROVIDER=anthropic
export K13D_LLM_MODEL=claude-sonnet-4-6
export K13D_LLM_ENDPOINT=https://api.anthropic.com
export K13D_LLM_API_KEY=sk-ant-...
./k13d --web --auth-mode local

# Ollama (로컬, 무료, API 키 불필요)
ollama pull gpt-oss:20b && ollama serve
./k13d --web --auth-mode local
# 설정 > AI 프로바이더에서 "ollama" 선택
```

**Ollama** 사용 시 반드시 **tools/function calling**을 지원하는 모델을 선택하세요. 일반 텍스트 생성만 가능한 모델은 연결은 되더라도 k13d의 에이전트형 AI 어시스턴트가 정상 동작하지 않습니다. `gpt-oss:20b`를 권장 기본 모델로 사용합니다.

내장(Embedded) LLM 지원은 제거되었습니다. 로컬/프라이빗 추론이 필요하면 **Ollama**를 사용해 주세요.

모델 프로필, 프로바이더별 예제, 설정 저장 구조에 대한 자세한 문서는 아래를 참고하세요:

- [공식 문서](https://cloudbro-kube-ai.github.io/k13d/)
- [설정 가이드](docs-site/docs/getting-started/configuration.md)
- [모델 설정 및 저장 구조](docs-site/docs/ai-llm/model-settings-storage.md)

### 지원 AI 프로바이더

| 프로바이더        | 주요 모델                              | 특징                                                      |
| ----------------- | -------------------------------------- | --------------------------------------------------------- |
| **OpenAI**        | GPT-4o, GPT-4, o3-mini                 | 가장 안정적인 tool calling 지원                           |
| **Anthropic**     | Claude Sonnet 4.6, Opus 4.6, Haiku 4.5 | 네이티브 Messages API, 뛰어난 추론 성능                   |
| **Google Gemini** | Gemini 2.5, 2.0                        | 멀티모달 지원                                             |
| **Upstage Solar** | Solar Pro2, Solar Pro                  | 품질과 비용의 균형, `reasoning_effort` 옵션 지원          |
| **Azure OpenAI**  | GPT-4, GPT-3.5                         | 엔터프라이즈 Azure 배포 지원                              |
| **AWS Bedrock**   | Claude, Llama, Mistral                 | AWS 호스팅 모델 연동                                      |
| **Ollama**        | GPT-OSS, Qwen, Llama, Mistral          | 로컬 실행, 무료, API 키 불필요 (tools 지원 모델 선택 필수) |

AI 어시스턴트의 주요 동작 원칙:

- 파드 크래시 원인 진단 및 해결책 제안
- 사용자 승인 후 `kubectl` 명령 실행
- 자동 승인을 명시적으로 켜지 않는 한 읽기 전용 `kubectl get`도 `승인 필요` 상태로 유지
- `bash`보다 `kubectl`을 우선하며, 셸 실행은 최후의 수단으로 제한
- `bash` 및 MCP 도구는 `config.yaml`에서 명시적으로 활성화한 경우에만 노출
- `kubectl edit`, `kubectl port-forward`, `kubectl exec -it` 등 대화형 명령은 즉시 차단
- 디플로이먼트 스케일링, 롤아웃 재시작, YAML·이벤트·로그 문맥 분석, MCP 도구 확장 지원

`config.yaml`의 가장 안전한 기본 설정:

```yaml
llm:
  enable_bash_tool: false
  enable_mcp_tools: false
```

---

## GitHub 이슈 자동화

k13d는 경량 GitHub 이슈 오토파일럿으로도 동작할 수 있습니다. GitHub이 웹 서버로 `issues` 웹훅을 전송하면 k13d가 다음 흐름을 자동화합니다:

- 지정된 라벨(기본값 `codex:auto`)로 실행 여부 게이팅
- `Codex 개발 요청` Issue Form을 통한 구조화된 작업 요청 접수
- 이슈별 고정 브랜치 및 worktree 생성/재사용 (예: `codex/issue-123`)
- 설정된 개발 명령 실행 및 푸시된 브랜치의 GitHub CI 체크 대기
- 선택적 코드 리뷰 명령 실행 및 한국어 PR 리뷰 요약 게시
- 자동 커밋·푸시 및 이슈당 1개의 Draft PR 생성/재사용
- 이슈 작성자 할당 및 조직 멤버 PR 리뷰어 요청
- 동일 도메인 하위 경로로 브랜치 프리뷰 배포 (예: `/previews/codex-issue-123/`)

웹훅 엔드포인트:

```text
https://your-domain.example/api/github/automation/webhook
```

`config.yaml` 설정 예시:

```yaml
github_automation:
  enabled: true
  webhook_secret: ${K13D_GITHUB_AUTOMATION_WEBHOOK_SECRET}
  personal_access_token: ${GITHUB_TOKEN}
  allowed_repositories:
    - cloudbro-kube-ai/k13d
  require_author_org_member: true
  mention_org_members: true
  mention_max_members: 20
  review_language: ko
  trigger_label: codex:auto
  repo_path: /absolute/path/to/k13d
  worktree_root: ~/.cache/k13d/github-automation
  development_command: ./scripts/run-agent-dev.sh
  review_command: ./scripts/run-agent-review.sh
  wait_for_ci: true
  allow_issue_merge: true
  merge_method: squash
  auto_deploy_preview: true
  deploy_preview_command: ./scripts/deploy-preview.sh
  preview_url_base: https://fingerscore.net
  preview_path_prefix: /previews
```

조직 멤버는 이슈에 `k13d 코드리뷰 해줘` 댓글을 남겨 리뷰를 다시 실행하거나, `allow_issue_merge`가 활성화된 경우 프리뷰 검증 후 `k13d merge 해줘` 댓글로 연결된 PR을 머지하고 이슈를 자동 완료 처리할 수 있습니다. k13d는 개발/리뷰/배포 명령에 GitHub 토큰 환경변수를 전달하지 않으며, 캡처된 출력에서 토큰 패턴을 자동 마스킹합니다.

자세한 내용은 [GitHub 이슈 자동화 가이드](docs-site/docs/user-guide/github-issue-automation.md)를 참고하세요.

---

## MCP (Model Context Protocol)

k13d는 MCP를 통해 외부 도구로 AI 기능을 확장할 수 있습니다. 외부 MCP 서버에 연결하는 **MCP 클라이언트**와, 다른 AI 에이전트에 k13d 도구를 제공하는 **MCP 서버** 역할을 모두 지원합니다.

```bash
# MCP 서버 모드로 실행 (stdio 전송)
./k13d --mcp
```

`config.yaml`에 외부 MCP 서버 등록 예시:

```yaml
mcp:
  servers:
    - name: kubernetes
      command: npx
      args: ["-y", "@anthropic/mcp-server-kubernetes"]
    - name: thinking
      command: npx
      args: ["-y", "@modelcontextprotocol/server-sequential-thinking"]
```

자세한 내용은 [MCP 연동 가이드](docs-site/docs/concepts/mcp-integration.md)를 참고하세요.

---

## CLI 레퍼런스

```bash
./k13d                                    # TUI 모드
./k13d --web --auth-mode local            # Web UI — 로컬 인증 (데스크톱 권장)
./k13d --web --auth-mode token            # Web UI — 토큰 인증 (Preview 전용)
./k13d --web --port 3000                  # 커스텀 포트 지정
./k13d --web --no-auth                    # 인증 비활성화 (개발 전용)
./k13d --cli                              # CLI REPL 모드 (대화형 셸)
./k13d --mcp                              # MCP 서버 모드
./k13d -n kube-system                     # 특정 네임스페이스에서 시작
./k13d -A                                 # 전체 네임스페이스로 시작
./k13d --version                          # 버전 출력
./k13d --completion bash                  # 셸 자동완성 생성
./k13d --storage-info                     # 스토리지 설정 출력
```

### 셸 자동완성

```bash
# Bash
source <(./k13d --completion bash)

# Zsh
source <(./k13d --completion zsh)

# Fish
./k13d --completion fish | source
```

---

## 배포 지원 상태

Docker, Docker Compose, Kubernetes, Helm 패키징은 현재 **Beta / 준비 중**입니다.

- 현재 공식 공개 Docker 이미지 저장소는 제공되지 않습니다
- 저장소 내 배포 파일들은 향후 작업을 위한 로드맵/참고 자료입니다
- 현재 공식 지원되는 사용 방식은 로컬 **TUI** 및 로컬 **Web UI**입니다

---

## 소스에서 빌드하기

```bash
git clone https://github.com/cloudbro-kube-ai/k13d.git && cd k13d
make build
```

---

## 문서

- 공식 문서 사이트: [cloudbro-kube-ai.github.io/k13d](https://cloudbro-kube-ai.github.io/k13d/)
- 저장소 내 문서: [설치](docs-site/docs/getting-started/installation.md), [Web UI](docs-site/docs/user-guide/web.md), [TUI](docs-site/docs/user-guide/tui.md), [설정](docs-site/docs/getting-started/configuration.md), [MCP](docs-site/docs/concepts/mcp-integration.md), [한국어 문서](docs-site/docs/ko/index.md), [English README](README.md)

---

## 라이선스

MIT License — 자세한 내용은 [LICENSE](LICENSE)를 참고하세요.

<p align="center">
  <a href="https://github.com/cloudbro-kube-ai/k13d">
    <img src="https://img.shields.io/github/stars/cloudbro-kube-ai/k13d?style=social" alt="GitHub Stars">
  </a>
</p>
