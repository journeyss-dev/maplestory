import { useLayoutEffect, useRef } from 'react'
import { stepValue } from './numInputMath.js'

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
 * warn: 경고 문구. 비어 있지 않으면 입력칸을 빨간색으로 표시하고 이 문구를 툴팁으로 보여준다.
 * max: 입력할 수 있는 최댓값. 넘는 값을 입력하면 max로 맞춘다.
 */
export default function NumInput({ value, onChange, step, warn, max, suffix, className = '', ...rest }) {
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

  const bump = (dir) => onChange(String(stepValue(value, dir, step, max)))


  return (
    <span className={`numinput ${className}`}>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={warn ? 'bad' : ''}
        title={warn || undefined}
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
          <button type="button" className="step" aria-label="감소" onClick={() => bump(-1)}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
          </button>
          <button type="button" className="step" aria-label="증가" onClick={() => bump(1)}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
          </button>
        </>
      )}
      {suffix && <em>{suffix}</em>}
    </span>
  )
}
