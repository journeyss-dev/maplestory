import { useEffect, useState } from 'react'
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import { useTheme } from '../hooks/useTheme.js'
import { TOOLS } from '../tools.js'

export const SITE_NAME = 'JourneyssMapleStory'

const Sun = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
)
const Moon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
  </svg>
)

const Brand = ({ onClick }) => (
  <Link to="/" className="brand" onClick={onClick}>
    <img src={`${import.meta.env.BASE_URL}apple-touch-icon.png`} alt="" className="brand-icon" width="28" height="28" />
    <span>{SITE_NAME}</span>
  </Link>
)

export default function Layout() {
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)
  const [headerSlot, setHeaderSlot] = useState(null) // 페이지가 헤더에 버튼을 넣을 자리
  const { pathname } = useLocation()
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) { setLastPath(pathname); setOpen(false) } // 이동하면 모바일 메뉴 닫기

  // 메뉴가 열려 있는 동안: Esc를 누르거나 서랍 밖(헤더 버튼 포함)을 누르면 닫는다.
  // 헤더는 배경 막보다 위에 있고 페이지가 넣은 버튼은 portal이라, DOM 이벤트로 직접 확인한다
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    const onClick = (e) => { if (!e.target.closest('#site-nav')) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('click', onClick, true)
    }
  }, [open])

  return (
    <div className="shell">
      <header className="topbar">
        <button type="button" className="icon-btn menu-btn" aria-label="메뉴 열기" aria-expanded={open}
          aria-controls="site-nav" onClick={() => setOpen(true)}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <Brand />
        <nav id="site-nav" className={`nav${open ? ' open' : ''}`} aria-label="주 메뉴">
          <div className="drawer-head">
            <Brand onClick={() => setOpen(false)} />
            <button type="button" className="icon-btn" aria-label="메뉴 닫기" onClick={() => setOpen(false)}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          {/* 지금 보는 페이지를 누르면 주소가 안 바뀌므로 여기서도 메뉴를 닫는다 */}
          <NavLink to="/" end onClick={() => setOpen(false)}>홈</NavLink>
          {TOOLS.map((t) => (
            <NavLink key={t.path} to={t.path} onClick={() => setOpen(false)}>{t.title}</NavLink>
          ))}
        </nav>
        <div className="header-actions" ref={setHeaderSlot} />
        <button type="button" className="icon-btn theme-btn" onClick={toggle}
          aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
          title={theme === 'dark' ? '라이트 모드' : '다크 모드'}>
          {theme === 'dark' ? <Sun /> : <Moon />}
        </button>
      </header>
      {open && <div className="backdrop" onClick={() => setOpen(false)} aria-hidden="true" />}
      <main className="content">
        <Outlet context={{ headerSlot }} />
      </main>
    </div>
  )
}
