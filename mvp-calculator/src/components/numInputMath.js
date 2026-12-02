// 숫자 입력칸(NumInput)의 입력 정리와 −/+ 계산. 화면과 무관한 순수 계산이라 따로 두고 테스트한다.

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

/**
 * 입력한 글자에서 숫자와 소수점 하나만 남긴다. 소수점으로 시작하면 앞에 0을 붙인다
 * (".5"를 그대로 두면 표시를 거치며 "5"가 되어 10배 틀린다).
 * integer: 정수만 받는 칸. 소수점부터 뒤는 버린다 (붙여 넣은 "1.5" → "1").
 */
export function cleanNumberText(text, integer = false) {
  let out = ''
  let dot = false
  for (const ch of integer ? text.split('.')[0] : text) {
    if (ch >= '0' && ch <= '9') out += ch
    else if (ch === '.' && !dot) { out += ch; dot = true }
  }
  return out.startsWith('.') ? `0${out}` : out
}
