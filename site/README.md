# k13d 브랜딩 사이트

k13d 소개·다운로드용 정적 사이트입니다. 프레임워크와 빌드 단계 없이 순수 HTML/CSS/JS로 구성돼 있습니다.

- `index.html` — 페이지 구조 (문구는 `data-i18n` 키로 표시)
- `styles.css` — 다크 테마 스타일 (#149 디자인 토큰 계열)
- `app.js` — 한/영 전환(i18n 딕셔너리, `localStorage`의 `k13d_site_lang`), 승인 데모, GitHub Releases API로 실제 다운로드 자산 연결
- `vercel.json` — 클린 URL, 캐시·보안 헤더

다운로드 버튼과 자산 표는 방문자 브라우저에서
`https://api.github.com/repos/cloudbro-kube-ai/k13d/releases/latest`를 호출해
최신 릴리스의 실제 파일(`browser_download_url`)로 연결됩니다.
릴리스를 새로 내면 사이트 수정 없이 자동으로 반영됩니다.
API 호출이 실패하면 릴리스 페이지 링크로 폴백합니다.

## Vercel 연결 방법

1. Vercel 대시보드에서 **Add New → Project**로 이 저장소(`cloudbro-kube-ai/k13d`)를 import합니다.
2. **Root Directory**를 `site`로 지정합니다. Framework Preset은 **Other**, Build Command와 Output Directory는 비워 둡니다(정적 파일 그대로 배포).
3. **Production Branch**는 v1.2 개발 기간 동안 `dev-v1.2`로 둡니다. v1.2가 `main`에 최종 머지·출시되면 Production Branch를 `main`으로 바꿉니다.
   - Settings → Git → Production Branch에서 변경합니다.
4. 이후 `site/` 아래 파일이 바뀐 커밋이 Production Branch에 머지되면 자동 배포되고, PR마다 프리뷰 URL이 생성됩니다.
5. 도메인(예: `k13d.dev`)을 연결하려면 Settings → Domains에서 추가하고 안내되는 DNS 레코드를 등록합니다. `install.sh`를 이 도메인으로 서빙하려면 별도 파일/리다이렉트 구성이 필요합니다(현재 히어로의 curl 명령은 자리 표시입니다).

## 로컬 미리보기

빌드가 필요 없습니다. 정적 서버로 폴더를 열면 됩니다.

```bash
cd site
python3 -m http.server 8000
# http://localhost:8000 접속
```

`file://`로 직접 열어도 화면은 보이지만, Releases API 호출과 클립보드 복사는 로컬 서버에서 확인하는 편이 정확합니다.
