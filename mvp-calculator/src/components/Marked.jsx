/**
 * 문자열 안의 {{...}} 부분을 주황색(.ref)으로 보여 주는 작은 도우미. 설명 문구에서 섹션·박스 제목을 가리킬 때 쓴다.
 * 예) <Marked text="{{1. 재화 설정}}에 넣은 값" /> → "1. 재화 설정"만 주황색
 */
export default function Marked({ text }) {
  const parts = text.split(/\{\{(.+?)\}\}/g) // 짝수 번째는 일반 글, 홀수 번째는 강조할 제목
  return parts.map((part, i) => (i % 2 === 1 ? <span key={i} className="ref">{part}</span> : part))
}
