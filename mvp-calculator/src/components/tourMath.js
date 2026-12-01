// 사용법 안내(Tour)의 스크롤 위치 계산. 화면과 무관한 순수 계산이라 따로 두고 테스트한다.

/**
 * 안내 대상을 화면에 어떻게 보여줄지 정해 스크롤할 위치(문서 맨 위 기준 px)를 돌려준다.
 * - 대상이 화면의 "빈 영역"(위쪽 바와 아래 설명 카드를 뺀 영역)에 들어가면 그 영역 가운데에 둔다.
 * - 영역보다 크면 위쪽 바 바로 아래에 맞춰 위쪽부터 보여준다.
 * docTop: 대상의 문서 기준 위쪽 위치, height: 대상 높이(여백 포함), viewportH: 화면 높이,
 * topBar: 위쪽에 가려지는 높이(헤더), cardH: 아래 설명 카드 높이, gap: 카드와의 여유
 */
export function tourScrollTop({ docTop, height, viewportH, topBar, cardH, gap }) {
  const free = viewportH - topBar - cardH - gap
  if (height <= free) return Math.max(0, docTop - topBar - (free - height) / 2)
  return Math.max(0, docTop - topBar)
}
