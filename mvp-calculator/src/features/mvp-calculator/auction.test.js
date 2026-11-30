import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSearchRequests, applyAuctionResults } from './auction.js'
import { AUCTION_ITEMS, CREDIT_ITEMS, DEFAULT_PRICES } from './items.js'

const base = {
  auctionItems: AUCTION_ITEMS,
  creditItems: CREDIT_ITEMS,
  customItems: [{ id: 'c1', name: '이상한 이름', cashPrice: '1000', min: '', avg: '' }],
  bucketRate: 1350,
}

test('검색 요청: 같은 key는 한 번만, 이름은 괄호 없이, 가격 필터 적용', () => {
  const reqs = buildSearchRequests(base)
  const keys = reqs.map((r) => r.key)
  assert.equal(new Set(keys).size, keys.length)
  const w11 = reqs.find((r) => r.key === 'wonder-11')
  assert.equal(w11.name, '위습의 원더베리')
  assert.ok(Math.abs(w11.max - 40) < 1e-9)
  assert.ok(Math.abs(w11.min - 54000 / 3350) < 1e-9)
  assert.equal(reqs.find((r) => r.key === 'royal-10').name, '메이플 로얄 스타일')
  assert.ok(reqs.every((r) => !r.name.includes('(')))
  assert.equal(reqs.find((r) => r.key === 'c1').custom, true)
})

test('기본 시세는 모든 품목이 빈 값(미설정)이다', () => {
  const keys = Object.keys(DEFAULT_PRICES)
  assert.equal(keys.length, 9)
  assert.ok(keys.every((k) => DEFAULT_PRICES[k].min === '' && DEFAULT_PRICES[k].avg === ''))
})

test('결과 반영: 검색된 값은 갱신하고, 검색 안 된 수동 품목은 안내 대상으로 모은다', () => {
  const form = { prices: DEFAULT_PRICES, customItems: base.customItems }
  const { form: next, unresolvedCustom } = applyAuctionResults(form, {
    'sol-erda': { lowest: 9.123, avg20: 10.456 },
    c1: null,
  })
  assert.deepEqual(next.prices['sol-erda'], { min: '9.12', avg: '10.46' })
  assert.deepEqual(unresolvedCustom, ['이상한 이름'])
  assert.equal(next.prices['wonder-1'].avg, DEFAULT_PRICES['wonder-1'].avg) // 결과 없는 항목은 유지
})
