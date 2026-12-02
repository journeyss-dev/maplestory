import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { tourScrollTop } from './tourMath.js'
import Marked from './Marked.jsx'
import { useFocusTrap } from '../hooks/useFocusTrap.js'

const TOUR_ANIM_MS = 250 // 닫힐 때 페이드 아웃이 끝나길 기다리는 시간 (styles/index.css의 tour 애니메이션과 맞춘다)
const SPOT_PAD = 8 // 강조 상자가 대상보다 바깥으로 나오는 여백(px)
const TOP_BAR = 64 // 화면 위쪽에서 헤더에 가려지는 높이(px)

// 대상이 화면 한가운데 점에서 시작해 퍼지도록 첫 강조 상자 위치를 만든다
const initialSpot = () => ({
  top: window.scrollY + window.innerHeight / 2, left: window.innerWidth / 2, width: 0, height: 0, visible: false, fixed: false,
})

/**
 * 단계별 사용법 안내. 대상 요소를 주황 테두리로 비추고 나머지는 어둡게 한 뒤, 아래 카드에 설명을 보여준다.
 * 단계가 바뀌면 강조 상자가 부드럽게 옮겨 가고 화면이 대상으로 스크롤된다.
 * 사용자는 "그만보기"(언제든), Esc, 이전(1단계에서는 숨김)/다음 버튼과 ←/→ 키로 조작한다. 안내 중에는 아래 화면 조작과 스크롤을 막는다.
 *
 * steps: [{ target?, title, body, fixed? }]
 *   target: 비출 요소의 CSS 선택자 (없으면 화면 전체를 어둡게 하고 카드만 보여준다)
 *   fixed: 헤더처럼 스크롤해도 화면에 고정된 요소면 true
 * onClose: 안내가 끝나고(페이드 아웃 후) 호출된다
 */
export default function Tour({ steps, onClose }) {
  const [index, setIndex] = useState(0)
  const [closing, setClosing] = useState(false)
  const [spot, setSpot] = useState(initialSpot)
  const cardRef = useRef(null)
  const closeTimer = useRef(null)
  const rootRef = useRef(null)
  useFocusTrap(rootRef) // Tab으로 뒤의 화면을 조작하지 못하게
  const step = steps[index]
  const isLast = index === steps.length - 1

  // 이벤트 핸들러가 항상 최신 상태를 쓰도록 ref에 담아 둔다
  const actions = useRef({})
  actions.current.close = () => {
    if (closeTimer.current) return // 이미 닫는 중
    setClosing(true)
    closeTimer.current = setTimeout(onClose, TOUR_ANIM_MS)
  }
  actions.current.go = (delta) => setIndex((i) => Math.min(steps.length - 1, Math.max(0, i + delta)))

  // 열려 있는 동안: 키보드 조작 + 사용자의 스크롤 잠금 (스크립트가 하는 스크롤은 그대로 동작).
  // 페이지 맨 아래 대상도 설명 카드에 가리지 않게 스크롤할 수 있도록, 안내 중에는 아래쪽 여백을 늘린다(tour-open 클래스).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') actions.current.close()
      else if (e.key === 'ArrowRight') actions.current.go(1)
      else if (e.key === 'ArrowLeft') actions.current.go(-1)
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    document.body.classList.add('tour-open')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      document.body.classList.remove('tour-open')
      clearTimeout(closeTimer.current)
    }
  }, [])

  // 단계가 바뀌면: 강조 상자를 대상 위치로 옮기고, 대상이 잘 보이도록 스크롤한다
  useLayoutEffect(() => {
    const el = step.target ? document.querySelector(step.target) : null
    if (!el) {
      setSpot((s) => ({ ...s, visible: false })) // 대상이 없으면 강조 상자를 숨기고 전체를 어둡게
      return undefined
    }

    // 강조 상자는 문서 좌표(스크롤해도 같이 움직임)로 둔다. 화면에 고정된 요소(fixed)만 화면 좌표를 쓴다.
    const place = () => {
      const r = el.getBoundingClientRect()
      const dx = step.fixed ? 0 : window.scrollX
      const dy = step.fixed ? 0 : window.scrollY
      setSpot({
        top: r.top + dy - SPOT_PAD, left: r.left + dx - SPOT_PAD,
        width: r.width + SPOT_PAD * 2, height: r.height + SPOT_PAD * 2, visible: true, fixed: !!step.fixed,
      })
    }
    place()

    const r = el.getBoundingClientRect()
    const top = step.fixed ? 0 : tourScrollTop({
      docTop: r.top + window.scrollY - SPOT_PAD, height: r.height + SPOT_PAD * 2, viewportH: window.innerHeight,
      topBar: TOP_BAR, cardH: cardRef.current?.offsetHeight ?? 220, gap: 12,
    })
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' })

    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [step])

  return createPortal(
    <div ref={rootRef} className={`tour${closing ? ' closing' : ''}`} role="dialog" aria-modal="true" aria-label="사용법 안내">
      <div className="tour-block" /> {/* 아래 화면 클릭을 막는 투명 막 */}
      <div className={`tour-dim${spot.visible ? ' off' : ''}`} />
      <div
        className={`tour-spot${spot.fixed ? ' fixed' : ''}${spot.visible ? '' : ' off'}`}
        style={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height }}
      />
      <div className="tour-card" key={index} ref={cardRef}>
        <div className="tour-head">
          <span className="tour-count">사용법 {index + 1} / {steps.length}</span>
          <button type="button" className="tour-stop" onClick={() => actions.current.close()}>그만보기</button>
        </div>
        <div className="tour-progress"><span style={{ width: `${((index + 1) / steps.length) * 100}%` }} /></div>
        <h3>{step.title}</h3>
        <p><Marked text={step.body} /></p>
        <div className="tour-actions">
          {index > 0 && <button type="button" className="btn secondary" onClick={() => actions.current.go(-1)}>이전</button>}
          <button type="button" className="btn" autoFocus onClick={() => (isLast ? actions.current.close() : actions.current.go(1))}>
            {isLast ? '끝내기' : '다음'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
