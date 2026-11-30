// MVP 계산기 순수 계산 로직 (React 비의존). 금액 단위: 원 / 캐시 / 크레딧, 메소는 "억" 단위.

export const CARD_BONUS_RATE = 0.07 // 카드결제 추가 충전율 (CARD_TIER_LIMIT까지)
export const CARD_TIER_LIMIT = 720000 // 이 금액까지는 7%, 초과분은 아래 비율로 충전(원)
export const CARD_EXTRA_RATE = 0.012 // CARD_TIER_LIMIT 초과분의 추가 충전율
export const GIFT_CASH_MAX = 600000 // 상품권으로 구매할 수 있는 최대 캐시
export const MESO_SELL_FEE = 0.03 // 경매장 판매 수수료
export const GIFT_DISCOUNT_DEFAULT = 6 // 상품권 기본 할인율(%)

export const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''))
  return Number.isFinite(n) ? n : 0
}

/**
 * 카드결제: 결제금액 → 실제 충전 캐시.
 * 720,000원까지는 7% 추가 충전, 초과한 금액에는 1.2% 추가 충전을 적용한다.
 * (예: 800,000원 → 720,000×1.07 + 80,000×1.012 = 851,360)
 */
export function cardCharge(pay) {
  const paid = Math.max(0, Math.floor(num(pay)))
  const base = Math.min(paid, CARD_TIER_LIMIT)
  const over = paid - base
  return {
    paid,
    base, // 7% 적용 금액
    over, // 1.2% 적용 금액 (초과분)
    cash: Math.round(base * (1 + CARD_BONUS_RATE) + over * (1 + CARD_EXTRA_RATE)),
  }
}

/** 상품권 구매 캐시를 0 ~ 최대값(600,000) 사이로 맞춘다 */
export function clampGiftCash(cash) {
  return Math.min(GIFT_CASH_MAX, Math.max(0, Math.floor(num(cash))))
}

/** 상품권 구매: 구매 캐시 + 할인율(%, 0.1 단위) → 실제 사용 현금 */
export function giftCardCost(cash, discountPercent) {
  const tenths = Math.round(num(discountPercent) * 10) // 부동소수점 오차 방지: 0.1% = 1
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
const DP_LIMIT = 2_000_000 // 동적계획법 상태 수 상한 (초과하면 효율 순 탐욕법으로 대체)

/**
 * 크레딧 구매 계획: 보유 크레딧으로 살 수 있는 조합 중 수수료 후 총 판매 메소가 최대가 되는 조합.
 * (무제한 배낭 문제 — 가격들의 최대공약수 단위로 동적계획법을 푼다.)
 * best는 효율(수수료 후 메소 ÷ 크레딧 가격)이 가장 좋은 아이템으로 표시용이다.
 * items: [{ key, name, price(크레딧, 정수), unit(억) }]
 */
export function planCredit(items, credit) {
  const total = Math.max(0, Math.floor(num(credit)))
  const usable = items
    .filter((i) => i.price > 0 && i.unit > 0)
    .map((i) => ({ ...i, price: Math.round(i.price), efficiency: netOf(i.unit) / i.price })) // 억/크레딧
    .sort((a, b) => b.efficiency - a.efficiency)
  if (usable.length === 0) return { best: null, plan: [], leftover: total, netMeso: 0 }

  const counts = usable.map(() => 0)
  const g = usable.reduce((acc, i) => gcd(acc, i.price), usable[0].price)
  const cap = Math.floor(total / g)

  if (cap <= DP_LIMIT) {
    const w = usable.map((i) => i.price / g)
    const v = usable.map((i) => netOf(i.unit))
    const dp = new Float64Array(cap + 1) // dp[c]: 용량 c 이하로 얻는 최대 메소
    const pick = new Int16Array(cap + 1).fill(-1)
    for (let c = 1; c <= cap; c++) {
      dp[c] = dp[c - 1] // 이 용량을 다 쓰지 않는 경우
      for (let k = 0; k < usable.length; k++) {
        if (w[k] <= c) {
          const cand = dp[c - w[k]] + v[k]
          if (cand > dp[c] + 1e-12) { dp[c] = cand; pick[c] = k }
        }
      }
    }
    // 복원: pick이 -1이면 한 칸 줄인 상태와 같다
    let c = cap
    while (c > 0) {
      if (pick[c] === -1) { c -= 1; continue }
      counts[pick[c]] += 1
      c -= w[pick[c]]
    }
  } else {
    let remaining = total
    usable.forEach((it, k) => {
      counts[k] = Math.floor(remaining / it.price)
      remaining -= counts[k] * it.price
    })
  }

  const plan = usable
    .map((it, k) => ({ ...it, count: counts[k], spentCredit: counts[k] * it.price, netMeso: counts[k] * netOf(it.unit) }))
    .filter((p) => p.count > 0)
  const spent = plan.reduce((s, p) => s + p.spentCredit, 0)
  return {
    best: usable[0],
    plan,
    leftover: total - spent,
    netMeso: plan.reduce((s, p) => s + p.netMeso, 0),
  }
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
    perMeso: unit > 0 ? item.cashPrice / unit : 0, // 체감 구매가: 1억 메소당 캐시
    bucketCash,
    profit: bucketCash - spent,
  }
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
 * 메소마켓 환전: 보유 캐시를 모두 메소로 바꾼다 (메소마켓 시세 = 1억 메소당 필요한 캐시, 캐시 1 : 현금 1).
 * 환전한 메소를 메소 시세(1억당 원)로 현금화했을 때의 금액과 손익을 계산한다.
 */
export function marketConversion(cash, marketRate, bucketRate, spent) {
  if (!(marketRate > 0)) return null
  const meso = cash / marketRate // 억
  const bucketCash = Math.round(meso * bucketRate)
  return { meso, bucketCash, profit: bucketCash - spent }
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
