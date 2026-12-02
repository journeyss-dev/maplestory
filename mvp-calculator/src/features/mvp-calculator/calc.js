// MVP 계산기 순수 계산 로직 (React 비의존). 금액 단위: 원 / 캐시 / 크레딧, 메소는 "억" 단위.

export const CARD_BONUS_RATE = 0.07 // 카드결제 7% 추가 충전율 (월 한도 CARD_TIER_BONUS_MAX까지)
export const CARD_TIER_BONUS_MAX = 50000 // 7% 추가 충전(적립)의 월 한도(넥슨캐시)
export const CARD_EXTRA_RATE = 0.012 // 7% 구간을 넘은 결제분의 추가 충전율
export const GIFT_CASH_MAX = 600000 // 상품권으로 구매할 수 있는 최대 캐시
export const MESO_SELL_FEE = 0.03 // 경매장 판매 수수료
export const GIFT_DISCOUNT_DEFAULT = 6 // 상품권 기본 할인율(%)

export const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

/**
 * 카드결제(메이플스토리 현대카드 Plus, 월 기준): 결제금액 → 실제 충전 캐시.
 * - 7% 추가 충전은 월 최대 50,000캐시까지만 적용된다. 즉 결제금액 50,000 ÷ 7% ≈ 714,286원까지가 7% 구간이다.
 * - 그 구간을 넘은 결제분 전체에는 1.2% 추가 충전을 적용한다.
 * 예) 700,000원 → 749,000
 *     720,000원 → 720,000 + 50,000 + (720,000 − 714,286)원 × 1.2% ≈ 770,069
 *     800,000원 → 800,000 + 50,000 + (800,000 − 714,286)원 × 1.2% ≈ 851,029
 */
export function cardCharge(pay) {
  const paid = Math.max(0, Math.floor(num(pay)))
  // 7% 구간의 결제금액: 월 한도(50,000캐시)에 도달하는 금액까지
  const tierPay = Math.min(paid, CARD_TIER_BONUS_MAX / CARD_BONUS_RATE)
  const over = paid - tierPay // 1.2%가 적용되는 결제분
  const tierBonus = tierPay * CARD_BONUS_RATE
  const overBonus = over * CARD_EXTRA_RATE
  return {
    paid,
    base: Math.round(tierPay), // 7% 적용 결제분 (표시용)
    over: Math.round(over), // 1.2% 적용 결제분 (표시용)
    tierBonus: Math.round(tierBonus),
    overBonus: Math.round(overBonus),
    capped: over > 0, // 7% 추가 충전이 월 한도에 걸렸는지
    cash: Math.round(paid + tierBonus + overBonus),
  }
}

/** 상품권 구매 캐시를 0 ~ 최대값(600,000) 사이로 맞춘다 */
export function clampGiftCash(cash) {
  return Math.min(GIFT_CASH_MAX, Math.max(0, Math.floor(num(cash))))
}

/** 상품권 구매: 구매 캐시 + 할인율(%, 0.1 단위, 0~100%로 제한) → 실제 사용 현금 */
export function giftCardCost(cash, discountPercent) {
  // 부동소수점 오차 방지를 위해 0.1% = 1 단위의 정수로 계산하고, 100% 초과·음수는 범위 안으로 맞춘다
  const tenths = Math.min(1000, Math.max(0, Math.round(num(discountPercent) * 10)))
  return Math.round((Math.max(0, num(cash)) * (1000 - tenths)) / 1000)
}

/** 계산에 쓸 가격 기준(avg|min)의 단가(억). 선택한 기준 값만 쓰며, 0이면 다른 값으로 대신하지 않고 0을 돌려준다. */
export function pickPrice(price, basis) {
  const v = num(basis === 'min' ? price?.min : price?.avg)
  return v > 0 ? v : 0
}

/** 1건 판매 시 수수료를 뺀 메소(억) */
export const netOf = (unit) => unit * (1 - MESO_SELL_FEE)

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b))
const DP_LIMIT = 2_000_000 // 동적계획법 상태 수 상한

/**
 * 구매 계획: 가진 재화(크레딧 또는 캐시)로 살 수 있는 조합 중 수수료 후 총 판매 메소가 최대가 되는 조합.
 * (무제한 배낭 문제 — 가격들의 최대공약수 단위로 동적계획법을 푼다.)
 * best는 효율(수수료 후 메소 ÷ 가격)이 가장 좋은 아이템으로 표시용이다.
 * 예산이 아주 크면 best를 먼저 사 두고 나머지만 동적계획법으로 푼다. 이렇게 해도 최적임이 보장되지 않는
 * 경우(가격들이 서로 나누어떨어지지 않는 큰 값)에는 exact가 false다.
 * items: [{ key, name, price(재화, 정수), unit(억) }] / budget: 가진 재화
 * 반환: { best, plan: [{ ..., count, spent(쓴 재화), netMeso }], leftover, netMeso, exact(총 메소 최대가 보장되는지) }
 */
