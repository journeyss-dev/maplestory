import { useEffect, useRef, useState } from 'react'

const FOCUSABLE = 'a[href], button, input, textarea, select, [tabindex]:not([tabindex="-1"])'

/**
 * 창(모달·안내)이 떠 있는 동안 Tab 이동을 창 안에 가두고, 닫히면 열기 전에 있던 곳으로 포커스를 돌려준다.
 * ref: 창의 바깥 요소
 */
export function useFocusTrap(ref) {
  const [opener] = useState(() => document.activeElement) // 창이 그려지기 전의 포커스 (창을 연 버튼)
  // effect가 다시 실행될 때(개발 모드의 StrictMode) autoFocus로 잡았던 자리를 되찾기 위한 기억
  const lastInside = useRef(null)

  useEffect(() => {
    const root = ref.current
    const focusables = () => [...root.querySelectorAll(FOCUSABLE)]
      .filter((el) => !el.disabled && !el.closest('[inert]') && el.getClientRects().length > 0)
    if (!root.contains(document.activeElement)) {
      const target = lastInside.current?.isConnected ? lastInside.current : focusables()[0]
      target?.focus({ preventScroll: true })
    }

    const onKey = (e) => {
      if (e.key !== 'Tab') return
      const items = focusables()
      if (items.length === 0) { e.preventDefault(); return }
      const edge = e.shiftKey ? items[0] : items[items.length - 1]
      const wrapTo = e.shiftKey ? items[items.length - 1] : items[0]
      // 끝에서 더 가거나 창 밖에 있으면 반대쪽 끝으로 보낸다
      if (document.activeElement === edge || !root.contains(document.activeElement)) {
        e.preventDefault()
        wrapTo.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (root.contains(document.activeElement)) lastInside.current = document.activeElement
      opener?.focus?.({ preventScroll: true })
    }
  }, [ref, opener])
}
