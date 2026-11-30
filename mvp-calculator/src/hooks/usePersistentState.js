import { useEffect, useState } from 'react'

// localStorage에 값을 저장하는 useState. 저장소를 못 쓰는 환경에서도 동작한다.
export function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      if (raw !== null) return JSON.parse(raw)
    } catch { /* 무시 */ }
    return initial
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* 무시 */ }
  }, [key, value])
  return [value, setValue]
}
