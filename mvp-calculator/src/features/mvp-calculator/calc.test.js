import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampGiftCash, cardCharge, giftCardCost, pickPrice, evaluateCashItem, planCredit, marketConversion, searchRange, fmtEok, roundDecimal } from './calc.js'

test('카드결제: 70만원 → 749,000 캐시', () => {
  assert.equal(cardCharge(700000).cash, 749000)
})

test('카드결제: 72만원까지 7%, 초과분은 1.2%', () => {
  assert.equal(cardCharge(720000).cash, 770400)
  const r = cardCharge(800000) // 720,000×1.07 + 80,000×1.012
  assert.equal(r.paid, 800000)
  assert.equal(r.base, 720000)
  assert.equal(r.over, 80000)
  assert.equal(r.cash, 851360)
  assert.equal(cardCharge(0).cash, 0)
})

test('상품권 구매 캐시는 최대 600,000으로 제한', () => {
  assert.equal(clampGiftCash(700000), 600000)
  assert.equal(clampGiftCash(600000), 600000)
  assert.equal(clampGiftCash(-5), 0)
  assert.equal(clampGiftCash(''), 0)
})

test('상품권: 10만 캐시, 6% → 94,000원', () => {
  assert.equal(giftCardCost(100000, 6), 94000)
})

test('상품권: 0.1% 단위 할인율 (5.9%)', () => {
  assert.equal(giftCardCost(100000, 5.9), 94100)
})

test('가격 기준: 선택한 기준 값만 쓰고 다른 값으로 대신하지 않는다', () => {
  assert.equal(pickPrice({ min: 2, avg: '' }, 'avg'), 0)
  assert.equal(pickPrice({ min: '0', avg: 3 }, 'min'), 0)
  assert.equal(pickPrice({ min: 2, avg: 3 }, 'avg'), 3)
  assert.equal(pickPrice({ min: 2, avg: 3 }, 'min'), 2)
})

test('캐시 상품 평가: 수수료 3%, 크레딧 메소 포함, 남는 캐시 무시', () => {
  const ctx = { cash: 100000, spent: 90000, bucketRate: 1000, creditMeso: 10 }
  const r = evaluateCashItem({ cashPrice: 10000 }, 2, ctx) // 10개 × 2억
  assert.equal(r.count, 10)
  assert.ok(Math.abs(r.netMeso - 19.4) < 1e-9)
  assert.ok(Math.abs(r.totalMeso - 29.4) < 1e-9)
  assert.equal(r.bucketCash, 29400)
  assert.equal(r.profit, 29400 - 90000)
})

test('크레딧 계획: 13,000크레딧, 솔 에르다가 최고 효율이면 솔 1개 + 로얄 1개', () => {
  const items = [
    { key: 'royal', name: '로얄스타일', price: 2200, unit: 1.1 },
    { key: 'sol', name: '솔 에르다', price: 9900, unit: 10 },
  ]
  const r = planCredit(items, 13000)
  assert.equal(r.best.key, 'sol')
  assert.deepEqual(r.plan.map((p) => [p.key, p.count]), [['sol', 1], ['royal', 1]])
  assert.equal(r.leftover, 900)
  assert.ok(Math.abs(r.netMeso - (10 + 1.1) * 0.97) < 1e-9)
})

test('크레딧 계획: 효율 1위를 최대로 사는 것보다 총 메소가 큰 조합을 고른다', () => {
  const items = [
    { key: 'x', name: 'x', price: 4000, unit: 3 }, // 효율 1위지만 6,000에서는 1개뿐
    { key: 'y', name: 'y', price: 3000, unit: 2 },
  ]
  const r = planCredit(items, 6000)
  assert.equal(r.best.key, 'x')
  assert.deepEqual(r.plan.map((p) => [p.key, p.count]), [['y', 2]])
  assert.ok(Math.abs(r.netMeso - 4 * 0.97) < 1e-9)
  assert.equal(r.leftover, 0)
})

test('검색 가격 범위: 원더베리 5,400캐시, 메소 시세 1,350 → 1.61억 ~ 4억', () => {
  const r = searchRange(5400, 1350)
  assert.ok(Math.abs(r.max - 4) < 1e-9)
  assert.ok(Math.abs(r.min - 5400 / 3350) < 1e-9)
  assert.equal(searchRange(5400, 0), null)
  assert.equal(searchRange('', 1350), null)
})

test('메소마켓 환전: 시세 2,170, 캐시 217,000 → 100억 → 메소 시세 1,350이면 135,000원', () => {
  const r = marketConversion(217000, 2170, 1350, 200000)
  assert.ok(Math.abs(r.meso - 100) < 1e-9)
  assert.equal(r.bucketCash, 135000)
  assert.equal(r.profit, -65000)
  assert.equal(marketConversion(1000, 0, 1350, 100), null)
})

test('크레딧 계획: 가격·시세 미입력 품목은 제외', () => {
  const r = planCredit([{ key: 'a', name: 'a', price: 0, unit: 1 }, { key: 'b', name: 'b', price: 100, unit: 0 }], 1000)
  assert.equal(r.best, null)
  assert.equal(r.netMeso, 0)
  assert.equal(r.leftover, 1000)
})

test('억 단위 표시: 소수점 셋째 자리에서 반올림 (둘째 자리까지 표시)', () => {
  assert.equal(fmtEok(1.255), '1.26') // 부동소수점 오차로 1.25가 되면 안 된다
  assert.equal(fmtEok(1.254), '1.25')
  assert.equal(fmtEok(1.1), '1.1')
  assert.equal(fmtEok(2), '2')
  assert.equal(fmtEok(1234.567), '1,234.57')
  assert.equal(fmtEok(0.005), '0.01')
  assert.equal(roundDecimal(1.005, 2), 1.01)
  assert.equal(roundDecimal(-1.255, 2), -1.26)
  assert.equal(roundDecimal(0, 2), 0)
})
