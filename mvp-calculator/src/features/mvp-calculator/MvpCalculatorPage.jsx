import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useOutletContext } from 'react-router-dom'
import { usePersistentState } from '../../hooks/usePersistentState.js'
import NumInput from '../../components/NumInput.jsx'
import {
  num, cardCharge, giftCardCost, pickPrice, planCredit, evaluateCashItem, pickResult, marketConversion, searchRange, outsideSearchRange,
  fmt, fmtEok, GIFT_DISCOUNT_DEFAULT, CARD_TIER_BONUS_MAX, CARD_BONUS_RATE, CARD_EXTRA_RATE, GIFT_CASH_MAX, clampGiftCash, MESO_SELL_FEE, netOf,
} from './calc.js'
import { AUCTION_ITEMS, CREDIT_ITEMS, DEFAULT_PRICES, itemLabel } from './items.js'
import {
  AUCTION_API_READY, NOT_READY_MESSAGE, buildSearchRequests, fetchAuctionPrices, applyAuctionResults,
} from './auction.js'

const NO_PRICE = '가격을 설정하지 않았습니다.' // 가격이 0(미설정)이라 계산할 수 없을 때 공통 안내
// 계산에 쓸 가격 기준(최저가/평균가)이 0일 때의 안내. 선택한 기준만 확인하고 다른 쪽 값으로 대신하지 않는다.
const basisMsg = (basis) => `${basis === 'min' ? '최저가' : '평균가'}를 설정하지 않았습니다.`
const NO_AFFORDABLE = '보유 캐시로 살 수 있는 품목이 없습니다.'
// 결과를 보여줄 수 없는 이유(calc.js pickResult의 emptyReason)에 맞는 안내 문구
const emptyMessage = (reason, basis) => ({ unit: basisMsg(basis), setup: NO_PRICE, cash: NO_AFFORDABLE })[reason]
const pct = (rate) => Math.round(rate * 1000) / 10 // 0.07 → 7 (부동소수점 오차 없이 퍼센트로 표시)

const DEFAULTS = {
  cardPay: '720000', // 현대카드 Plus 공지의 월 결제 예시 금액
  giftCash: '0',
  giftDiscount: String(GIFT_DISCOUNT_DEFAULT),
  basis: 'min', // 기본 가격 기준: 현재 최저가
  bucketRate: '1350', // 메소 시세: 1억 메소당 현금화 금액(원)
  marketRate: '2000', // 메소마켓 시세(1억 메소당 필요한 메포). 시세를 가져오지 못할 때의 기본값
  credit: '',
  prices: DEFAULT_PRICES,
  customItems: [], // { id, name, cashPrice, min, avg }
  selected: 'best',
  cashManual: null, // 총 보유 캐시 직접 입력값 (null이면 카드결제+상품권으로 자동 계산)
  spentManual: null, // 실제 사용 현금 직접 입력값 (null이면 자동 계산)
}

const STORAGE_KEY = 'mvp-calculator:v6'

// 이전 버전(v5, v4, v3) 저장값이 있으면 입력값은 그대로 가져오되, 이전 기본값만 새 기본값으로 바꿔서 이어 쓴다.
//  - 시세 "0"(v3까지의 기본값) → 빈 값
//  - 카드결제 "700000"(v4까지의 기본값) → 720000
//  - 메소마켓 시세 빈 값(v5까지의 기본값) → 2000
function migrateFromPrevious() {
  try {
    if (localStorage.getItem(STORAGE_KEY) !== null) return null
    const old = JSON.parse(
      localStorage.getItem('mvp-calculator:v5') ?? localStorage.getItem('mvp-calculator:v4') ?? localStorage.getItem('mvp-calculator:v3'),
    )
    if (!old || typeof old !== 'object') return null
    const clear = (v) => (v === '0' || v === 0 ? '' : v)
    const prices = Object.fromEntries(
      Object.entries(old.prices ?? {}).map(([k, p]) => [k, { min: clear(p?.min), avg: clear(p?.avg) }]),
    )
    const customItems = (old.customItems ?? []).map((c) => ({ ...c, min: clear(c.min), avg: clear(c.avg) }))
    const cardPay = old.cardPay === '700000' ? DEFAULTS.cardPay : old.cardPay
    const marketRate = old.marketRate ? old.marketRate : DEFAULTS.marketRate
    return { ...DEFAULTS, ...old, cardPay, marketRate, prices: { ...DEFAULTS.prices, ...prices }, customItems }
  } catch {
    return null
  }
}
const INITIAL = migrateFromPrevious() ?? DEFAULTS

