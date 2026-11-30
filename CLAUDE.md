# MVP 계산기

순수 HTML/CSS/JS 계산기 프로젝트 (`index.html`, `style.css`, `calc.js`).

## 넥슨 Open API
- 이 프로젝트에서는 넥슨 Open API를 사용한다.
- API 키는 `.env`의 `NEXON_API_KEY`에 저장되어 있다 (현재 `test_` 접두사의 테스트 키). `.env`는 `.gitignore`에 포함되어 있으므로 커밋하지 않는다.
- 키 값을 코드, 문서, 커밋 메시지에 직접 쓰지 않는다. 브라우저에 노출되면 안 되므로 호출은 서버/프록시를 거치는 것을 우선 고려한다.

### Open API Analytics
페이지 `<head>`(또는 `</body>` 앞)에 넣을 스크립트 (app_id=373869):

```html
<script type="text/javascript" src="https://openapi.nexon.com/js/analytics.js?app_id=373869" async></script>
```
