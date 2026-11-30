// 계산기 상태 로직 (React 비의존, 순수 함수) — reducer로 사용한다.

export const SYMBOL = { '+': '+', '-': '−', '*': '×', '/': '÷' }

export const initialState = { current: '0', prev: null, op: null, fresh: false }

export function compute(a, b, op) {
  const x = parseFloat(a)
  const y = parseFloat(b)
  let r
  switch (op) {
    case '+': r = x + y; break
    case '-': r = x - y; break
    case '*': r = x * y; break
    case '/':
      if (y === 0) return 'Error'
      r = x / y
      break
    default: return String(y)
  }
  return String(parseFloat(r.toPrecision(12)))
}

const reset = (s) => (s.current === 'Error' || s.fresh ? { ...s, current: '0', fresh: false } : s)

export function reducer(state, action) {
  switch (action.type) {
    case 'num': {
      const s = reset(state)
      return { ...s, current: s.current === '0' ? action.value : s.current + action.value }
    }
    case 'dot': {
      const s = reset(state)
      return s.current.includes('.') ? s : { ...s, current: s.current + '.' }
    }
    case 'op': {
      if (state.current === 'Error') return state
      const current = state.op && !state.fresh ? compute(state.prev, state.current, state.op) : state.current
      if (current === 'Error') return { ...initialState, current }
      return { current: '0', prev: current, op: action.value, fresh: false }
    }
    case 'equals': {
      if (!state.op) return state
      return { current: compute(state.prev, state.current, state.op), prev: null, op: null, fresh: true }
    }
    case 'percent':
      return state.current === 'Error' ? state : { ...state, current: String(parseFloat(state.current) / 100) }
    case 'back':
      return { ...state, current: state.current.length > 1 && state.current !== 'Error' ? state.current.slice(0, -1) : '0' }
    case 'clear':
      return initialState
    default:
      return state
  }
}