function Field({ label, hint, ...input }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <NumInput {...input} />
      {hint && <small className="muted">{hint}</small>}
    </label>
  )
}

const Signed = ({ v }) => (
  <strong className={v >= 0 ? 'gain' : 'loss'}>
    {v >= 0 ? '이득 ' : '손해 '}{fmt(Math.abs(v))}원
  </strong>
)

// 선택한 기준 품목의 결과 (최종 결과 섹션과 모달에서 함께 사용)
function ItemResult({ chosen, spent, emptyMsg }) {
  if (!chosen) return <p className="warn">{emptyMsg}</p>
  return (
    <>
      <p className="small">
        <span className="muted">기준 품목</span> <span className="hl-item">{chosen.item.label}</span>
        <span className="muted"> {fmt(chosen.ev.count)}개 구매 + 크레딧 판매 포함</span>
      </p>
      <div className="stats">
        <div><span>실제 사용 현금</span><strong>{fmt(spent)}원</strong></div>
        <div><span>판매 메소 (크레딧 포함)</span><strong>{fmtEok(chosen.ev.totalMeso)}억</strong></div>
        <div><span>현금화 금액</span><strong>{fmt(chosen.ev.bucketCash)}원</strong></div>
        <div><span>결과</span><Signed v={chosen.ev.profit} /></div>
      </div>
    </>
  )
}

function MarketResult({ market, spent, cash }) {
  if (!market) return <p className="warn">{NO_PRICE}</p>
  return (
    <div className="stats">
      <div><span>총 보유 메포 → 메소(크레딧 포함)</span><strong>{fmtEok(market.meso, 2)}억</strong></div>
      <div><span>현금화 금액 (메소 시세)</span><strong>{fmt(market.bucketCash)}원</strong></div>
      <div><span>실제 사용 현금</span><strong>{fmt(spent)}원</strong></div>
      <div><span>결과</span><Signed v={market.profit} /></div>
    </div>
  )
}

