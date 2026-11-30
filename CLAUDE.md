# MVP 계산기

React + Vite로 만든 계산기 MVP.

## 명령어
- `npm install` — 의존성 설치
- `npm run dev` — 개발 서버 (기본 http://localhost:5173)
- `npm run build` — `dist/`로 프로덕션 빌드
- `npm test` — 계산 로직 단위 테스트 (`node --test`, 별도 테스트 라이브러리 없음)

## 구조
- `index.html` — Vite 진입점. Nexon Analytics 스크립트 포함
- `src/main.jsx` — React 마운트
- `src/App.jsx` — UI, 키보드 입력 처리 (`useReducer`)
- `src/calculator.js` — 계산 로직(순수 reducer). React에 의존하지 않는다
- `src/calculator.test.js` — 위 로직의 테스트
- `src/index.css` — 스타일 (라이트/다크 자동)

계산 규칙을 바꿀 때는 `calculator.js`와 테스트를 같이 수정한다. UI 컴포넌트에 계산 로직을 넣지 않는다.

## 넥슨 Open API
- 이 프로젝트에서는 넥슨 Open API를 사용한다.
- API 키는 `.env`의 `NEXON_API_KEY`에 저장되어 있다 (현재 `test_` 접두사의 테스트 키). `.env`는 `.gitignore`에 포함되어 있으므로 커밋하지 않는다. 템플릿은 `.env.example`.
- 키 값을 코드, 문서, 커밋 메시지에 직접 쓰지 않는다.
- Vite는 `VITE_` 접두사 변수만 브라우저 번들에 넣는다. `NEXON_API_KEY`는 의도적으로 접두사가 없으므로 클라이언트 코드에서 읽을 수 없다. 키를 `VITE_`로 바꿔 노출하지 말고, 호출이 필요하면 서버/프록시(예: Vite dev server proxy 또는 별도 백엔드)에서 키를 붙인다.

### Open API Analytics
`index.html`의 `<head>`에 이미 포함되어 있다 (app_id=373869):

```html
<script type="text/javascript" src="https://openapi.nexon.com/js/analytics.js?app_id=373869" async></script>
```

## Git
- 원격: `https://github.com/journeyss-dev/mvp-calculator.git` (브랜치 `main`)
- 이 저장소의 로컬 `user.name`은 `journeyss-dev`. 계정이 다른 전역 설정을 따르지 않도록 로컬 설정을 유지한다.
