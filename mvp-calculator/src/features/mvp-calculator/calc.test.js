import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clampGiftCash, cardCharge, giftCardCost, pickPrice, evaluateCashItem, planPurchase, marketConversion, searchRange, fmtEok, roundDecimal, pickResult, outsideSearchRange, recommendedPrice, perceivedPrice, recommendedPriceInput, applyRecommendedMins, profitRate, pickMostEfficient, rankByEfficiency, resolveTotals, evaluateCombo, emptyPlanReason } from './calc.js'

test('카드결제: 70만원 → 749,000 캐시', () => {
  assert.equal(cardCharge(700000).cash, 749000)
})

test('카드결제: 7% 추가 충전은 월 5만 캐시까지, 한도에 닿은 이후 결제분은 1.2%', () => {
  assert.equal(cardCharge(700000).cash, 749000) // 49,000 < 한도
  const at = cardCharge(720000) // 720,000 + 50,000 + (720,000 − 714,286) × 1.2% = 770,068.6
  assert.equal(at.base, 714286)
  assert.equal(at.over, 5714)
  assert.equal(at.tierBonus, 50000)
  assert.equal(at.overBonus, 69)
  assert.equal(at.capped, true)
  assert.equal(at.cash, 770069)
  const r = cardCharge(800000) // 800,000 + 50,000 + 85,714 × 1.2% = 851,028.6
  assert.equal(r.paid, 800000)
  assert.equal(r.cash, 851029)
  assert.equal(cardCharge(0).cash, 0)
  assert.equal(cardCharge(714285).capped, false) // 714,285 × 7% = 49,999.95
  assert.equal(cardCharge(714286).capped, true)
  assert.equal(cardCharge(714286).cash, 764286)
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
  const r = planPurchase(items, 13000)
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
  const r = planPurchase(items, 6000)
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
  // 크레딧 판매 메소(10억)가 더해진다: (100 + 10)억 × 1,350 = 148,500원
  const withCredit = marketConversion(217000, 2170, 1350, 200000, 10)
  assert.ok(Math.abs(withCredit.meso - 110) < 1e-9)
  assert.equal(withCredit.bucketCash, 148500)
  assert.equal(withCredit.profit, -51500)
})