export function planPurchase(items, budget) {
  // 정수 계산이 정확한 범위로 제한한다 (그보다 큰 값은 부동소수점 오차로 음수 크기의 배열이 만들어진다)
  const total = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(num(budget))))
  // 가격은 정수로 맞춘 뒤 거른다. 반올림해 0이 되는 가격이 남으면 계산이 끝나지 않는다
  const usable = items
    .map((i) => ({ ...i, price: Math.round(i.price) }))
    .filter((i) => i.price > 0 && i.unit > 0)
    // 효율(억/재화 1)은 계산에 쓰는 반올림한 가격으로 구한다. 아래 prebuy는 0번이 정말 효율 1위여야 맞다
    .map((i) => ({ ...i, efficiency: netOf(i.unit) / i.price }))
    .sort((a, b) => b.efficiency - a.efficiency)
  if (usable.length === 0) return { best: null, plan: [], leftover: total, netMeso: 0, exact: true }

  const counts = usable.map(() => 0)
  const g = usable.reduce((acc, i) => gcd(acc, i.price), usable[0].price)
  const cap = Math.floor(total / g)

  const w = usable.map((i) => i.price / g)
  // 효율 1위(0번)가 아닌 품목을 w[0]개 이상 사는 조합은 그중 일부를 1위로 바꿔도 손해가 없다.
  // 따라서 1위가 아닌 품목에 쓰는 양은 bound보다 작고, 그 이상의 예산은 1위로 먼저 채워도 최적이다.
  const bound = w[0] * (Math.max(...w) + 1)
  const range = Math.min(bound, DP_LIMIT)
  const prebuy = cap > range ? Math.floor((cap - range) / w[0]) : 0
  const rest = cap - prebuy * w[0] // 동적계획법으로 풀 양
  let exact = prebuy === 0 || bound <= DP_LIMIT

  if (rest <= DP_LIMIT * 2) {
    const v = usable.map((i) => netOf(i.unit))
    const dp = new Float64Array(rest + 1) // dp[c]: 용량 c 이하로 얻는 최대 메소
    const pick = new Int16Array(rest + 1).fill(-1)
    for (let c = 1; c <= rest; c++) {
      dp[c] = dp[c - 1] // 이 용량을 다 쓰지 않는 경우
      for (let k = 0; k < usable.length; k++) {
        if (w[k] <= c) {
          const cand = dp[c - w[k]] + v[k]
          if (cand > dp[c] + 1e-12) { dp[c] = cand; pick[c] = k }
        }
      }
    }
    // 복원: pick이 -1이면 한 칸 줄인 상태와 같다
    let c = rest
    while (c > 0) {
      if (pick[c] === -1) { c -= 1; continue }
      counts[pick[c]] += 1
      c -= w[pick[c]]
    }
    counts[0] += prebuy
  } else {
    // 가격 자체가 너무 커서 표를 만들 수 없는 경우: 효율 순으로 채우는 근사값
    exact = false
    let remaining = total
    usable.forEach((it, k) => {
      counts[k] = Math.floor(remaining / it.price)
      remaining -= counts[k] * it.price
    })
  }

  const plan = usable
    .map((it, k) => ({ ...it, count: counts[k], spent: counts[k] * it.price, netMeso: counts[k] * netOf(it.unit) }))
    .filter((p) => p.count > 0)
  const spentTotal = plan.reduce((s, p) => s + p.spent, 0)
  return {
    best: usable[0],
    plan,
    leftover: total - spentTotal,
    netMeso: plan.reduce((s, p) => s + p.netMeso, 0),
    exact,
  }
}

/**
 * 구매 계획이 비어 있는 이유. items: [{ price, unit }] / budget: 가진 재화
 * 'unit'     판매가격을 넣은 품목이 하나도 없다
 * 'unpriced' 넣은 품목은 살 수 없지만, 살 수 있는 품목 중에 판매가격을 안 넣은 것이 있다
 * 'short'    재화가 모자라 살 수 있는 것이 없다
 */
