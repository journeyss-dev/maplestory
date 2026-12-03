import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useOutletContext } from 'react-router-dom'
import { usePersistentState } from '../../hooks/usePersistentState.js'
import NumInput from '../../components/NumInput.jsx'
import Modal from '../../components/Modal.jsx'
import Tour from '../../components/Tour.jsx'
import HelpButton from '../../components/HelpButton.jsx'
import {
  num, cardCharge, giftCardCost, pickPrice, planPurchase, evaluateCashItem, pickResult, marketConversion, searchRange, outsideSearchRange, resolveTotals, evaluateCombo, emptyPlanReason, recommendedPrice, applyRecommendedMins, perceivedPrice, pickMostEfficient, rankByEfficiency, profitRate,
  fmt, fmtEok, GIFT_DISCOUNT_DEFAULT, CARD_TIER_BONUS_MAX, CARD_BONUS_RATE, CARD_EXTRA_RATE, GIFT_CASH_MAX, clampGiftCash, MESO_SELL_FEE, netOf,
} from './calc.js'
import { AUCTION_ITEMS, CREDIT_ITEMS, DEFAULT_PRICES, itemLabel } from './items.js'
import { MVP_TOUR_STEPS } from './tourSteps.js'
import {
  AUCTION_API_READY, NOT_READY_MESSAGE, buildSearchRequests, fetchAuctionPrices, applyAuctionResults,
} from './auction.js'

const NO_PRICE = '가격을 설정하지 않았습니다.' // 가격이 0(미설정)이라 계산할 수 없을 때 공통 안내
// 계산에 쓸 가격 기준(판매가격/평균가)이 0일 때의 안내. 선택한 기준만 확인하고 다른 쪽 값으로 대신하지 않는다.
const basisMsg = (basis) => `${basis === 'min' ? '판매가격을' : '평균가를'} 설정하지 않았습니다.`
const NO_AFFORDABLE = '보유 캐시로 살 수 있는 품목이 없습니다.'
// 크레딧 구매 계획을 보여줄 수 없는 이유(calc.js emptyPlanReason)에 맞는 안내 문구
const creditEmptyMessage = (reason, basis) => ({
  unit: basisMsg(basis),
  unpriced: '살 수 있는 아이템의 판매가격을 설정하지 않았습니다.',
  short: '보유 크레딧으로 살 수 있는 아이템이 없습니다.',
})[reason]
// 결과를 보여줄 수 없는 이유(calc.js pickResult의 emptyReason)에 맞는 안내 문구
const emptyMessage = (reason, basis) => ({ unit: basisMsg(basis), setup: NO_PRICE, cash: NO_AFFORDABLE })[reason]
const pct = (rate) => Math.round(rate * 1000) / 10 // 0.07 → 7 (부동소수점 오차 없이 퍼센트로 표시)

const DEFAULTS = {
  cardPay: '720000', // 현대카드 Plus 공지의 월 결제 예시 금액
  giftCash: '', // 비어 있으면 0. 입력칸에는 "최대 60만" 안내(placeholder)가 보인다
  giftDiscount: String(GIFT_DISCOUNT_DEFAULT),
  basis: 'min', // 기본 가격 기준: 판매가격
  bucketRate: '1350', // 메소 시세: 1억 메소당 현금화 금액(원)
  desiredPerMeso: '2000', // 희망 체감 구매가(캐시/억): 비어 있으면 권장 판매가를 계산하지 않는다
  marketRate: '2000', // 메포 시세(1억 메소당 필요한 메포). 시세를 가져오지 못할 때의 기본값
  credit: '',
  prices: DEFAULT_PRICES,
  customItems: [], // { id, name, cashPrice, min, avg }
  selected: 'combo', // 5. 최종 결과의 기준: 총 판매 메소 최대 조합. 'best'(최고 효율 자동)나 품목 key도 된다
  cashManual: null, // 총 보유 캐시 직접 입력값 (null이면 카드결제+상품권으로 자동 계산)
  spentManual: null, // 실제 사용 현금 직접 입력값 (null이면 자동 계산)
}

const STORAGE_KEY = 'mvp-calculator:v9'

// 최종 결과 기준의 예전 기본값 'best'는 새 기본값으로 바꾼다. 고른 품목은 그대로 둔다
const upgradeSelected = (selected) => (!selected || selected === 'best' ? DEFAULTS.selected : selected)

// v8 저장값은 최종 결과 기준만 바꿔 가져오고, 그보다 이전(v7, v6, v5, v4, v3) 저장값이 있으면 입력값은 그대로 가져오되, 이전 기본값만 새 기본값으로 바꿔서 이어 쓴다.
//  - 시세 "0"(v3까지의 기본값) → 빈 값
//  - 카드결제 "700000"(v4까지의 기본값) → 720000
//  - 메포 시세 빈 값(v5까지의 기본값) → 2000
//  - 희망 체감 구매가 빈 값(v6까지의 기본값) → 2000
//  - 구매 캐시 "0"(v7까지의 기본값) → 빈 값
//  - 최종 결과 기준 'best'(v8까지의 기본값) → 'combo'
function migrateFromPrevious() {
  try {
    if (localStorage.getItem(STORAGE_KEY) !== null) return null
    const v8 = JSON.parse(localStorage.getItem('mvp-calculator:v8'))
    if (v8 && typeof v8 === 'object') {
      return { ...DEFAULTS, ...v8, selected: upgradeSelected(v8.selected), prices: { ...DEFAULTS.prices, ...v8.prices } }
    }
    const old = JSON.parse(
      localStorage.getItem('mvp-calculator:v7') ?? localStorage.getItem('mvp-calculator:v6') ?? localStorage.getItem('mvp-calculator:v5')
        ?? localStorage.getItem('mvp-calculator:v4') ?? localStorage.getItem('mvp-calculator:v3'),
    )
    if (!old || typeof old !== 'object') return null
    const clear = (v) => (v === '0' || v === 0 ? '' : v)
    const prices = Object.fromEntries(
      Object.entries(old.prices ?? {}).map(([k, p]) => [k, { min: clear(p?.min), avg: clear(p?.avg) }]),
    )
    const customItems = (old.customItems ?? []).map((c) => ({ ...c, min: clear(c.min), avg: clear(c.avg) }))
    const cardPay = old.cardPay === '700000' ? DEFAULTS.cardPay : old.cardPay
    const marketRate = old.marketRate ? old.marketRate : DEFAULTS.marketRate
    const desiredPerMeso = old.desiredPerMeso ? old.desiredPerMeso : DEFAULTS.desiredPerMeso
    const giftCash = old.giftCash === '0' ? DEFAULTS.giftCash : old.giftCash
    return { ...DEFAULTS, ...old, cardPay, marketRate, desiredPerMeso, giftCash, selected: upgradeSelected(old.selected), prices: { ...DEFAULTS.prices, ...prices }, customItems }
  } catch {
    return null
  }
}
const INITIAL = migrateFromPrevious() ?? DEFAULTS

