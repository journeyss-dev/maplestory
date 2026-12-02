import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFocusTrap } from '../hooks/useFocusTrap.js'

// 닫을 때 페이드 아웃이 끝날 때까지 기다리는 시간. styles/index.css의 modal 애니메이션 시간(0.2s)과 맞춘다.
const MODAL_ANIM_MS = 200

/**
 * 공용 모달 창. 열릴 때 페이드 인, 닫을 때 페이드 아웃 한 뒤 사라진다(onClose는 애니메이션이 끝난 뒤 호출).
 * 배경 클릭, Esc, 닫기(×) 버튼으로 닫을 수 있고, 열려 있는 동안 본문 스크롤을 잠근다.
 * Tab 이동은 창 안에 머물고, 닫히면 창을 연 곳으로 포커스가 돌아간다.
 * props: title(창 제목), onClose(닫힘이 끝났을 때), children(본문), headerExtra(제목 줄 오른쪽, 닫기 버튼 앞에 둘 요소. 선택)
 */
export default function Modal({ title, onClose, children, headerExtra }) {
  const titleId = useId()
  const [closing, setClosing] = useState(false)
  const closeTimer = useRef(null)
  const dialogRef = useRef(null)
  useFocusTrap(dialogRef)
  // 이벤트 핸들러가 항상 최신 onClose를 쓰도록 ref에 담는다
  const requestClose = useRef(null)
  requestClose.current = () => {
    if (closeTimer.current) return // 이미 닫는 중
    setClosing(true)
    closeTimer.current = setTimeout(onClose, MODAL_ANIM_MS)
  }

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') requestClose.current() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden' // 스크롤바가 사라져도 화면이 밀리지 않도록 html에 scrollbar-gutter를 둔다
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      clearTimeout(closeTimer.current)
    }
  }, [])

  return createPortal(
    <div
      className={`modal-backdrop${closing ? ' closing' : ''}`}
      onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose.current() }}
    >
      <div ref={dialogRef} className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="modal-head">
          <h2 id={titleId}>{title}</h2>
          {headerExtra && <div className="head-extra">{headerExtra}</div>}
          <button type="button" className="icon-btn" aria-label="닫기" onClick={() => requestClose.current()} autoFocus>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