export function emptyPlanReason(items, budget) {
  if (!items.some((i) => i.unit > 0)) return 'unit'
  const affordableUnpriced = items.some((i) => !(i.unit > 0) && i.price > 0 && i.price <= num(budget))
  return affordableUnpriced ? 'unpriced' : 'short'
}

/**
 * "합계"의 총 보유 캐시와 실제 사용 현금. 직접 입력한 값(cashManual/spentManual)이 있으면 자동 계산 대신 그 값을 쓴다.
 * 반환: { cash(정수 캐시), spent(원) }
 */
export function resolveTotals({ cashManual, spentManual }, autoCash, autoSpent) {
  return {
    cash: cashManual != null ? Math.max(0, Math.floor(num(cashManual))) : autoCash,
    spent: spentManual != null ? Math.max(0, Math.round(num(spentManual))) : autoSpent,
  }
}

/**
 * "총 판매 메소 최대 조합"을 품목 한 줄처럼 만든다 (5. 최종 결과에서 고를 수 있게).
 * cashItems: [{ cashPrice, unit }] 캐시 품목 / plan: planPurchase 결과 / ctx: { spent, bucketRate, creditMeso }
 * 아무것도 살 수 없으면 결과 대신 안내가 나오도록 needsPurchase를 둔다. perMeso 0이라 자동(최고 효율) 선택 대상은 아니다.
 */
export function evaluateCombo(cashItems, plan, { spent, bucketRate, creditMeso = 0 }) {
  const hasSellPrice = cashItems.some((i) => i.unit > 0)
  const hasPricedItem = cashItems.some((i) => i.unit > 0 && i.cashPrice > 0)
  const totalMeso = plan.netMeso + creditMeso // 크레딧 판매 메소 포함
  const bucketCash = Math.round(totalMeso * bucketRate)
  return {
    item: { key: 'combo', unit: hasSellPrice ? 1 : 0 },
    ev: { count: plan.plan.reduce((sum, x) => sum + x.count, 0), perMeso: 0, totalMeso, bucketCash, profit: bucketCash - spent },
    ready: hasPricedItem && bucketRate > 0,
    needsPurchase: true,
  }
}

/**
 * 체감 구매가(캐시/억) = 캐시 가격 ÷ 판매가격(억): 메소 1억을 사는 데 드는 캐시.
 * 캐시 가격이나 판매가격이 비어 있거나 0이면 계산할 수 없어 null.
 */
export function perceivedPrice(cashPrice, unit) {
  const price = num(cashPrice)
  const u = num(unit)
  return price > 0 && u > 0 ? price / u : null
}

/**
 * 캐시 상품 1종을 가진 캐시로 가능한 만큼 사서 경매장에 팔았을 때의 결과.
 * unit: 선택한 기준 단가(억, 상품 1건 기준). 남는 캐시는 무시한다.
 * ctx: { cash, spent, bucketRate, creditMeso }
 */
export function evaluateCashItem(item, unit, ctx) {
  const { cash, spent, bucketRate, creditMeso = 0 } = ctx
  const count = item.cashPrice > 0 ? Math.floor(cash / item.cashPrice) : 0
  const netMeso = count * netOf(unit)
  const totalMeso = netMeso + creditMeso
  const bucketCash = Math.round(totalMeso * bucketRate)
  return {
    count,
    unit,
    netMeso,
    totalMeso,
    perMeso: perceivedPrice(item.cashPrice, unit) ?? 0, // 체감 구매가: 1억 메소당 캐시
    bucketCash,
    profit: bucketCash - spent,
  }
}

/**
 * 최종 결과로 보여줄 품목을 고른다. 선택한 품목을 다른 품목으로 몰래 바꾸지 않는다.
 * rows: [{ item: { key, unit }, ev: { count, bucketCash }, ready }]
 * selected: 'best'(자동: 체감 구매가가 가장 낮은 품목) 또는 품목 key
 * bucketRate: 메소 시세. 0이면 어느 품목도 계산할 수 없다.
 * 반환: { best, chosen, emptyReason }
 *  - best: 계산 가능하고 1개 이상 살 수 있는 품목 중 가장 효율이 좋은 행 (pickMostEfficient)
 *  - chosen: 화면에 보여줄 행 (보여줄 수 없으면 null)
 *  - emptyReason: chosen이 null인 이유
 *      'unit'  계산 기준 시세가 0 / 'setup' 캐시 가격·메소 시세가 0 / 'cash' 보유 캐시로 살 수 있는 품목이 없음
 */