// 입력칸 한 묶음: 라벨 + 숫자 입력 + (선택) 도움말 버튼. inline이면 라벨과 입력칸을 한 줄에 나란히 둔다.
// help에는 "?" 버튼 같은 요소를 넘긴다. 버튼이 <label> 안에 있으면 라벨이 입력칸 대신 버튼에 연결되므로
// 라벨과 입력칸은 htmlFor/id로 이어 주고 버튼은 라벨 밖에 둔다.
function Field({ label, help, inline, ...input }) {
  const id = useId()
  return (
    <div className={`field${inline ? ' field-row' : ''}`}>
      <span className="field-label-row">
        <label className="field-label" htmlFor={id}>{label}</label>
        {help}
      </span>
      <NumInput id={id} {...input} />
    </div>
  )
}

const Signed = ({ v }) => (
  <strong className={v >= 0 ? 'gain' : 'loss'}>
    {v >= 0 ? '이득 ' : '손해 '}{fmt(Math.abs(v))}원
  </strong>
)

// 최종 결과의 네 칸: 실제 사용 현금 · 현금화 금액 · 결과(이득/손해) · 손익률 (결과와 손익률 두 칸에 주황 테두리). 기준 품목과 메소마켓 환전이 같은 모양을 쓴다.
function ResultStats({ spent, bucketCash, profit }) {
  const rate = profitRate(profit, spent)
  return (
    <div className="stats">
      <div><span>실제 사용 현금</span><strong>{fmt(spent)}원</strong></div>
      <div><span>현금화 금액</span><strong>{fmt(bucketCash)}원</strong></div>
      <div className="result-box"><span>결과</span><Signed v={profit} /></div>
      <div className="result-box">
        <span>손익률</span>
        <strong className={profit >= 0 ? 'gain' : 'loss'}>{rate == null ? '-' : `${profit >= 0 ? '이득' : '손해'} ${Math.abs(rate)}%`}</strong>
      </div>
    </div>
  )
}

// 선택한 기준 품목의 결과 (최종 결과 섹션과 모달에서 함께 사용)
function ItemResult({ chosen, spent, emptyMsg }) {
  if (!chosen) return <p className="warn">{emptyMsg}</p>
  return (
    <>
      <p className="small">
        <span className="muted">기준 품목</span> <span className="hl-item">{chosen.item.label}</span>
        {/* 조합은 품목이 여럿이라 구매 개수를 적지 않는다 */}
        <span className="muted">{chosen.item.key === 'combo' ? '' : ` ${fmt(chosen.ev.count)}개 구매`} + 크레딧 판매 포함</span>
      </p>
      <ResultStats spent={spent} bucketCash={chosen.ev.bucketCash} profit={chosen.ev.profit} />
    </>
  )
}

function MarketResult({ market, spent, emptyMsg }) {
  if (!market) return <p className="warn">{emptyMsg}</p>
  return (
    <ResultStats spent={spent} bucketCash={market.bucketCash} profit={market.profit} />
  )
}

// 목록이 말려 올라가며 닫히는 시간. styles/index.css의 .picker-menu transition 시간(0.2s)과 맞춘다
const PICKER_ANIM_MS = 200

