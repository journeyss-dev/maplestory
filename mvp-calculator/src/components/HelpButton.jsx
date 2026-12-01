/**
 * 항목 옆에 두는 작은 "?" 아이콘 버튼. 누르면 onClick으로 설명 창 등을 연다.
 * label: 스크린 리더용 이름 (예: "충전 캐시 계산 설명 보기")
 */
export default function HelpButton({ label, onClick }) {
  return (
    <button type="button" className="help-btn" aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 9.2a3 3 0 1 1 4.6 2.5c-1 .6-1.6 1.2-1.6 2.3" />
        <path d="M12 18.2h.01" />
      </svg>
    </button>
  )
}