export function pickResult(rows, selected, bucketRate) {
  const buyable = rows.filter((x) => x.ready && x.ev.count > 0)
  const best = pickMostEfficient(buyable)

  // 선택한 품목이 있으면 그 품목만 보여준다. 계산할 수 없으면 다른 품목으로 대신하지 않고 이유를 알린다.
  const target = selected === 'best' ? null : rows.find((x) => x.item.key === selected)
  if (target) {
    // 조합처럼 "산 것이 있어야" 의미가 있는 항목은 0개면 안내를 보여준다
    if (target.ready && target.needsPurchase && target.ev.count === 0) return { best, chosen: null, emptyReason: 'cash' }
    if (target.ready) return { best, chosen: target, emptyReason: null }
    return { best, chosen: null, emptyReason: target.item.unit > 0 ? 'setup' : 'unit' }
  }

  if (best) return { best, chosen: best, emptyReason: null }
  if (rows.some((x) => x.ready)) return { best, chosen: null, emptyReason: 'cash' }
  return { best, chosen: null, emptyReason: bucketRate > 0 ? 'unit' : 'setup' }
}

/**
 * 효율 비교(정렬용): 체감 구매가(캐시/억)가 낮은 쪽이 앞. 표에 보이는 값처럼 소수 둘째 자리까지 같으면 동률로 보고
 * 현금화 금액이 큰 쪽이 앞. rows: { ev: { perMeso, bucketCash } }
 */
function compareEfficiency(x, y) {
  const diff = roundDecimal(x.ev.perMeso, 2) - roundDecimal(y.ev.perMeso, 2)
  return diff !== 0 ? diff : y.ev.bucketCash - x.ev.bucketCash
}

/** 가장 효율이 좋은 행. 체감 구매가를 계산할 수 없는 행(0)은 제외하며, 고를 행이 없으면 null. 완전 동률이면 앞의 행. */
export function pickMostEfficient(rows) {
  return rows.filter((x) => x.ev.perMeso > 0).sort(compareEfficiency)[0] ?? null
}

/**
 * "4. 손익 계산" 표의 순서: 살 수 있는 품목(계산 가능·1개 이상)을 효율 순으로 놓고 1부터 순위를 매긴다.
 * 순위를 매길 수 없는 품목은 원래 순서대로 뒤에 두고 rank는 null. 반환: 원래 행에 rank를 더한 새 배열.
 */
export function rankByEfficiency(rows) {
  const rankable = (x) => x.ready && x.ev.count > 0 && x.ev.perMeso > 0
  const ranked = rows.filter(rankable).sort(compareEfficiency).map((x, index) => ({ ...x, rank: index + 1 }))
  const others = rows.filter((x) => !rankable(x)).map((x) => ({ ...x, rank: null }))
  return [...ranked, ...others]
}

/**
 * 권장 판매가(억) = 캐시 가격 ÷ 희망 체감 구매가.
 * 희망 체감 구매가는 "메소 1억을 몇 캐시에 산 것과 같게 만들고 싶은지"(캐시/억)이다.
 * 캐시 가격이나 희망 체감 구매가가 비어 있거나 0이면 계산할 수 없어 null.
 */
export function recommendedPrice(cashPrice, desiredPerMeso) {
  const price = num(cashPrice)
  const desired = num(desiredPerMeso)
  if (!(price > 0) || !(desired > 0)) return null
  return price / desired
}

/**
 * "권장 판매가로 설정"에서 입력칸에 넣을 값. 표에 보이는 권장 판매가(억, 소수점 둘째 자리까지 반올림)와 같은 값의 문자열.
 * 권장 판매가를 계산할 수 없거나 반올림하면 0이 되면 null (그 품목은 건드리지 않는다).
 */
export function recommendedPriceInput(cashPrice, desiredPerMeso) {
  const rec = recommendedPrice(cashPrice, desiredPerMeso)
  if (rec == null) return null
  const rounded = roundDecimal(rec, 2)
  return rounded > 0 ? String(rounded) : null
}

/**
 * "권장 판매가로 설정": 판매가격(min)을 각 품목의 권장 판매가로 채운 새 prices와 customItems를 돌려준다.
 * - cashItems: 시세 표의 기본 품목 [{ key, cashPrice }] — 캐시 가격으로 계산
 * - creditItems: 크레딧 표 품목 [{ key, creditPrice, shared }] — 크레딧 가격으로 계산.
 *   shared 품목(로얄스타일·원더베리 낱개)은 시세 표 쪽에서 같은 key로 이미 채우므로 건너뛴다.
 * - customItems: 수동 추가 품목 [{ cashPrice, ... }] — 캐시 가격으로 계산
 * 권장 판매가를 계산할 수 없는 품목은 그대로 두고, 평균가(avg) 등 다른 값은 건드리지 않는다. 입력은 바꾸지 않는다.
 */
