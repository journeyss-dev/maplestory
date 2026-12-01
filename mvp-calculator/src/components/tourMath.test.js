import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tourScrollTop } from './tourMath.js'

const base = { viewportH: 800, topBar: 60, cardH: 200, gap: 12 } // 빈 영역 높이 = 800 − 60 − 200 − 12 = 528

test('사용법 안내 스크롤: 대상이 빈 영역보다 작으면 가운데에 둔다', () => {
  // 높이 128, 문서 위치 1000 → (528 − 128) / 2 = 200 만큼 위쪽 바 아래로 내려 보인다
  assert.equal(tourScrollTop({ ...base, docTop: 1000, height: 128 }), 1000 - 60 - 200)
})

test('사용법 안내 스크롤: 대상이 빈 영역보다 크면 위쪽부터 보여준다', () => {
  assert.equal(tourScrollTop({ ...base, docTop: 1000, height: 700 }), 1000 - 60)
})

test('사용법 안내 스크롤: 문서 맨 위보다 위로는 스크롤하지 않는다', () => {
  assert.equal(tourScrollTop({ ...base, docTop: 30, height: 100 }), 0)
  assert.equal(tourScrollTop({ ...base, docTop: 30, height: 900 }), 0)
})
