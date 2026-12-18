# EasyPOS 백오피스 리뉴얼 시안 (메가MGC커피)

GitHub Pages로 바로 열어 볼 수 있는 정적 시안입니다. 빌드 과정은 없습니다.

- 시작 화면: `index.html` (홈 대시보드)
- 화면 15개: 상품관리 6, 터치키관리 4, 이벤트·프로모션 3, POS관리 2
- 공통 컴포넌트: `components/Sidebar.html`, `components/Topbar.html`
- 스타일·로고: `assets/ep3.css`, `assets/megacoffee-logo.png`
- `assets/dc-lite.js`: 각 화면의 `<x-dc>` 템플릿을 그려 주는 작은 런타임
  (`{{값}}`, `sc-if`, `sc-for`, `dc-import`, 탭 전환, 사이드바 접기/펼치기)

`fetch`로 공통 컴포넌트를 읽으므로 로컬에서는 파일을 더블클릭하지 말고
`python3 -m http.server` 처럼 웹 서버로 열어 주세요.
