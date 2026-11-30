# maplestory

넥슨 Open API(메이플스토리)를 활용하는 프로젝트 모음. 저장소 루트이며, 기능별 앱을 하위 폴더로 추가해 확장한다.

## 구조
- `mvp-calculator/` — React + Vite 계산기 MVP. 자세한 내용은 `mvp-calculator/CLAUDE.md` 참고
- 새 앱은 루트 아래 새 폴더로 만들고, 각 폴더가 자체 `package.json`과 `CLAUDE.md`를 가진다.

## 공통 규칙
- 모든 npm 명령은 해당 앱 폴더 안에서 실행한다 (루트에는 `package.json`이 없다).
- 넥슨 API 키는 각 앱 폴더의 `.env`에 `NEXON_API_KEY`로 저장하고 절대 커밋하지 않는다. 템플릿은 `.env.example`.
- Open API Analytics(app_id=373869) 스크립트는 각 앱의 `index.html`에 포함한다.

## Git
- 원격: `https://github.com/journeyss-dev/maplestory.git` (브랜치 `main`)
- 로컬 `user.name`은 `journeyss-dev`로 이 저장소에만 설정되어 있다.
