import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages(프로젝트 사이트)는 https://<계정>.github.io/maplestory/ 아래에 배포되므로
// 빌드와 빌드 결과 미리보기(vite preview)에서만 base를 /maplestory/ 로 둔다.
// 개발 서버(npm run dev)는 기존처럼 / 에서 동작한다.
const PAGES_BASE = '/maplestory/'
const isPreview = process.argv.includes('preview')

export default defineConfig(({ command }) => ({
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  plugins: [react()],
}))
