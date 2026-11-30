import { useLayoutEffect, useRef } from 'react'

// 숫자와 소수점 하나만 남긴다.
function clean(s) {
  let out = ''
  let dot = false
  for (const ch of s) {
    if (ch >= '0' && ch <= '9') out += ch
    else if (ch === '.' && !dot) { out += ch; dot = true }
  }
  return out
}

/** 원본 문자열("1234.5") → 표시용 문자열("1,234.5"). 소수 입력 중인 "12."도 유지한다. */
export function formatRaw(raw) {
  if (raw === '' || raw == null) return ''
  const [int, dec] = String(raw).split('.')
  const head = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return dec === undefined ? head : `${head || '0'}.${dec}`
}

const toNumber = (raw) => {
  const n = parseFloat(raw)
  return Number.isFinite(n) ? n : 0
}

/**
 * 1,000 단위 콤마가 자동으로 찍히는 숫자 입력칸. value/onChange는 콤마 없는 원본 문자열을 주고받는다.
 * step: 지정하면 −/+ 버튼과 ↑↓ 키로 해당 단위만큼 증감한다.
 * warnAbove: 이 값을 넘으면 빨간색으로 표시한다.
 * max: 입력할 수 있는 최댓값. 넘는 값을 입력하면 max로 맞춘다.
 */
export default function NumInput({ value, onChange, step, warnAbove, max, suffix, className = '', ...rest }) {
  const ref = useRef(null)
  const caret = useRef(null) // 입력 직후 커서 앞에 있던 "숫자 개수"

  const display = formatRaw(value)

  useLayoutEffect(() => {
    const el = ref.current
    if (el && caret.current != null && document.activeElement === el) {
      let seen = 0
      let pos = 0
      while (pos < el.value.length && seen < caret.current) {
        if (el.value[pos] !== ',') seen += 1
        pos += 1
      }
      el.setSelectionRange(pos, pos)
    }
    caret.current = null
  })

  const handleChange = (e) => {
    const el = e.target
    const before = el.value.slice(0, el.selectionStart ?? el.value.length)
    caret.current = [...before].filter((c) => c !== ',').length // 콤마를 뺀 글자 수(소수점 포함)
    const next = clean(el.value)
    // max가 있으면 그 값을 넘는 입력은 max로 맞춘다
    onChange(max != null && toNumber(next) > max ? String(max) : next)
  }

  const bump = (dir) => {
    const next = Math.max(0, Math.round((toNumber(value) + dir * step) * 1e6) / 1e6)
    onChange(String(next))
  }

  const bad = warnAbove != null && toNumber(value) > warnAbove

  return (
    <span className={`numinput ${className}`}>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={bad ? 'bad' : ''}
        title={bad ? `${warnAbove.toLocaleString('ko-KR')}을(를) 넘는 값입니다. 단위(억)를 확인하세요.` : undefined}
        value={display}
        onChange={handleChange}
        onKeyDown={step ? (e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); bump(1) }
          if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1) }
        } : undefined}
        {...rest}
      />
      {step && (
        <>
          <button type="button" className="step" aria-label="감소" onClick={() => bump(-1)}>−</button>
          <button type="button" className="step" aria-label="증가" onClick={() => bump(1)}>+</button>
        </>
      )}
      {suffix && <em>{suffix}</em>}
    </span>
  )
}