// 기준 품목 변경: 버튼을 누르면 아래에 품목 목록이 열리고, 하나를 고르면 바로 적용된다 (최종 결과 섹션과 모달에서 함께 사용)
function ItemPicker({ rows, value, onChange }) {
  const [open, setOpen] = useState(false) // 목록이 DOM에 있는지 (닫히는 중에도 true)
  const [closing, setClosing] = useState(false) // 말려 올라가는 중인지
  const closeTimer = useRef(null)
  const boxRef = useRef(null)
  const buttonRef = useRef(null)
  const options = [{ key: 'best', label: '최고 효율 품목' }, ...rows.map(({ item }) => ({ key: item.key, label: item.label }))]

  // 바로 없애지 않고 닫힘 애니메이션이 끝난 뒤 목록을 없앤다
  const close = () => {
    setClosing(true)
    clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => { setOpen(false); setClosing(false) }, PICKER_ANIM_MS)
  }
  // 항목 선택·Esc로 닫을 때는 키보드 포커스가 사라지지 않게 "기준 품목 변경" 버튼으로 돌려준다
  const closeAndRefocus = () => {
    buttonRef.current?.focus({ preventScroll: true }) // 화면은 보던 위치 그대로
    close()
  }
  // 닫히는 중에 다시 누르면 예약을 취소하고 다시 연다
  const toggle = () => {
    if (open && !closing) { close(); return }
    clearTimeout(closeTimer.current)
    setClosing(false)
    setOpen(true)
  }
  // 목록이 통째로 사라질 때(모달이 닫히는 등) 남은 타이머를 정리한다
  useEffect(() => () => clearTimeout(closeTimer.current), [])

  // 목록이 있는 동안: 바깥을 누르면 닫고, Esc는 모달 안에서도 목록만 닫는다.
  // 닫히는 중의 Esc도 여기서 삼켜서, 빠르게 두 번 눌러도 뒤의 모달이 닫히지 않게 한다
  useEffect(() => {
    if (!open) return undefined
    const onPointer = (e) => { if (!closing && !boxRef.current?.contains(e.target)) close() }
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      if (!closing) closeAndRefocus()
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey, true) // 캡처 단계에서 가로채야 모달의 Esc 닫기보다 먼저 처리된다
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [open, closing])

  return (
    <div className="picker" ref={boxRef}>
      <button ref={buttonRef} type="button" className="btn picker-btn" aria-haspopup="listbox" aria-expanded={open && !closing} onClick={toggle}>
        기준 품목 변경
      </button>
      {open && (
        // 바깥 상자는 닫히는 동안에도 크기를 유지해 두 번째 클릭이 뒤의 화면에 닿지 않게 하고,
        // 안쪽 목록은 inert로 두어 사라지는 항목에 포커스·입력이 가지 않게 한다
        <div className="picker-pop">
          <ul className={`picker-menu${closing ? ' closing' : ''}`} role="listbox" aria-label="기준 품목" inert={closing}>
            {options.map((o) => (
              <li key={o.key}>
                <button
                  type="button" role="option" aria-selected={value === o.key} className={value === o.key ? 'on' : ''}
                  onClick={() => { onChange(o.key); closeAndRefocus() }}
                >
                  {o.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// "메소마켓 환전" 제목 줄: 같은 줄 오른쪽에 "메포 시세 N 기준 N억 메소"를 보여 준다 (입력은 1. 재화 설정에서)
// meso: 그 시세로 바꾼 메소(억, 크레딧 판매 메소 포함). 계산할 수 없으면 null
function MarketTitle({ marketRate, meso }) {
  const rate = num(marketRate)
  return (
    <div className="title-row sub-title">
      <h3>메소마켓 환전 <span className="muted">(+크레딧)</span></h3>
      <span className="title-meta">
        메포 시세 <strong>{rate > 0 ? fmt(rate) : '미설정'}</strong>
        {meso != null && <> 기준 <strong>{fmtEok(meso, 2)}억</strong> 메소</>}
      </span>
    </div>
  )
}

// 최종 결과 모달 본문 (열기·닫기·페이드는 공용 Modal이 담당). 기준 품목 변경 버튼은 모달 제목 줄 오른쪽에 둔다.
function ResultModal({ onClose, rows, selected, onSelect, chosen, spent, market, itemMsg, marketRate, marketMsg }) {
  return (
    <Modal title="최종 결과" onClose={onClose} headerExtra={<ItemPicker rows={rows} value={selected} onChange={onSelect} />}>
      <ItemResult chosen={chosen} spent={spent} emptyMsg={itemMsg} />
      <MarketTitle marketRate={marketRate} meso={market?.meso ?? null} />
      <MarketResult market={market} spent={spent} emptyMsg={marketMsg} />
    </Modal>
  )
}

// "충전 캐시" 옆 ? 버튼의 설명: 카드결제 충전 캐시가 어떻게 계산됐는지 단계별로 보여준다
function CardBreakdown({ card }) {
  return (
    <>
      <ul className="breakdown">
        <li><span>결제금액</span><strong>{fmt(card.paid)}원</strong></li>
        <li>
          <span>{pct(CARD_BONUS_RATE)}% 추가 충전{card.capped && ` (월 한도 ${fmt(CARD_TIER_BONUS_MAX)}캐시)`}</span>
          <strong>{fmt(card.base)}원 × {pct(CARD_BONUS_RATE)}% = {fmt(card.tierBonus)}캐시</strong>
        </li>
        {card.over > 0 && (
          <li>
            <span>한도를 넘은 결제분 {pct(CARD_EXTRA_RATE)}%</span>
            <strong>{fmt(card.over)}원 × {pct(CARD_EXTRA_RATE)}% = {fmt(card.overBonus)}캐시</strong>
          </li>
        )}
        <li className="sum"><span>충전 캐시</span><strong>{fmt(card.cash)}캐시</strong></li>
      </ul>
      <p className="muted small">
        {pct(CARD_BONUS_RATE)}% 추가 충전은 월 최대 {fmt(CARD_TIER_BONUS_MAX)}캐시까지만 적용되어, 결제금액 약 {fmt(Math.round(CARD_TIER_BONUS_MAX / CARD_BONUS_RATE))}원까지가
        이 구간입니다. 그 금액을 넘은 결제분에는 {pct(CARD_EXTRA_RATE)}%가 추가로 충전됩니다. 한도는 월 기준이므로 한 달 결제액을 입력하세요.
      </p>
    </>
  )
}

// "합계" 옆 ? 버튼의 설명: 총 보유 캐시와 실제 사용 현금이 어떻게 합쳐졌는지 보여준다 (직접 고친 값이 있으면 그 사실도 알린다)
function TotalBreakdown({ card, giftCash, discount, giftCost, autoCash, autoSpent, cash, spent, manual }) {
  return (
    <>
      <ul className="breakdown">
        <li><span>카드 충전 캐시</span><strong>{fmt(card.cash)}캐시</strong></li>
        <li><span>상품권 구매 캐시</span><strong>+ {fmt(giftCash)}캐시</strong></li>
        <li className="sum"><span>총 보유 캐시</span><strong>{fmt(autoCash)}캐시</strong></li>
      </ul>
      <ul className="breakdown">
        <li><span>카드 결제금액</span><strong>{fmt(card.paid)}원</strong></li>
        <li><span>상품권 결제금액 ({num(discount)}% 할인)</span><strong>+ {fmt(giftCost)}원</strong></li>
        <li className="sum"><span>실제 사용 현금</span><strong>{fmt(autoSpent)}원</strong></li>
      </ul>
      {manual && (
        <p className="small">
          지금은 직접 입력한 값으로 계산 중입니다: 총 보유 캐시 <strong>{fmt(cash)}캐시</strong>, 실제 사용 현금 <strong>{fmt(spent)}원</strong>
        </p>
      )}
    </>
  )
}

// "4. 손익 계산" 옆 ? 버튼의 설명: 표의 가정과 각 열의 계산 방법
function ProfitHelp() {
  return (
    <>
      <p>
        품목마다 <strong>"보유 캐시로 그 품목만 살 수 있는 만큼 사서 경매장에 판다"</strong>고 가정했을 때의 결과를 보여 줍니다.
        <span className="ref">1. 재화 설정</span>의 총 보유 캐시와 실제 사용 현금, <span className="ref">2번</span>의 판매가격, <span className="ref">3번</span>의 크레딧 판매 메소가 모두 쓰입니다.
      </p>
      <ul className="breakdown">
        <li><span>구매 수량</span><strong>보유 캐시 ÷ 캐시 가격 (소수점 버림)</strong></li>
        <li><span>체감 구매가 (캐시/억)</span><strong>캐시 가격 ÷ 판매가격</strong></li>
        <li><span>판매 메소 (억)</span><strong>구매 수량 × 판매가격 × (1 − {pct(MESO_SELL_FEE)}%)</strong></li>
        <li><span>크레딧 포함 판매 메소</span><strong>판매 메소 + 크레딧 판매 메소</strong></li>
        <li><span>현금화</span><strong>크레딧 포함 판매 메소 × 메소 시세</strong></li>
        <li className="sum"><span>손익</span><strong>현금화 − 실제 사용 현금</strong></li>
      </ul>
      <p className="muted small">
        남는 캐시는 계산에 넣지 않습니다. 판매 수수료 {pct(MESO_SELL_FEE)}%는 경매장 판매 시 빠지는 금액입니다.
        표는 체감 구매가가 낮은 순서로 정렬되고 1위부터 순위가 붙습니다. 판매가격을 입력하지 않은 품목은 표에서 빠지고, 살 수 없거나 계산할 수 없는 품목은 순위 없이 아래에 놓입니다.
        표 아래 <strong>구매 계획</strong>은 보유 캐시로 총 판매 메소가 가장 커지는 조합입니다. 직접 추가한 품목의 가격 때문에 최대를 보장할 수 없는 드문 경우에는 "근사 조합"으로 표시됩니다.
        <span className="ref">5. 최종 결과</span>의 기본 기준은 아래 구매 계획(총 판매 메소 최대 조합)입니다.
        판매가격이 비어 있는 품목은 계산할 수 없어 안내 문구가 나옵니다.
      </p>
    </>
  )
}

// "환산 설정" 옆 ? 버튼의 설명: 메소 시세와 희망 체감 구매가
function ConvertHelp({ value }) {
  const shown = value > 0 ? fmt(value) : '(희망 체감 구매가)'
  return (
    <>
      <p><strong>메소 시세</strong>: 메소 1억을 현금화할 때 받는 금액(원)입니다. 메소를 팔았을 때의 현금화 금액 계산에 쓰입니다.</p>
      <p><strong>희망 체감 구매가</strong>: 내가 1억 메소를 {shown}캐시를 주고 구매하는 것과 같은 효과를 가집니다.</p>
      <p className="muted small">
        입력하면 시세 표와 크레딧 표에 품목별 <strong>권장 판매가(억)</strong>가 표시됩니다.
        권장 판매가 = 캐시 가격(크레딧 표는 크레딧 가격) ÷ 희망 체감 구매가이며, 이 가격 이상에 팔면 희망한 체감 구매가 이하로 메소를 산 것과 같아집니다.
        예) 2,000을 입력하면 원더베리 낱개(5,400캐시)는 2.7억 이상에 파는 것이 목표 가격입니다.
      </p>
    </>
  )
}

// 저장된 값에 새 필드가 없을 때를 대비해 기본값과 병합한다
// 주의: 최근 20건 평균(평균가) 입력은 시세 자동 검색(메이플옥션 API)이 생길 때까지 숨겨 두었으므로 계산 기준은 판매가격으로 고정한다.
// 평균가를 다시 쓰려면 basis 고정을 지우고, 아래 JSX에서 "TODO(평균가)" 주석 처리된 부분을 되살린다.
function mergeWithDefaults(saved) {
  // 직접 추가한 품목의 캐시 가격은 정수만 쓴다. 예전에 저장된 소수는 버림
  const customItems = (saved.customItems ?? []).map((c) => (
    String(c.cashPrice ?? '').includes('.') ? { ...c, cashPrice: String(Math.floor(num(c.cashPrice))) } : c
  ))
  return { ...DEFAULTS, ...saved, basis: 'min', prices: { ...DEFAULTS.prices, ...saved.prices }, customItems }
}

export default function MvpCalculatorPage() {
  const [saved, setForm] = usePersistentState(STORAGE_KEY, INITIAL)
  const { headerSlot } = useOutletContext() ?? {}
  const [modalOpen, setModalOpen] = useState(false)
  const [tourOpen, setTourOpen] = useState(false) // 사용법 안내 표시 여부
  const [help, setHelp] = useState(null) // 열려 있는 설명 모달: null | 'page' | 'card' | 'convert' | 'total' | 'profit' | 'final'
  const [toast, setToast] = useState(null) // { id, msg }
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const toastTimer = useRef(null)
  useEffect(() => () => clearTimeout(toastTimer.current), [])
  const flash = (msg) => {
    setToast({ id: Date.now(), msg }) // id가 바뀌면 애니메이션이 처음부터 다시 시작된다
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2000) // fade in → 유지 → fade out 포함 총 2초
  }
  const f = useMemo(() => mergeWithDefaults(saved), [saved])
  // 시세를 불러오는 동안 사용자가 입력을 바꿔도, 불러온 값은 "그 시점의 최신 입력"에 반영해야 한다
  const latestForm = useRef(f)
  useEffect(() => { latestForm.current = f })
  // 입력한 시세가 이 품목의 시세 검색 기준 범위를 벗어나면 경고 문구("가격을 다시 확인하세요.")를, 아니면 undefined를 돌려준다.
  // 범위 자체는 화면에 보여주지 않는다.
  // 범위: 최대 = 가격 ÷ 메소 시세, 최소 = 가격 ÷ (메소 시세 + 2000)  (auction.js의 검색 가격 필터와 같은 기준)
  const priceWarning = (value, basePrice) => {
    const range = searchRange(basePrice, f.bucketRate)
    return outsideSearchRange(value, range)
      ? '가격을 다시 확인하세요.'
      : undefined
  }
  // 권장 판매가(억) 표시 문자열. price는 캐시 가격(크레딧 표는 크레딧 가격). 계산할 수 없으면 '-'
  const recommendedText = (price) => {
    const rec = recommendedPrice(price, f.desiredPerMeso)
    return rec == null ? '-' : fmtEok(rec)
  }
  // 체감 구매가(캐시/억) 표시 문자열. 계산할 수 없으면 '-'
  const perceivedText = (cashPrice, min) => {
    const v = perceivedPrice(cashPrice, min)
    return v == null ? '-' : fmt(v)
  }
  const desiredPerMeso = num(f.desiredPerMeso)
  const set = (k) => (v) => setForm({ ...f, [k]: v })
  const setIn = (group, key, sub) => (v) =>
    setForm({ ...f, [group]: { ...f[group], [key]: sub ? { ...f[group][key], [sub]: v } : v } })
  const setCustom = (id, field) => (v) =>
    setForm({ ...f, customItems: f.customItems.map((c) => (c.id === id ? { ...c, [field]: v } : c)) })
  const addCustom = () =>
    setForm({ ...f, customItems: [...f.customItems, { id: `c${Date.now()}`, name: '', cashPrice: '', min: '', avg: '' }] })
  // "권장 판매가로 설정": 시세 표(기본 품목·수동 추가 품목)와 크레딧 표(크레딧 전용 품목)의 판매가격을
  // 각 품목의 권장 판매가(표에 보이는 값)로 채운다. 희망 체감 구매가가 없으면 계산할 수 없으므로 안내만 한다.
  const applyRecommendedPrices = () => {
    if (!(num(f.desiredPerMeso) > 0)) { flash('희망 체감 구매가를 입력하세요.'); return }
    const { prices, customItems } = applyRecommendedMins(f, f.desiredPerMeso, AUCTION_ITEMS, CREDIT_ITEMS)
    setForm({ ...f, prices, customItems })
  }
  const removeCustom = (id) =>
    setForm({ ...f, selected: f.selected === id ? DEFAULTS.selected : f.selected, customItems: f.customItems.filter((c) => c.id !== id) })

  // 시세 새로고침: 메이플옥션 API가 제공되면 등록된 모든 품목을 검색해 시세를 갱신한다.
  const refreshPrices = async () => {
    if (!AUCTION_API_READY) { flash(NOT_READY_MESSAGE); return }
    setBusy(true)
    setNotice('')
    try {
      const requests = buildSearchRequests({
        auctionItems: AUCTION_ITEMS, creditItems: CREDIT_ITEMS, customItems: f.customItems,
        bucketRate: num(f.bucketRate),
      })
      const results = await fetchAuctionPrices(requests)
      const { form, unresolvedCustom } = applyAuctionResults(latestForm.current, results)
      setForm(form)
      if (unresolvedCustom.length > 0) {
        setNotice(`검색되지 않은 품목이 있습니다. 아이템 이름을 정확히 입력해 주세요: ${unresolvedCustom.join(', ')}`)
      }
    } catch (e) {
      setNotice(`시세를 불러오지 못했습니다: ${e.message}`)
    } finally {
      setBusy(false)
    }
  }

  const r = useMemo(() => {
    const card = cardCharge(f.cardPay)
    const giftCash = clampGiftCash(f.giftCash) // 저장된 값이 최대치를 넘어도 600,000으로 계산
    const giftCost = giftCardCost(giftCash, f.giftDiscount)
    const autoCash = card.cash + giftCash
    const autoSpent = card.paid + giftCost
    const { cash, spent } = resolveTotals(f, autoCash, autoSpent)

    // 크레딧 구매 계획 (크레딧 가격은 고정)
    const creditList = CREDIT_ITEMS.map((i) => ({
      key: i.key, name: i.name, price: i.creditPrice, unit: pickPrice(f.prices[i.key], f.basis),
    }))
    const credit = planPurchase(creditList, f.credit)
    const creditReason = emptyPlanReason(creditList, f.credit) // 계획이 비었을 때의 안내용

    // 캐시 상품별 결과 (크레딧 판매 메소 포함, 남는 캐시 무시)
    const ctx = { cash, spent, bucketRate: num(f.bucketRate), creditMeso: credit.netMeso }
    const cashItems = [
      ...AUCTION_ITEMS.map((i) => ({
        key: i.key, label: itemLabel(i), cashPrice: i.cashPrice /* 고정 가격 */, unit: pickPrice(f.prices[i.key], f.basis),
      })),
      ...f.customItems.map((c) => ({
        key: c.id, label: c.name || '(이름 없음)', cashPrice: num(c.cashPrice), unit: pickPrice(c, f.basis),
      })),
    ]
    // 시세·캐시 가격·메소 시세 중 하나라도 0(미설정)이면 계산하지 않고 안내 문구를 보여준다
    const rows = cashItems.map((item) => ({
      item,
      ev: evaluateCashItem(item, item.unit, ctx),
      ready: item.unit > 0 && item.cashPrice > 0 && ctx.bucketRate > 0,
    }))
    // 총 판매 메소가 최대인 캐시 구매 조합 (4번 표 아래의 구매 계획이자, 5번의 기준 품목 선택지)
    const cashPlan = planPurchase(cashItems.map((i) => ({ key: i.key, name: i.label, price: i.cashPrice, unit: i.unit })), cash)
    // 조합을 한 품목처럼 다룬다. 총 판매 메소 최대가 보장되지 않는 드문 경우에는 이름을 "근사"로 바꾼다
    const combo = evaluateCombo(cashItems, cashPlan, ctx)
    const comboRow = { ...combo, item: { ...combo.item, label: `총 판매 메소 ${cashPlan.exact ? '최대' : '근사'} 조합` } }
    const resultRows = [comboRow, ...rows] // 5번에서 고를 수 있는 항목
    const pickerRows = resultRows.filter((x) => x === comboRow || x.item.unit > 0) // 목록에는 판매가격이 있는 품목만
    const { chosen, emptyReason } = pickResult(resultRows, f.selected, ctx.bucketRate)
    const market = ctx.bucketRate > 0 ? marketConversion(cash, num(f.marketRate), ctx.bucketRate, spent, credit.netMeso) : null
    // 효율은 체감 구매가(캐시/억)가 낮은 순. 2번 표는 모든 품목 중 1위를 표시한다 (4번·5번은 살 수 있는 품목 중 1위인 best)
    const efficientKey = pickMostEfficient(rows)?.item.key
    return { card, giftCost, autoCash, autoSpent, cash, spent, credit, creditReason, rows, pickerRows, cashPlan, chosen, emptyReason, market, efficientKey }
  }, [f])

  const { card, giftCost, autoCash, autoSpent, cash, spent, credit, creditReason, rows, pickerRows, cashPlan, chosen, emptyReason, market, efficientKey } = r
  const itemMsg = emptyMessage(emptyReason, f.basis) // 최종 결과를 못 보여줄 때의 안내
  // 메소마켓 환전 결과를 못 보여줄 때의 안내: 메포 시세가 없으면 그것부터 알려 준다 (입력은 1. 재화 설정)
  const marketMsg = num(f.marketRate) > 0 ? NO_PRICE : '메포 시세를 설정하지 않았습니다. (1. 재화 설정)'

  return (
    <>
      {headerSlot && createPortal(
        <button type="button" className="btn-head" onClick={() => setModalOpen(true)}
          aria-label="최종결과 보기">
          <span className="lbl-long">최종결과 보기</span><span className="lbl-short">결과 보기</span>
        </button>,
        headerSlot,
      )}
      {modalOpen && (
        <ResultModal
          onClose={() => setModalOpen(false)} rows={pickerRows} selected={f.selected} onSelect={set('selected')}
          chosen={chosen} spent={spent} market={market} itemMsg={itemMsg}
          marketRate={f.marketRate} marketMsg={marketMsg}
        />
      )}
      {tourOpen && <Tour steps={MVP_TOUR_STEPS} onClose={() => setTourOpen(false)} />}
      {help === 'card' && (
        <Modal title="충전 캐시는 이렇게 계산돼요" onClose={() => setHelp(null)}>
          <p className="muted small">월 {pct(CARD_BONUS_RATE)}% (최대 {fmt(CARD_TIER_BONUS_MAX)}캐시) · 이후 {pct(CARD_EXTRA_RATE)}%</p>
          <p>메이플스토리 현대카드 Plus를 사용하는 기준으로 계산합니다. 메이플스토리 현대카드 Plus를 사용하고 있지 않다면, 아래 <span className="ref">합계</span>에서 총 보유 캐시와 실제 사용 현금을 직접 수정해 주세요.</p>
          <CardBreakdown card={card} />
        </Modal>
      )}
      {help === 'convert' && (
        <Modal title="환산 설정이란?" onClose={() => setHelp(null)}>
          <ConvertHelp value={desiredPerMeso} />
        </Modal>
      )}
      {help === 'page' && (
        <Modal title="MVP 계산기란?" onClose={() => setHelp(null)}>
          <p>캐시를 충전하는 데 쓴 현금과, 그 캐시(와 크레딧)로 산 아이템을 경매장에 팔아 현금화한 금액을 비교해 이득인지 손해인지 보여 줍니다.</p>
          <p>입력값은 이 브라우저에 자동 저장됩니다.</p>
          <p>메소 단위는 모두 “억”입니다.</p>
        </Modal>
      )}
      {help === 'final' && (
        <Modal title="최종 결과 안내" onClose={() => setHelp(null)}>
          <p>아래 금액은 모두 <strong>크레딧 판매 가격을 포함한 계산</strong>입니다. <span className="ref">3. 메이플 크레딧 효율</span>의 구매 계획으로 보유 크레딧을 팔아 얻는 메소가 현금화 금액과 손익에 더해져 있습니다.</p>
          <p className="muted small">기준 품목 결과와 메소마켓 환전 결과 모두 같습니다. 보유 크레딧이 없으면 크레딧 판매 메소는 0으로 계산됩니다.</p>
        </Modal>
      )}
      {help === 'profit' && (
        <Modal title="손익 계산이란?" onClose={() => setHelp(null)}>
          <ProfitHelp />
        </Modal>
      )}
      {help === 'total' && (
        <Modal title="합계 안내" onClose={() => setHelp(null)}>
          <TotalBreakdown card={card} giftCash={clampGiftCash(f.giftCash)} discount={f.giftDiscount} giftCost={giftCost}
            autoCash={autoCash} autoSpent={autoSpent} cash={cash} spent={spent} manual={f.cashManual != null || f.spentManual != null} />
          <p>이후 계산에 사용됩니다.</p>
          <p>카드 일상결제는 포함하지 않았습니다. 현재 보유 중인 캐시로 직접 값을 변경할 수 있습니다.</p>
        </Modal>
      )}
      {toast && <div key={toast.id} className="toast" role="status">{toast.msg}</div>}

      <div className="page-title">
        <div className="title-row">
          <h1>MVP 계산기 <HelpButton label="MVP 계산기 설명 보기" onClick={() => setHelp('page')} /></h1>
          <button type="button" className="btn secondary guide-btn" onClick={() => setTourOpen(true)}>사용법 보기</button>
        </div>
      </div>

      {/* 1. 재화 설정 */}
      <section className="card">
        <h2>1. 재화 설정</h2>
        {/* 구역별 상자: 넓은 화면은 2열, 좁은 화면은 1열. 입력은 모두 라벨(왼쪽)과 입력칸(오른쪽)을 한 줄에 두고 칸 위치를 맞춘다 */}
        <div className="subgrid">
          <div className="subbox input-md" data-tour="card">
            <h3>카드결제 <HelpButton label="카드결제 충전 캐시 계산 설명 보기" onClick={() => setHelp('card')} /></h3>
            <Field inline label="결제금액" value={f.cardPay} onChange={set('cardPay')} suffix="원" step={10000} />
            {/* 계산된 값이라 입력칸은 아니지만, 입력칸과 같은 모양의 상자에 보여 준다 */}
            <div className="field-row line-row">
              <span className="field-label-row"><span className="field-label">충전 캐시</span></span>
              <span className="numinput">
                <output className="value-box">{fmt(card.cash)}</output>
                <em>캐시</em>
              </span>
            </div>
          </div>

          <div className="subbox input-sm" data-tour="gift">
            <h3>상품권 구매</h3>
            <div className="field-rows">
              <Field inline label="구매 캐시" value={f.giftCash} onChange={set('giftCash')} suffix="캐시" step={10000} max={GIFT_CASH_MAX} placeholder="최대 60만" />
              <Field inline label="할인율" value={f.giftDiscount} onChange={set('giftDiscount')} suffix="%" step={0.1} max={100} />
            </div>
          </div>

          {/* 메소 환산 설정: 현금화 시세와 희망 체감 구매가 */}
          <div className="subbox input-xs" data-tour="convert">
            <h3>환산 설정 <HelpButton label="환산 설정 설명 보기" onClick={() => setHelp('convert')} /></h3>
            <div className="field-rows">
              <Field inline label="메소 시세" value={f.bucketRate} onChange={set('bucketRate')} suffix="원/억" step={50} />
              <Field inline label="희망 체감 구매가" value={f.desiredPerMeso} onChange={set('desiredPerMeso')} suffix="캐시/억" step={50} />
            </div>
          </div>

          {/* 메포 시세(최종 결과의 메소마켓 비교)와 보유 크레딧(크레딧 효율) */}
          <div className="subbox input-lg" data-tour="market-credit">
            <h3>메소마켓 · 크레딧</h3>
            <div className="field-rows">
              <Field inline label="메포 시세" value={f.marketRate} onChange={set('marketRate')} suffix="메포/억" />
              <Field inline label="보유 크레딧" value={f.credit} onChange={set('credit')} suffix="크레딧" />
            </div>
          </div>

          {/* 합계: 이후 모든 계산에 쓰이는 값 (직접 수정 가능) */}
          <div className="subbox total input-lg" data-tour="total">
            <h3>합계 <HelpButton label="합계 안내 보기" onClick={() => setHelp('total')} /></h3>
            <div className="field-rows">
              <Field inline label="총 보유 캐시" value={f.cashManual ?? String(autoCash)} onChange={set('cashManual')} suffix="캐시" />
              <Field inline label="실제 사용 현금" value={f.spentManual ?? String(autoSpent)} onChange={set('spentManual')} suffix="원" />
            </div>
            {(f.cashManual != null || f.spentManual != null) && (
              <p className="small muted">
                직접 입력한 값으로 계산 중입니다.{' '}
                <button type="button" className="linklike" onClick={() => setForm({ ...f, cashManual: null, spentManual: null })}>
                  자동 계산으로 되돌리기
                </button>
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 2. 시세 입력 */}
      <section className="card">
        <div className="title-row sect-title">
          <h2>2. 메이플 옥션 가격 설정</h2>
          {/* TODO(평균가): 평균가 입력을 되살릴 때 함께 되살린다 (계산 기준 토글)
          <div className="basis-pick">
            <span className="field-label">계산 기준</span>
            <div className="seg" role="radiogroup" aria-label="판매가격 기준">
              {[['avg', '평균가'], ['min', '판매가격']].map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={f.basis === v}
                  className={f.basis === v ? 'on' : ''} onClick={() => set('basis')(v)}>{l}</button>
              ))}
            </div>
          </div>
          */}
        </div>
        <div className="table-wrap" data-tour="prices">
          <table className="rtable">
            <thead>
              <tr>
                <th>품목</th><th>캐시 가격</th><th>권장 판매가(억)</th><th>판매가격(억)</th><th>체감 구매가<br /><small>캐시/억</small></th>
                {/* TODO(평균가): <th>최근 20건 평균(억)</th> */}
                <th />
              </tr>
            </thead>
            <tbody>
              {AUCTION_ITEMS.map((item) => (
                <tr key={item.key} className={efficientKey === item.key ? 'best' : ''}>
                  <td>{itemLabel(item)}{efficientKey === item.key && <span className="badge">최고 효율</span>}</td>
                  <td data-label="캐시 가격">{fmt(item.cashPrice)}</td>
                  <td data-label="권장 판매가(억)">{recommendedText(item.cashPrice)}</td>
                  <td data-label="판매가격(억)"><NumInput aria-label={`${itemLabel(item)} 판매가격(억)`} warn={priceWarning(f.prices[item.key].min, item.cashPrice)} value={f.prices[item.key].min} onChange={setIn('prices', item.key, 'min')} /></td>
                  <td data-label="체감 구매가(캐시/억)">{perceivedText(item.cashPrice, f.prices[item.key].min)}</td>
                  {/* TODO(평균가): <td data-label="평균가(억)"><NumInput warn={priceWarning(f.prices[item.key].avg, item.cashPrice)} value={f.prices[item.key].avg} onChange={setIn('prices', item.key, 'avg')} /></td> */}
                  <td className="act" />
                </tr>
              ))}
              {f.customItems.map((c) => (
                <tr key={c.id} className={efficientKey === c.id ? 'best' : ''}>
                  <td>
                    <span className="name-cell">
                      <input type="text" className="name-input" aria-label="직접 추가한 아이템 이름" placeholder="아이템 이름" value={c.name} onChange={(e) => setCustom(c.id, 'name')(e.target.value)} />
                      {efficientKey === c.id && <span className="badge">최고 효율</span>}
                    </span>
                  </td>
                  <td data-label="캐시 가격"><NumInput integer aria-label={`${c.name || '직접 추가한 아이템'} 캐시 가격`} value={c.cashPrice} onChange={setCustom(c.id, 'cashPrice')} /></td>
                  <td data-label="권장 판매가(억)">{recommendedText(c.cashPrice)}</td>
                  <td data-label="판매가격(억)"><NumInput aria-label={`${c.name || '직접 추가한 아이템'} 판매가격(억)`} warn={priceWarning(c.min, num(c.cashPrice))} value={c.min} onChange={setCustom(c.id, 'min')} /></td>
                  <td data-label="체감 구매가(캐시/억)">{perceivedText(c.cashPrice, c.min)}</td>
                  {/* TODO(평균가): <td data-label="평균가(억)"><NumInput warn={priceWarning(c.avg, num(c.cashPrice))} value={c.avg} onChange={setCustom(c.id, 'avg')} /></td> */}
                  <td className="act"><button type="button" className="ghost danger" onClick={() => removeCustom(c.id)}>삭제</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row-actions" data-tour="price-actions">
          <button type="button" className="btn" onClick={addCustom}>+ 품목 추가</button>
          <div className="row-actions-end">
            <button type="button" className="btn refresh" onClick={refreshPrices} disabled={busy}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
              </svg>
              시세 새로고침
            </button>
            <button type="button" className="btn secondary" onClick={applyRecommendedPrices}>권장 판매가로 설정</button>
          </div>
        </div>
        {notice && <p className="warn small" role="alert">{notice}</p>}
      </section>

      {/* 3. 크레딧 */}
      <section className="card" data-tour="credit">
        <div className="title-row">
          <h2>3. 메이플 크레딧 효율</h2>
          <span className="title-meta">보유 크레딧 <strong>{fmt(num(f.credit))}</strong></span>
        </div>
        <div className="table-wrap">
          <table className="rtable">
            <thead>
              <tr>
                <th>아이템</th><th>크레딧 가격</th><th>권장 판매가(억)</th><th>판매가격(억)</th>
                {/* TODO(평균가): <th>평균가(억)</th> */}
                <th>1,000크레딧당<br /><small>판매 메소(억)</small></th><th>1억당<br /><small>필요 크레딧</small></th>
              </tr>
            </thead>
            <tbody>
              {CREDIT_ITEMS.map((item) => {
                const p = f.prices[item.key]
                const unit = pickPrice(p, f.basis)
                const net = unit > 0 ? netOf(unit) : 0
                const isBest = credit.best?.key === item.key
                return (
                  <tr key={item.key} className={isBest ? 'best' : ''}>
                    <td>{item.name}{isBest && <span className="badge">최고 효율</span>}</td>
                    <td data-label="크레딧 가격">{fmt(item.creditPrice)}</td>
                    <td data-label="권장 판매가(억)">{recommendedText(item.creditPrice)}</td>
                    {item.shared ? (
                      <>
                        <td data-label="판매가격(억)">{num(p.min) > 0 ? fmtEok(num(p.min)) : '-'}</td>
                        {/* TODO(평균가): <td data-label="평균가(억)">{num(p.avg) > 0 ? fmtEok(num(p.avg)) : '-'}</td> */}
                      </>
                    ) : (
                      <>
                        <td data-label="판매가격(억)"><NumInput aria-label={`${item.name} 판매가격(억)`} warn={priceWarning(p.min, item.creditPrice)} value={p.min} onChange={setIn('prices', item.key, 'min')} /></td>
                        {/* TODO(평균가): <td data-label="평균가(억)"><NumInput warn={priceWarning(p.avg, item.creditPrice)} value={p.avg} onChange={setIn('prices', item.key, 'avg')} /></td> */}
                      </>
                    )}
                    {net > 0 ? (
                      <>
                        <td data-label="1,000크레딧당(억)">{fmtEok((net / item.creditPrice) * 1000, 2)}</td>
                        <td data-label="1억당 필요 크레딧">{fmt(item.creditPrice / net)}</td>
                      </>
                    ) : <td colSpan="2" className="warn">{basisMsg(f.basis)}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {num(f.credit) > 0 && (
          credit.plan.length > 0 ? (
            <div className="plan">
              <strong>구매 계획 (총 판매 메소 {credit.exact ? '최대' : '근사'} 조합)</strong>
              <ul>
                {credit.plan.map((p) => (
                  <li key={p.key}>{p.name} {fmt(p.count)}개 <span className="muted">({fmt(p.spent)}크레딧 → {fmtEok(p.netMeso, 2)}억)</span></li>
                ))}
              </ul>
              <p className="line">
                판매 메소 <strong>{fmtEok(credit.netMeso, 2)}억</strong>
                <span className="muted"> (수수료 {pct(MESO_SELL_FEE)}% 후) · 남는 크레딧 {fmt(credit.leftover)}</span>
              </p>
            </div>
          ) : <p className="warn small">{creditEmptyMessage(creditReason, f.basis)}</p>
        )}
      </section>

      {/* 4. 손익 계산 (품목별 결과) */}
      <section className="card" data-tour="results">
        <div className="title-row">
          <h2>4. 손익 계산 <HelpButton label="손익 계산 설명 보기" onClick={() => setHelp('profit')} /></h2>
          <span className="title-meta">
            크레딧 판매 총 메소 <strong>{fmtEok(credit.netMeso, 2)}억</strong>
          </span>
        </div>
        {/* 판매가격을 입력하지 않은 품목은 표에서 뺀다 */}
        {rows.every(({ item }) => !(item.unit > 0)) ? <p className="warn small">{basisMsg(f.basis)}</p> : (
        <div className="table-wrap">
          <table className="rtable ranked">
            <thead>
              <tr>
                <th>순위</th><th>품목</th><th>구매 수량</th><th>체감 구매가<br /><small>캐시/억</small></th>
                <th>판매 메소(억)<br /><small>수수료 {pct(MESO_SELL_FEE)}%</small></th>
                <th>크레딧 포함<br />판매 메소(억)</th><th>현금화</th><th>손익</th>
              </tr>
            </thead>
            <tbody>
              {rankByEfficiency(rows.filter(({ item }) => item.unit > 0)).map(({ item, ev, ready, rank }) => {
                return (
                  <tr key={item.key} className={rank === 1 ? 'best' : ''}>
                    <td className="rank">{rank ? `${rank}위` : '-'}</td>
                    <td className="rank-name">{item.label}</td>
                    {ready ? (
                      <>
                        <td data-label="구매 수량">{fmt(ev.count)}</td>
                        <td data-label="체감 구매가">{fmt(ev.perMeso)}</td>
                        <td data-label="판매 메소(억)">{fmtEok(ev.netMeso)}</td>
                        <td data-label="크레딧 포함(억)">{fmtEok(ev.totalMeso)}</td>
                        <td data-label="현금화">{fmt(ev.bucketCash)}원</td>
                        <td data-label="손익"><Signed v={ev.profit} /></td>
                      </>
                    ) : <td colSpan="6" className="warn">{NO_PRICE}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        )}
        {cashPlan.plan.length > 0 && (
          <div className="plan">
            <strong>구매 계획 (총 판매 메소 {cashPlan.exact ? '최대' : '근사'} 조합)</strong>
            <ul>
              {cashPlan.plan.map((p) => (
                <li key={p.key}>{p.name} {fmt(p.count)}개 <span className="muted">({fmt(p.spent)}캐시 → {fmtEok(p.netMeso, 2)}억)</span></li>
              ))}
            </ul>
            <p className="line">
              판매 메소 <strong>{fmtEok(cashPlan.netMeso, 2)}억</strong>
              <span className="muted"> (수수료 {pct(MESO_SELL_FEE)}% 후) · 남는 캐시 {fmt(cashPlan.leftover)}</span>
            </p>
          </div>
        )}
      </section>

      {/* 5. 최종 결과 */}
      <section className="card result" data-tour="final">
        <div className="title-row sect-title">
          <h2>5. 최종 결과 <HelpButton label="최종 결과 설명 보기" onClick={() => setHelp('final')} /></h2>
          <ItemPicker rows={pickerRows} value={f.selected} onChange={set('selected')} />
        </div>
        <ItemResult chosen={chosen} spent={spent} emptyMsg={itemMsg} />

        <MarketTitle marketRate={f.marketRate} meso={market?.meso ?? null} />
        <MarketResult market={market} spent={spent} emptyMsg={marketMsg} />
      </section>
    </>
  )
}