export function applyRecommendedMins({ prices, customItems }, desiredPerMeso, cashItems, creditItems) {
  const nextPrices = { ...prices }
  const setMin = (key, price) => {
    const value = recommendedPriceInput(price, desiredPerMeso)
    if (value != null) nextPrices[key] = { ...nextPrices[key], min: value }
  }
  for (const item of cashItems) setMin(item.key, item.cashPrice)
  for (const item of creditItems) {
    if (!item.shared) setMin(item.key, item.creditPrice)
  }
  const nextCustom = customItems.map((c) => {
    const value = recommendedPriceInput(c.cashPrice, desiredPerMeso)
    return value == null ? c : { ...c, min: value }
  })
  return { prices: nextPrices, customItems: nextCustom }
}

export const SEARCH_MIN_MARGIN = 2000 // 검색 최소가격 계산 시 메소 시세에 더하는 값

/**
 * 메이플옥션에서 시세를 찾을 때 쓰는 가격 필터 범위(억).
 * 최대 = 캐시가격 ÷ 메소 시세, 최소 = 캐시가격 ÷ (메소 시세 + 2000)
 * (캐시가격 × 1억 ÷ 메소 시세 메소를 억 단위로 환산한 값)
 */
export function searchRange(cashPrice, bucketRate) {
  const price = num(cashPrice)
  const rate = num(bucketRate)
  if (!(price > 0) || !(rate > 0)) return null
  return { min: price / (rate + SEARCH_MIN_MARGIN), max: price / rate }
}

/**
 * 입력한 시세(억)가 시세 검색 기준 범위(searchRange)를 벗어났는지 판단한다.
 * 입력이 비었거나 0이거나, 범위를 정할 수 없으면(캐시 가격·메소 시세 미설정) 판단하지 않고 false.
 * 범위의 경계값은 범위 안으로 본다.
 */
export function outsideSearchRange(value, range) {
  const v = num(value)
  if (!range || !(v > 0)) return false
  return v < range.min || v > range.max
}

/**
 * 메소마켓 환전: 보유 캐시(메포)를 모두 메소로 바꾸고, 크레딧 판매 메소를 더한다
 * (메포 시세 = 1억 메소당 필요한 메포, 메포 1 : 캐시 1).
 * 합친 메소(억)를 메소 시세(1억당 원)로 현금화했을 때의 금액과 손익을 계산한다.
 * creditMeso: 크레딧 구매 계획의 수수료 후 판매 메소(억). 크레딧이 없으면 0.
 */
export function marketConversion(cash, marketRate, bucketRate, spent, creditMeso = 0) {
  if (!(marketRate > 0)) return null
  const meso = cash / marketRate + creditMeso // 억 (크레딧 판매 메소 포함)
  const bucketCash = Math.round(meso * bucketRate)
  return { meso, bucketCash, profit: bucketCash - spent }
}

/**
 * 손익률(%) = 손익 ÷ 실제 사용 현금 × 100, 소수점 첫째 자리까지 반올림. 이득이면 +, 손해면 −.
 * 실제 사용 현금이 0 이하면 비율을 정할 수 없어 null.
 */
export function profitRate(profit, spent) {
  if (!(spent > 0)) return null
  return roundDecimal((profit / spent) * 100, 1)
}

export const fmt = (n) => Math.round(n).toLocaleString('ko-KR')
/**
 * 소수점 아래 digits자리까지 반올림한다 (기본 2자리 = 셋째 자리에서 반올림, 5는 올림).
 * 1.255 같은 값이 부동소수점 오차로 1.25가 되지 않도록 지수 표기로 자릿수를 옮겨 계산한다.
 */
export function roundDecimal(n, digits = 2) {
  if (!Number.isFinite(n)) return 0
  if (String(n).includes('e')) return Number(n.toFixed(digits)) // 아주 작거나 큰 수는 표기법이 달라 기본 방식 사용
  const sign = n < 0 ? -1 : 1
  return sign * Number(`${Math.round(Number(`${Math.abs(n)}e${digits}`))}e-${digits}`) || 0
}

/** 억 단위 메소 표시: 소수점 둘째 자리까지 (셋째 자리에서 반올림), 불필요한 0은 생략 */
export const fmtEok = (n, digits = 2) =>
  roundDecimal(n, digits).toLocaleString('ko-KR', { minimumFractionDigits: 0, maximumFractionDigits: digits })
