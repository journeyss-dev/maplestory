// 메이플옥션 시세 자동 갱신 (사전 구현).
// 메이플옥션 API가 제공되기 전까지는 AUCTION_API_READY = false 이며, 새로고침 버튼은 안내 문구만 보여준다.
// API가 생기면 fetchAuctionPrices만 구현하고 AUCTION_API_READY를 true로 바꾸면 된다.
import { searchRange, roundDecimal } from './calc.js'

export const AUCTION_API_READY = false
export const NOT_READY_MESSAGE = '메이플 옥션 API 기능이 추가되면 구현될 기능입니다.'

/**
 * 검색 요청 목록 만들기.
 * - 같은 key는 한 번만 검색한다 (로얄스타일/원더베리 낱개는 캐시·크레딧 표가 공유).
 * - 가격 필터(억): 최대 = 가격 ÷ 메소 시세, 최소 = 가격 ÷ (메소 시세 + 2000). 가격은 캐시 가격(크레딧 전용 아이템은 크레딧 가격).
 * - 검색명은 괄호 부분을 뺀 정확한 아이템 이름. 수동 추가 품목은 입력한 이름 그대로 사용한다.
 */
export function buildSearchRequests({ auctionItems, creditItems, customItems, bucketRate }) {
  const requests = new Map()
  const add = (key, name, price, custom = false) => {
    if (requests.has(key)) return
    const range = searchRange(price, bucketRate)
    requests.set(key, {
      key,
      name: String(name ?? '').trim(),
      custom,
      min: range?.min ?? null,
      max: range?.max ?? null,
    })
  }
  auctionItems.forEach((i) => add(i.key, i.searchName, i.cashPrice))
  creditItems.forEach((i) => add(i.key, i.searchName, i.creditPrice))
  customItems.forEach((c) => add(c.id, c.name, c.cashPrice, true))
  return [...requests.values()]
}

/**
 * 메이플옥션에서 시세를 가져온다. API 제공 후 구현.
 * 반환: { [key]: { lowest: 현재 최저가(억), avg20: 최근 20건 평균(억) } | null }  (검색 결과가 없으면 null)
 */
// eslint-disable-next-line no-unused-vars
export async function fetchAuctionPrices(requests) {
  throw new Error(NOT_READY_MESSAGE)
}

const round2 = (n) => String(roundDecimal(n, 2)) // 소수점 셋째 자리에서 반올림

/**
 * 조회 결과를 입력 상태에 반영한다.
 * 검색되지 않은 수동 추가 품목은 unresolvedCustom에 이름을 모아 "정확한 이름 입력" 안내에 쓴다.
 */
export function applyAuctionResults(form, results) {
  const prices = { ...form.prices }
  for (const key of Object.keys(prices)) {
    const r = results[key]
    if (r) prices[key] = { min: round2(r.lowest), avg: round2(r.avg20) }
  }
  const unresolvedCustom = []
  const customItems = form.customItems.map((c) => {
    const r = results[c.id]
    if (!r) { unresolvedCustom.push(c.name?.trim() || '(이름 없음)'); return c }
    return { ...c, min: round2(r.lowest), avg: round2(r.avg20) }
  })
  return { form: { ...form, prices, customItems }, unresolvedCustom }
}
