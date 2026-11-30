# maplestory

넥슨 Open API(메이플스토리)를 활용하는 프로젝트 모음. 저장소 루트이며, 기능별 앱을 하위 폴더로 추가해 확장한다.

## 구조
- `mvp-calculator/` — React + Vite 계산기 MVP. 자세한 내용은 `mvp-calculator/CLAUDE.md` 참고
- 새 앱은 루트 아래 새 폴더로 만들고, 각 폴더가 자체 `package.json`과 `CLAUDE.md`를 가진다.

## 문서
- 루트 `README.md`는 사이트 **사용 설명서**다. 기능·화면·계산 규칙이 바뀌면 함께 갱신하고, 새 도구는 README의 "도구 설명서 템플릿" 형식으로 섹션을 추가한다
- 개발자·AI용 상세 규칙은 각 앱 폴더의 `CLAUDE.md`에 둔다 (README와 내용이 겹치지 않게 사용자 설명은 README, 구현 규칙은 CLAUDE.md)

## 배포
- GitHub Pages: `main`에 push하면 `.github/workflows/deploy.yml`이 `mvp-calculator`를 테스트·빌드해 배포한다. 주소는 `https://journeyss-dev.github.io/maplestory/`
- 빌드와 `vite preview`에서만 `base: '/maplestory/'` (`vite.config.js`), 개발 서버는 `/`. 앱 코드에서 정적 파일은 `import.meta.env.BASE_URL`을 붙여 참조하고 `/`로 시작하는 절대 경로를 쓰지 않는다 (라우터도 `basename={BASE_URL}`)
- 새로고침 404 대응으로 워크플로가 `dist/index.html`을 `404.html`로 복사한다
- 저장소 Settings → Pages → Source는 "GitHub Actions"여야 한다 (최초 1회 수동 설정)

## 공통 규칙
- 모든 npm 명령은 해당 앱 폴더 안에서 실행한다 (루트에는 `package.json`이 없다).
- 넥슨 API 키는 각 앱 폴더의 `.env`에 `NEXON_API_KEY`로 저장하고 절대 커밋하지 않는다. 템플릿은 `.env.example`.
- Open API Analytics(app_id=373869) 스크립트는 각 앱의 `index.html`에 포함한다.

## Git
- 원격: `https://github.com/journeyss-dev/maplestory.git` (브랜치 `main`)
- 로컬 `user.name`은 `journeyss-dev`로 이 저장소에만 설정되어 있다.