// 기준 품목 선택 (최종 결과 섹션과 모달에서 함께 사용)
function ItemSelect({ rows, value, onChange }) {
  return (
    <label className="field inline">
      <span className="field-label">기준 품목</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="best">현금화 금액이 가장 큰 품목 (자동)</option>
        {rows.map(({ item }) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
    </label>
  )
}

const MODAL_ANIM_MS = 200

// 최종 결과 모달: 닫을 때도 페이드 아웃이 끝난 뒤 사라진다.
function ResultModal({ onClose, rows, selected, onSelect, chosen, spent, market, cash, itemMsg }) {
  const [closing, setClosing] = useState(false)
  const closeTimer = useRef(null)
  const requestClose = useRef(null)
  requestClose.current = () => {
    if (closeTimer.current) return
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
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="result-title">
        <div className="modal-head">
          <h2 id="result-title">최종 결과</h2>
          <button type="button" className="icon-btn" aria-label="닫기" onClick={() => requestClose.current()} autoFocus>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <ItemSelect rows={rows} value={selected} onChange={onSelect} />
        <ItemResult chosen={chosen} spent={spent} emptyMsg={itemMsg} />
        <h3 className="sub">메소마켓으로 환전했을 때</h3>
        <MarketResult market={market} spent={spent} cash={cash} />
      </div>
    </div>,
    document.body,
  )
}

// 저장된 값에 새 필드가 없을 때를 대비해 기본값과 병합한다
function mergeWithDefaults(saved) {
  return { ...DEFAULTS, ...saved, prices: { ...DEFAULTS.prices, ...saved.prices } }
}

export default function MvpCalculatorPage() {
  const [saved, setForm] = usePersistentState(STORAGE_KEY, INITIAL)
  const { headerSlot } = useOutletContext() ?? {}
  const [modalOpen, setModalOpen] = useState(false)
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
  const f = mergeWithDefaults(saved)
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
  const set = (k) => (v) => setForm({ ...f, [k]: v })
  const setIn = (group, key, sub) => (v) =>
    setForm({ ...f, [group]: { ...f[group], [key]: sub ? { ...f[group][key], [sub]: v } : v } })
  const setCustom = (id, field) => (v) =>
    setForm({ ...f, customItems: f.customItems.map((c) => (c.id === id ? { ...c, [field]: v } : c)) })
  const addCustom = () =>
    setForm({ ...f, customItems: [...f.customItems, { id: `c${Date.now()}`, name: '', cashPrice: '', min: '', avg: '' }] })
  // 시세 설정표의 최저가·평균가를 모두 0으로 되돌린다 (기본 품목 + 수동 추가 품목)
  const resetPrices = () =>
    setForm({
      ...f,
      prices: { ...f.prices, ...Object.fromEntries(AUCTION_ITEMS.map((i) => [i.key, { min: '', avg: '' }])) },
      customItems: f.customItems.map((c) => ({ ...c, min: '', avg: '' })),
    })
  const removeCustom = (id) =>
    setForm({ ...f, selected: f.selected === id ? 'best' : f.selected, customItems: f.customItems.filter((c) => c.id !== id) })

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
    // 직접 입력한 값(cashManual/spentManual)이 있으면 자동 계산 대신 그 값을 쓴다
    const cash = f.cashManual != null ? Math.max(0, Math.floor(num(f.cashManual))) : autoCash
    const spent = f.spentManual != null ? Math.max(0, Math.round(num(f.spentManual))) : autoSpent

    // 크레딧 구매 계획 (크레딧 가격은 고정)
    const creditList = CREDIT_ITEMS.map((i) => ({
      key: i.key, name: i.name, price: i.creditPrice, unit: pickPrice(f.prices[i.key], f.basis),
    }))
    const credit = planCredit(creditList, f.credit)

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
    const { best, chosen, emptyReason } = pickResult(rows, f.selected, ctx.bucketRate)
    const market = ctx.bucketRate > 0 ? marketConversion(cash, num(f.marketRate), ctx.bucketRate, spent, credit.netMeso) : null
    return { card, giftCost, autoCash, autoSpent, cash, spent, credit, rows, best, chosen, emptyReason, market }
  }, [f])

  const { card, giftCost, autoCash, autoSpent, cash, spent, credit, rows, best, chosen, emptyReason, market } = r
  const itemMsg = emptyMessage(emptyReason, f.basis) // 최종 결과를 못 보여줄 때의 안내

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
          onClose={() => setModalOpen(false)} rows={rows} selected={f.selected} onSelect={set('selected')}
          chosen={chosen} spent={spent} market={market} cash={cash} itemMsg={itemMsg}
        />
      )}
      {toast && <div key={toast.id} className="toast" role="status">{toast.msg}</div>}

      <div className="page-title">
        <h1>MVP 계산기</h1>
        <p className="muted">입력값은 이 브라우저에 자동 저장됩니다. 메소 단위는 모두 “억”입니다.</p>
      </div>

      {/* 1. 캐시 충전 */}
      <section className="card">
        <h2>1. 캐시 충전</h2>
        <div className="grid2">
          <div>
            <h3>카드결제 <small className="muted">월 {pct(CARD_BONUS_RATE)}%(최대 {fmt(CARD_TIER_BONUS_MAX)}캐시) · 이후 결제분 {pct(CARD_EXTRA_RATE)}% 추가 충전</small></h3>
            <Field label="결제금액" value={f.cardPay} onChange={set('cardPay')} suffix="원" />
            <p className="line">충전 캐시 <strong>{fmt(card.cash)}</strong></p>
            {card.capped && (
              <p className="muted small">
                {fmt(card.base)}원 × {pct(CARD_BONUS_RATE)}% = {fmt(card.tierBonus)}캐시(월 한도)
                {' '}+ 초과 {fmt(card.over)}원 × {pct(CARD_EXTRA_RATE)}% = {fmt(card.overBonus)}캐시
              </p>
            )}
          </div>
          <div>
            <h3>상품권 구매</h3>
            <div className="row2">
              <Field label="구매 캐시" value={f.giftCash} onChange={set('giftCash')} suffix="캐시" max={GIFT_CASH_MAX} hint={`최대 ${fmt(GIFT_CASH_MAX)}캐시`} />
              <Field label="할인율" value={f.giftDiscount} onChange={set('giftDiscount')} suffix="%" step={0.1} max={100} hint="최대 100%" />
            </div>
            <p className="line">실제 사용 현금 <strong>{fmt(giftCost)}원</strong></p>
          </div>
        </div>
        <div className="row2 narrow">
          <Field label="메소 시세 (1억당 현금화)" value={f.bucketRate} onChange={set('bucketRate')} suffix="원" step={50} />
        </div>
        <div className="summary">
          <div className="summary-fields">
            <Field label="총 보유 캐시" value={f.cashManual ?? String(autoCash)} onChange={set('cashManual')} suffix="캐시" />
            <Field label="실제 사용 현금" value={f.spentManual ?? String(autoSpent)} onChange={set('spentManual')} suffix="원" />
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
      </section>

      {/* 2. 시세 입력 */}
      <section className="card">
        <div className="title-row sect-title">
          <h2>2. 경매장 시세 · 환산 설정</h2>
          <div className="basis-pick">
            <span className="field-label">계산 기준</span>
            <div className="seg" role="radiogroup" aria-label="판매 가격 기준">
              {[['avg', '평균가'], ['min', '최저가']].map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={f.basis === v}
                  className={f.basis === v ? 'on' : ''} onClick={() => set('basis')(v)}>{l}</button>
              ))}
            </div>
          </div>
        </div>
        <p className="muted small">단가는 1건(묶음은 1묶음) 기준 “억” 메소입니다.</p>
        <div className="table-wrap">
          <table className="rtable">
            <thead>
              <tr>
                <th>품목</th><th>캐시 가격</th><th>현재 최저가(억)</th><th>최근 20건 평균(억)</th><th />
              </tr>
            </thead>
            <tbody>
              {AUCTION_ITEMS.map((item) => (
                <tr key={item.key}>
                  <td>{itemLabel(item)}</td>
                  <td data-label="캐시 가격">{fmt(item.cashPrice)}</td>
                  <td data-label="최저가(억)"><NumInput warn={priceWarning(f.prices[item.key].min, item.cashPrice)} value={f.prices[item.key].min} onChange={setIn('prices', item.key, 'min')} /></td>
                  <td data-label="평균가(억)"><NumInput warn={priceWarning(f.prices[item.key].avg, item.cashPrice)} value={f.prices[item.key].avg} onChange={setIn('prices', item.key, 'avg')} /></td>
                  <td className="act" />
                </tr>
              ))}
              {f.customItems.map((c) => (
                <tr key={c.id}>
                  <td><input type="text" className="name-input" placeholder="정확한 아이템 이름" value={c.name} onChange={(e) => setCustom(c.id, 'name')(e.target.value)} /></td>
                  <td data-label="캐시 가격"><NumInput value={c.cashPrice} onChange={setCustom(c.id, 'cashPrice')} /></td>
                  <td data-label="최저가(억)"><NumInput warn={priceWarning(c.min, num(c.cashPrice))} value={c.min} onChange={setCustom(c.id, 'min')} /></td>
                  <td data-label="평균가(억)"><NumInput warn={priceWarning(c.avg, num(c.cashPrice))} value={c.avg} onChange={setCustom(c.id, 'avg')} /></td>
                  <td className="act"><button type="button" className="ghost danger" onClick={() => removeCustom(c.id)}>삭제</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row-actions">
          <button type="button" className="btn" onClick={addCustom}>+ 품목 추가</button>
          <div className="row-actions-end">
            <button type="button" className="btn refresh" onClick={refreshPrices} disabled={busy}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
              </svg>
              시세 새로고침
            </button>
            <button type="button" className="btn secondary" onClick={resetPrices}>가격 초기화</button>
          </div>
        </div>
        {notice && <p className="warn small" role="alert">{notice}</p>}
      </section>

      {/* 3. 크레딧 */}
      <section className="card">
        <h2>3. 메이플 크레딧 효율</h2>
        <div className="row2 narrow">
          <Field label="보유 메이플 크레딧" value={f.credit} onChange={set('credit')} suffix="크레딧" />
        </div>
        <div className="table-wrap">
          <table className="rtable">
            <thead>
              <tr>
                <th>아이템</th><th>크레딧 가격</th><th>최저가(억)</th><th>평균가(억)</th>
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
                    {item.shared ? (
                      <>
                        <td data-label="최저가(억)">{num(p.min) > 0 ? fmtEok(num(p.min)) : '-'}</td>
                        <td data-label="평균가(억)">{num(p.avg) > 0 ? fmtEok(num(p.avg)) : '-'}</td>
                      </>
                    ) : (
                      <>
                        <td data-label="최저가(억)"><NumInput warn={priceWarning(p.min, item.creditPrice)} value={p.min} onChange={setIn('prices', item.key, 'min')} /></td>
                        <td data-label="평균가(억)"><NumInput warn={priceWarning(p.avg, item.creditPrice)} value={p.avg} onChange={setIn('prices', item.key, 'avg')} /></td>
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
        <p className="muted small">크레딧 가격은 고정값입니다. 수수료 {pct(MESO_SELL_FEE)}% 후 메소 기준이며, 로얄스타일·원더베리는 위 설정표의 낱개 시세를 사용합니다.</p>
        {num(f.credit) > 0 && (
          credit.plan.length > 0 ? (
            <div className="plan">
              <strong>구매 계획 (총 판매 메소 최대 조합)</strong>
              <ul>
                {credit.plan.map((p) => (
                  <li key={p.key}>{p.name} {fmt(p.count)}개 <span className="muted">({fmt(p.spentCredit)}크레딧 → {fmtEok(p.netMeso, 2)}억)</span></li>
                ))}
              </ul>
              <p className="line">
                판매 메소 <strong>{fmtEok(credit.netMeso, 2)}억</strong>
                <span className="muted"> (수수료 {pct(MESO_SELL_FEE)}% 후) · 남는 크레딧 {fmt(credit.leftover)}</span>
              </p>
            </div>
          ) : <p className="warn small">{basisMsg(f.basis)}</p>
        )}
      </section>

      {/* 4. 품목별 결과 */}
      <section className="card">
        <div className="title-row">
          <h2>4. 보유 캐시를 한 품목으로 모두 샀을 때</h2>
          <span className="title-meta">
            크레딧 판매 총 메소 <strong>{fmtEok(credit.netMeso, 2)}억</strong>
          </span>
        </div>
        <p className="muted small">남는 캐시는 무시합니다. 크레딧 판매 메소를 더해 현금화·손익을 계산합니다.</p>
        <div className="table-wrap">
          <table className="rtable">
            <thead>
              <tr>
                <th>품목</th><th>구매 수량</th><th>체감 구매가<br /><small>캐시/억</small></th>
                <th>판매 메소(억)<br /><small>수수료 3%</small></th>
                <th>크레딧 포함<br />판매 메소(억)</th><th>현금화</th><th>손익</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ item, ev, ready }) => {
                const isBest = best?.item.key === item.key
                return (
                  <tr key={item.key} className={isBest ? 'best' : ''}>
                    <td>{item.label}{isBest && <span className="badge">최고</span>}</td>
                    {ready ? (
                      <>
                        <td data-label="구매 수량">{fmt(ev.count)}</td>
                        <td data-label="체감 구매가">{fmt(ev.perMeso)}</td>
                        <td data-label="판매 메소(억)">{fmtEok(ev.netMeso)}</td>
                        <td data-label="크레딧 포함(억)">{fmtEok(ev.totalMeso)}</td>
                        <td data-label="현금화">{fmt(ev.bucketCash)}원</td>
                        <td data-label="손익"><Signed v={ev.profit} /></td>
                      </>
                    ) : <td colSpan="6" className="warn">{item.unit > 0 ? NO_PRICE : basisMsg(f.basis)}</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. 최종 결과 */}
      <section className="card result">
        <h2>5. 최종 결과</h2>
        <ItemSelect rows={rows} value={f.selected} onChange={set('selected')} />
        <ItemResult chosen={chosen} spent={spent} emptyMsg={itemMsg} />

        <h3 className="sub">메소마켓으로 환전했을 때</h3>
        <div className="row2 narrow">
          <Field label="메소마켓 시세 (1억당 메포)" value={f.marketRate} onChange={set('marketRate')} suffix="메포" />
        </div>
        <MarketResult market={market} spent={spent} cash={cash} />
      </section>
    </>
  )
}
