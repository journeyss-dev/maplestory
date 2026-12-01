import { Link } from 'react-router-dom'
import { TOOLS } from '../tools.js'

export default function Home() {
  return (
    <>
      <h1>JourneyssMapleStory</h1>
      <p className="muted">여정쓰의 메이플 놀이터</p>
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
