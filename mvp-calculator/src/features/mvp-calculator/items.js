// 시세 단위: "억 메소". cashPrice: 캐시샵 판매가(캐시), creditPrice: 크레딧 상점 가격(크레딧).
// 캐시·크레딧 가격은 고정값이고, 판매가격(DEFAULT_PRICES의 min)만 화면에서 입력한다.

// 2. 메이플 옥션 가격 설정에 표시되는 캐시 상품
// searchName: 메이플옥션에서 검색할 정확한 아이템 이름 (괄호 부분 제외)
export const AUCTION_ITEMS = [
  { key: 'wonder-1', name: '위습의 원더베리', pack: '낱개', cashPrice: 5400, searchName: '위습의 원더베리' },
  { key: 'wonder-11', name: '위습의 원더베리', pack: '11개', cashPrice: 54000, searchName: '위습의 원더베리' },
  { key: 'royal-1', name: '로얄스타일', pack: '낱개', cashPrice: 2200, searchName: '메이플 로얄 스타일' },
  { key: 'royal-10', name: '로얄스타일', pack: '10개', cashPrice: 22000, searchName: '메이플 로얄 스타일' },
  { key: 'royal-20', name: '로얄스타일', pack: '20개', cashPrice: 44000, searchName: '메이플 로얄 스타일' },
  { key: 'royal-45', name: '로얄스타일', pack: '45개', cashPrice: 99000, searchName: '메이플 로얄 스타일' },
]

// 메이플 크레딧으로 팔 수 있는 아이템. 로얄스타일/원더베리는 낱개 시세(AUCTION_ITEMS)를 공유한다.
export const CREDIT_ITEMS = [
  { key: 'royal-1', name: '로얄스타일', creditPrice: 2200, shared: true, searchName: '메이플 로얄 스타일' },
  { key: 'wonder-1', name: '위습의 원더베리', creditPrice: 5400, shared: true, searchName: '위습의 원더베리' },
  { key: 'sol-erda', name: '솔 에르다', creditPrice: 9900, searchName: '솔 에르다' },
  { key: 'prime-cube', name: '프라임 큐브', creditPrice: 10000, searchName: '프라임 큐브' },
  { key: 'prime-additional-cube', name: '프라임 에디셔널 큐브', creditPrice: 20000, searchName: '프라임 에디셔널 큐브' },
]

export const itemLabel = (i) => (i.pack ? `${i.name} (${i.pack})` : i.name)

// 초기 시세: 모두 빈 값(미설정). 비어 있거나 0이면 계산하지 않고 "가격을 설정하지 않았습니다."를 보여준다.
const blank = () => ({ min: '', avg: '' })
export const DEFAULT_PRICES = Object.fromEntries(
  [...AUCTION_ITEMS.map((i) => i.key), ...CREDIT_ITEMS.map((i) => i.key)]
    .filter((k, i, all) => all.indexOf(k) === i)
    .map((k) => [k, blank()]),
)