test('크레딧 계획: 가격·시세 미입력 품목은 제외', () => {
  const r = planPurchase([{ key: 'a', name: 'a', price: 0, unit: 1 }, { key: 'b', name: 'b', price: 100, unit: 0 }], 1000)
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

test('상품권 할인율은 0~100%로 제한 (100% 초과여도 실제 사용 현금이 음수가 되지 않는다)', () => {
  assert.equal(giftCardCost(100000, 100), 0)
  assert.equal(giftCardCost(100000, 150), 0)
  assert.equal(giftCardCost(100000, -5), 100000)
})

// 결과 품목 선택 테스트용 행: perMeso(체감 구매가)가 낮을수록 좋은 품목
const row = (key, { unit = 1, count = 1, bucketCash = 100, perMeso = 2000, ready = true } = {}) => ({
  item: { key, unit },
  ev: { count, bucketCash, perMeso },
  ready,
})

test('결과 품목: 자동(best)은 체감 구매가가 가장 낮은 품목 (현금화 금액이 더 커도 상관없다)', () => {
  const rows = [row('a', { bucketCash: 100, perMeso: 1800 }), row('b', { bucketCash: 300, perMeso: 1900 }), row('c', { bucketCash: 200 })]
  const r = pickResult(rows, 'best', 1350)
  assert.equal(r.chosen.item.key, 'a')
  assert.equal(r.emptyReason, null)
})

test('결과 품목: 선택한 품목이 계산 불가면 다른 품목으로 바꾸지 않고 이유를 돌려준다', () => {
  const rows = [row('a'), row('b', { unit: 0, ready: false }), row('c', { unit: 2, ready: false })]
  const noUnit = pickResult(rows, 'b', 1350)
  assert.equal(noUnit.chosen, null)
  assert.equal(noUnit.emptyReason, 'unit') // 계산 기준 시세 없음
  assert.equal(noUnit.best.item.key, 'a') // 최고 품목 자체는 따로 알려 준다
  assert.equal(pickResult(rows, 'c', 1350).emptyReason, 'setup') // 시세는 있고 캐시 가격·메소 시세가 없음
})

test('결과 품목: 선택한 품목이 사라졌으면(삭제 등) 자동 선택으로 대신한다', () => {
  const r = pickResult([row('a', { bucketCash: 5 })], 'deleted-key', 1350)
  assert.equal(r.chosen.item.key, 'a')
})

test('결과 품목: 계산은 되지만 살 수 있는 품목이 없으면 시세 문구가 아니라 cash 이유', () => {
  const rows = [row('a', { count: 0, bucketCash: 0 }), row('b', { count: 0, bucketCash: 0 })]
  const r = pickResult(rows, 'best', 1350)
  assert.equal(r.chosen, null)
  assert.equal(r.emptyReason, 'cash')
  // 선택한 품목이 계산 가능하면 0개 구매여도 그 품목을 그대로 보여준다
  assert.equal(pickResult(rows, 'a', 1350).chosen.item.key, 'a')
})

test('결과 품목: 모두 계산 불가일 때 이유는 메소 시세 유무로 나뉜다', () => {
  const rows = [row('a', { unit: 0, ready: false })]
  assert.equal(pickResult(rows, 'best', 1350).emptyReason, 'unit')
  assert.equal(pickResult(rows, 'best', 0).emptyReason, 'setup')
})

test('시세 검색 기준 범위: 범위 밖의 값만 경고 대상 (경계값은 범위 안)', () => {
  const range = searchRange(5400, 1350) // 5400 ÷ 3350 ≈ 1.612 ~ 5400 ÷ 1350 = 4 (억)
  assert.equal(outsideSearchRange('2.3', range), false)
  assert.equal(outsideSearchRange('1.5', range), true) // 최소보다 작음
  assert.equal(outsideSearchRange('4', range), false) // 최대 경계
  assert.equal(outsideSearchRange('4.01', range), true) // 최대보다 큼
  assert.equal(outsideSearchRange('500', range), true) // 예전 500억 기준이 아니라 범위로 판단
})

test('시세 검색 기준 범위: 입력이 없거나 범위를 정할 수 없으면 경고하지 않는다', () => {
  const range = searchRange(5400, 1350)
  assert.equal(outsideSearchRange('', range), false)
  assert.equal(outsideSearchRange('0', range), false)
  assert.equal(outsideSearchRange('999', null), false) // 메소 시세 또는 가격 미설정
  assert.equal(outsideSearchRange('999', searchRange(5400, 0)), false)
})

test('권장 판매가: 캐시 가격 ÷ 희망 체감 구매가 (억)', () => {
  assert.equal(recommendedPrice(5400, 2000), 2.7) // 원더베리 낱개: 1억을 2,000캐시에 산 것과 같으려면 2.7억에 판매
  assert.equal(recommendedPrice('54000', '2,000'), 27)
  assert.equal(recommendedPrice(5400, ''), null) // 희망 체감 구매가 미입력
  assert.equal(recommendedPrice(5400, 0), null)
  assert.equal(recommendedPrice('', 2000), null) // 캐시 가격 미입력
})

test('체감 구매가: 캐시 가격 ÷ 현재 최저가 (캐시/억)', () => {
  // 5400 ÷ 2.7은 부동소수점 때문에 정확히 2000이 아니므로 오차를 허용해 비교한다 (화면에는 반올림해 표시)
  assert.ok(Math.abs(perceivedPrice(5400, 2.7) - 2000) < 1e-6)
  assert.ok(Math.abs(perceivedPrice('54,000', '27') - 2000) < 1e-6)
  assert.equal(perceivedPrice(5400, ''), null) // 최저가 미입력
  assert.equal(perceivedPrice(5400, 0), null)
  assert.equal(perceivedPrice('', 2.7), null) // 캐시 가격 미입력
})

test('권장 판매가로 설정: 표에 보이는 권장 판매가와 같은 값(둘째 자리 반올림)을 입력칸 문자열로', () => {
  assert.equal(recommendedPriceInput(5400, 2000), '2.7')
  assert.equal(recommendedPriceInput(99000, 2000), '49.5')
  assert.equal(recommendedPriceInput(5400, 2300), '2.35') // 5400 ÷ 2300 = 2.3478…
  assert.equal(recommendedPriceInput(5400, ''), null) // 희망 체감 구매가 미입력
  assert.equal(recommendedPriceInput('', 2000), null) // 캐시 가격 미입력
  assert.equal(recommendedPriceInput(1, 2000), null) // 0.0005는 반올림하면 0이라 설정하지 않는다
})

test('권장 판매가로 설정: 시세 표 품목과 크레딧 전용 품목, 수동 품목의 최저가를 채운다', () => {
  const cashItems = [{ key: 'wonder-1', cashPrice: 5400 }, { key: 'royal-1', cashPrice: 2200 }]
  const creditItems = [
    { key: 'royal-1', creditPrice: 2200, shared: true }, // 시세 표 쪽에서 채우므로 건너뛴다
    { key: 'sol-erda', creditPrice: 9900 },
    { key: 'prime-cube', creditPrice: 10000 },
  ]
  const prices = {
    'wonder-1': { min: '9', avg: '3' }, 'royal-1': { min: '', avg: '' },
    'sol-erda': { min: '8', avg: '' }, 'prime-cube': { min: '', avg: '' },
  }
  const customItems = [{ id: 'c1', name: 'a', cashPrice: '1000', min: '7', avg: '' }, { id: 'c2', name: 'b', cashPrice: '', min: '3', avg: '' }]
  const r = applyRecommendedMins({ prices, customItems }, 2000, cashItems, creditItems)
  assert.deepEqual(r.prices['wonder-1'], { min: '2.7', avg: '3' }) // 평균가는 그대로
  assert.equal(r.prices['royal-1'].min, '1.1')
  assert.equal(r.prices['sol-erda'].min, '4.95') // 크레딧 가격 9,900 ÷ 2,000
  assert.equal(r.prices['prime-cube'].min, '5')
  assert.equal(r.customItems[0].min, '0.5')
  assert.equal(r.customItems[1].min, '3') // 캐시 가격이 없어 계산할 수 없으면 그대로
  assert.equal(prices['sol-erda'].min, '8') // 입력 객체는 바꾸지 않는다
})

test('손익률: 손익 ÷ 실제 사용 현금 (%), 소수 첫째 자리 반올림', () => {
  assert.equal(profitRate(-250000, 1000000), -25)
  assert.equal(profitRate(599556, 1564000), 38.3)
  assert.equal(profitRate(0, 500000), 0)
  assert.equal(profitRate(1000, 0), null) // 사용 현금이 없으면 비율을 정할 수 없다
})

test('최고 효율: 체감 구매가가 가장 낮은 행 (현금화 금액이 더 커도 상관없다)', () => {
  const row = (key, perMeso, bucketCash) => ({ item: { key }, ev: { perMeso, bucketCash } })
  assert.equal(pickMostEfficient([row('a', 2000, 900), row('b', 1800, 500), row('c', 0, 999)]).item.key, 'b')
  // 2200 ÷ 1.1 처럼 부동소수점 오차만 다른 값은 동률 → 현금화 금액이 큰 쪽
  assert.equal(pickMostEfficient([row('a', 2200 / 1.1, 100), row('b', 22000 / 11, 200)]).item.key, 'b')
  assert.equal(pickMostEfficient([row('a', 0, 100)]), null) // 시세가 없으면 고를 수 없다
})

test('손익 계산 순위: 체감 구매가 오름차순, 살 수 없거나 계산할 수 없는 품목은 순위 없이 뒤로', () => {
  const rows = [
    row('none', { ready: false, perMeso: 0 }),
    row('b', { perMeso: 1900 }),
    row('broke', { count: 0, perMeso: 100 }),
    row('a', { perMeso: 1800 }),
  ]
  const ranked = rankByEfficiency(rows)
  assert.deepEqual(ranked.map((x) => [x.item.key, x.rank]), [['a', 1], ['b', 2], ['none', null], ['broke', null]])
})

test('구매 계획(캐시): 남는 재화가 있어도 총 판매 메소가 큰 조합을 고른다', () => {
  const item = (key, price, unit) => ({ key, name: key, price, unit })
  // 11캐시: 5 두 개(메소 20, 남김 1)가 5 + 3 + 3(메소 12, 남김 0)보다 메소가 크다
  const r = planPurchase([item('five', 5, 10), item('three', 3, 1)], 11)
  assert.deepEqual(r.plan.map((p) => [p.key, p.count, p.spent]), [['five', 2, 10]])
  assert.equal(r.leftover, 1)
})

test('구매 계획: 반올림하면 0인 가격은 제외하고 끝난다 (예전에는 무한 반복)', () => {
  const item = (key, price, unit) => ({ key, name: key, price, unit })
  const mixed = planPurchase([item('a', 2200, 1.2), item('tiny', 0.4, 1)], 4400)
  assert.deepEqual(mixed.plan.map((p) => [p.key, p.count]), [['a', 2]])
  assert.deepEqual(planPurchase([item('tiny', 0.4, 1)], 100), { best: null, plan: [], leftover: 100, netMeso: 0, exact: true })
})

test('구매 계획: 아주 큰 예산도 총 판매 메소가 최대 (완전 탐색과 비교)', () => {
  const item = (key, price, unit) => ({ key, name: key, price, unit })
  const budget = 50_000_001
  const r = planPurchase([item('a', 11, 11.5), item('b', 27, 27)], budget)
  let bruteBest = 0
  for (let b = 0; b * 27 <= budget; b++) bruteBest = Math.max(bruteBest, b * 27 + Math.floor((budget - b * 27) / 11) * 11.5)
  assert.ok(Math.abs(r.netMeso - bruteBest * 0.97) < 1e-3)
  assert.equal(r.exact, true)
})

test('구매 계획: 큰 가격끼리도 상한을 조금 넘는 예산은 최적, 보장할 수 없으면 exact=false', () => {
  const items = [{ key: 'x', name: 'x', price: 1500001, unit: 3 }, { key: 'y', name: 'y', price: 1000001, unit: 1.9 }]
  const near = planPurchase(items, 2000002)
  assert.deepEqual(near.plan.map((p) => [p.key, p.count]), [['y', 2]])
  assert.equal(near.exact, true)
  assert.equal(planPurchase(items, 10_000_000).exact, false)
})

test('합계: 직접 입력한 값이 있으면 그 값, 없으면 자동 값', () => {
  assert.deepEqual(resolveTotals({ cashManual: null, spentManual: null }, 100, 90), { cash: 100, spent: 90 })
  assert.deepEqual(resolveTotals({ cashManual: '1,000.9', spentManual: '' }, 100, 90), { cash: 1000, spent: 0 })
})

test('조합 결과: 크레딧 메소를 더해 손익을 계산하고, 살 수 있는 것이 없으면 안내 대상', () => {
  const items = [{ cashPrice: 2200, unit: 1 }]
  const plan = { plan: [{ count: 2 }], netMeso: 1.94 }
  const row = evaluateCombo(items, plan, { spent: 5000, bucketRate: 1000, creditMeso: 1 })
  assert.equal(row.ev.bucketCash, 2940)
  assert.equal(row.ev.profit, -2060)
  assert.equal(pickResult([row], 'combo', 1000).chosen, row)
  const none = evaluateCombo(items, { plan: [], netMeso: 0 }, { spent: 5000, bucketRate: 1000 })
  assert.equal(pickResult([none], 'combo', 1000).chosen, null)
  assert.equal(pickResult([none], 'combo', 1000).emptyReason, 'cash')
  // 판매가격이 없으면 'unit', 캐시 가격이 없으면 'setup'
  const noSell = evaluateCombo([{ cashPrice: 2200, unit: 0 }], { plan: [], netMeso: 0 }, { spent: 0, bucketRate: 1000 })
  assert.equal(pickResult([noSell], 'combo', 1000).emptyReason, 'unit')
  const noCash = evaluateCombo([{ cashPrice: 0, unit: 1 }], { plan: [], netMeso: 0 }, { spent: 0, bucketRate: 1000 })
  assert.equal(pickResult([noCash], 'combo', 1000).emptyReason, 'setup')
})

test('구매 계획: 터무니없이 큰 예산에도 예외 없이 남는 값이 음수가 아니다', () => {
  const items = [2200, 5400, 54000].map((price, i) => ({ key: String(i), name: String(i), price, unit: 1 + i }))
  for (const budget of [2e24, 5e24, 8999999999999999999, Number.MAX_VALUE]) {
    const r = planPurchase(items, budget)
    assert.ok(r.leftover >= 0 && Number.isFinite(r.netMeso))
  }
})

test('구매 계획: 소수 가격이 들어와도 반올림한 가격 기준으로 최대를 고른다', () => {
  const r = planPurchase([{ key: 'a', name: 'a', price: 8.9, unit: 14.5 }, { key: 'b', name: 'b', price: 8, unit: 13 }], 298)
  assert.ok(Math.abs(r.netMeso - 469.48) < 1e-6)
})

test('구매 계획이 빈 이유: 판매가격 없음 / 살 수 있는 것의 가격 미입력 / 재화 부족', () => {
  const items = [{ price: 9900, unit: 5 }, { price: 2200, unit: 0 }]
  assert.equal(emptyPlanReason([{ price: 2200, unit: 0 }], 5000), 'unit')
  assert.equal(emptyPlanReason(items, 5000), 'unpriced') // 2,200짜리는 살 수 있는데 가격을 안 넣었다
  assert.equal(emptyPlanReason(items, 2200), 'unpriced') // 딱 맞는 금액도 살 수 있다
  assert.equal(emptyPlanReason(items, 1000), 'short')
})
