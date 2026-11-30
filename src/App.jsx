import { useEffect, useReducer } from 'react'
import { reducer, initialState, SYMBOL } from './calculator.js'

const KEYS = [
  { label: 'AC', action: { type: 'clear' }, cls: 'fn' },
  { label: '⌫', action: { type: 'back' }, cls: 'fn' },
  { label: '%', action: { type: 'percent' }, cls: 'fn' },
  { label: '÷', action: { type: 'op', value: '/' }, cls: 'op' },
  ...['7', '8', '9'].map((n) => ({ label: n, action: { type: 'num', value: n } })),
  { label: '×', action: { type: 'op', value: '*' }, cls: 'op' },
  ...['4', '5', '6'].map((n) => ({ label: n, action: { type: 'num', value: n } })),
  { label: '−', action: { type: 'op', value: '-' }, cls: 'op' },
  ...['1', '2', '3'].map((n) => ({ label: n, action: { type: 'num', value: n } })),
  { label: '+', action: { type: 'op', value: '+' }, cls: 'op' },
  { label: '0', action: { type: 'num', value: '0' }, cls: 'zero' },
  { label: '.', action: { type: 'dot' } },
  { label: '=', action: { type: 'equals' }, cls: 'eq' },
]

function keyToAction(e) {
  const k = e.key
  if (/^[0-9]$/.test(k)) return { type: 'num', value: k }
  if (k === '.') return { type: 'dot' }
  if ('+-*/'.includes(k)) return { type: 'op', value: k }
  if (k === 'Enter' || k === '=') return { type: 'equals' }
  if (k === 'Backspace') return { type: 'back' }
  if (k === 'Escape') return { type: 'clear' }
  if (k === '%') return { type: 'percent' }
  return null
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState)

  useEffect(() => {
    const onKey = (e) => {
      const action = keyToAction(e)
      if (!action) return
      e.preventDefault()
      dispatch(action)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <main className="calc">
      <div className="display">
        <div className="expr">{state.op ? `${state.prev} ${SYMBOL[state.op]}` : ''}</div>
        <div className="result">{state.current}</div>
      </div>
      <div className="keys">
        {KEYS.map((k) => (
          <button key={k.label} className={k.cls} onClick={() => dispatch(k.action)}>
            {k.label}
          </button>
        ))}
      </div>
    </main>
  )
}
