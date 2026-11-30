import { Link } from 'react-router-dom'
import { TOOLS } from '../tools.js'

export default function Home() {
  return (
    <>
      <h1>JourneyssMapleStory</h1>
      <p className="muted">메이플스토리 관련 계산 도구 모음입니다.</p>
      <div className="tool-grid">
        {TOOLS.map((t) => (
          <Link key={t.path} to={t.path} className="card tool-card">
            <strong>{t.title}</strong>
            <span className="muted">{t.description}</span>
          </Link>
        ))}
      </div>
    </>
  )
}
