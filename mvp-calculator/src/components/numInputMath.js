// 숫자 입력칸(NumInput)의 −/+ 계산. 화면과 무관한 순수 계산이라 따로 두고 테스트한다.

/**
 * 현재 값에서 dir(+1/−1) 방향으로 step만큼 바꾼 값을 돌려준다.
 * 0 아래로는 내려가지 않고, max가 있으면 max를 넘지 않는다. (0.1처럼 소수 단위도 오차 없이 계산한다)
 * value: 현재 입력(문자열 또는 숫자, 비어 있으면 0)
 */
export function stepValue(value, dir, step, max) {
  const current = parseFloat(value)
  const base = Number.isFinite(current) ? current : 0
  const next = Math.round((base + dir * step) * 1e6) / 1e6
  return Math.min(max ?? Infinity, Math.max(0, next))
}
