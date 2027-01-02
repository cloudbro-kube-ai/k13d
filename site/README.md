# k13d 브랜딩 사이트

k13d 소개·다운로드용 정적 사이트입니다. 프레임워크와 빌드 단계 없이 순수 HTML/CSS/JS로 구성돼 있습니다.

- `index.html` — 페이지 구조 (문구는 `data-i18n` 키로 표시)
- `demo.html` — 가상 클러스터 기반 인터랙티브 라이브 데모 (승인 게이트·인시던트·토폴로지·정책·감사 로그·AI 대화·한/영 전환 체험)
- `styles.css` — 다크 테마 스타일 (#149 디자인 토큰 계열)
- `app.js` — 한/영 전환(i18n 딕셔너리, `localStorage`의 `k13d_site_lang`), 승인 데모, GitHub Releases API로 실제 다운로드 자산 연결
- `install.sh` — macOS / Linux용 원클릭 설치 스크립트 (GitHub Releases 최신 버전 자동 감지 + SHA256 검증)
- `vercel.json` — Vercel 배포 시 클린 URL, 캐시·보안 헤더

다운로드 버튼과 자산 표는 방문자 브라우저에서
`https://api.github.com/repos/cloudbro-kube-ai/k13d/releases/latest`를 호출해
최신 릴리스의 실제 파일(`browser_download_url`)로 연결됩니다.
릴리스를 새로 내면 사이트 수정 없이 자동으로 반영됩니다.
API 호출이 실패하면 릴리스 페이지 링크로 폴백합니다.

## GitHub Pages 운영 (방법 A · 무료)

조직 루트 Pages 저장소 **`cloudbro-kube-ai/cloudbro-kube-ai.github.io`**에 이 폴더(`site/`)를 배포해 무료로 운영합니다.

- **브랜딩 페이지**: `https://cloudbro-kube-ai.github.io/`
- **설치 명령**: `curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | sh`
- **공식 문서 (기존 유지)**: `https://cloudbro-kube-ai.github.io/k13d/`

### `install.sh` 옵션 환경변수

```bash
# 최신 버전 설치
curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | sh

# 특정 버전 지정 설치
curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | K13D_VERSION=v1.1.0 sh

# 사용자 지정 경로에 설치
curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | K13D_INSTALL_DIR="$HOME/.local/bin" sh

# Trivy 포함 번들 설치
curl -fsSL https://cloudbro-kube-ai.github.io/install.sh | K13D_WITH_TRIVY=1 sh
```

## Vercel 연결 방법 (선택)

커스텀 도메인 또는 프리뷰 배포가 필요할 때 Vercel을 함께 사용할 수도 있습니다.

1. Vercel 대시보드에서 **Add New → Project**로 이 저장소(`cloudbro-kube-ai/k13d`)를 import합니다.
2. **Root Directory**를 `site`로 지정합니다. Framework Preset은 **Other**, Build Command와 Output Directory는 비워 둡니다(정적 파일 그대로 배포).
3. 도메인을 연결하려면 Settings → Domains에서 추가하고 안내되는 DNS 레코드를 등록합니다.

## 로컬 미리보기

빌드가 필요 없습니다. 정적 서버로 폴더를 열면 됩니다.

```bash
cd site
python3 -m http.server 8000
# http://localhost:8000 접속
```

`file://`로 직접 열어도 화면은 보이지만, Releases API 호출과 클립보드 복사는 로컬 서버에서 확인하는 편이 정확합니다.
