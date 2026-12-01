/**
 * 항목 옆에 두는 작은 "?" 버튼. 누르면 onClick으로 설명 창 등을 연다.
 * label: 스크린 리더용 이름 (예: "충전 캐시 계산 설명 보기")
 */
export default function HelpButton({ label, onClick }) {
  return (
    <button type="button" className="help-btn" aria-label={label} title={label} onClick={onClick}>
      ?
    </button>
  )
}
