import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stepValue, cleanNumberText, normalizeNumberText } from './numInputMath.js'

test('−/+: 단위만큼 바뀌고 비어 있으면 0에서 시작한다', () => {
  assert.equal(stepValue('720000', 1, 10000), 730000)
  assert.equal(stepValue('720000', -1, 10000), 710000)
  assert.equal(stepValue('', 1, 10000), 10000)
})

test('−/+: 0 아래로 내려가지 않는다', () => {
  assert.equal(stepValue('5000', -1, 10000), 0)
  assert.equal(stepValue('0', -1, 50), 0)
})

test('−/+: 최댓값을 넘지 않는다 (구매 캐시 600,000, 할인율 100)', () => {
  assert.equal(stepValue('595000', 1, 10000, 600000), 600000)
  assert.equal(stepValue('600000', 1, 10000, 600000), 600000)
  assert.equal(stepValue('100', 1, 0.1, 100), 100) // 100%에서 +를 눌러도 100.1이 되지 않는다
})

test('−/+: 소수 단위도 부동소수점 오차 없이 계산한다', () => {
  assert.equal(stepValue('5.9', 1, 0.1), 6)
  assert.equal(stepValue('0.3', 1, 0.1), 0.4) // 0.1 + 0.2 같은 오차가 생기지 않는다
})

test('입력 정리: 숫자와 소수점 하나만 남기고, 입력 중인 모양은 그대로 둔다', () => {
  assert.equal(cleanNumberText('.'), '.')
  assert.equal(cleanNumberText('.5'), '.5') // "1.5"에서 1을 지운 상태: 여기에 2를 치면 "2.5"
  assert.equal(cleanNumberText('00'), '00') // "100"에서 1을 지운 상태: 다시 치면 "200"
  assert.equal(cleanNumberText('1,234.5'), '1234.5')
  assert.equal(cleanNumberText('1.2.3'), '1.23')
  assert.equal(cleanNumberText('abc'), '')
})

test('입력 정리(정수 칸): 소수점부터 뒤는 버린다', () => {
  assert.equal(cleanNumberText('1.5', true), '1')
  assert.equal(cleanNumberText('.5', true), '')
  assert.equal(cleanNumberText('5,400', true), '5400')
})

test('입력 마침 정리: 앞의 0과 어중간한 소수점', () => {
  assert.equal(normalizeNumberText('.5'), '0.5')
  assert.equal(normalizeNumberText('007'), '7')
  assert.equal(normalizeNumberText('000'), '0')
  assert.equal(normalizeNumberText('0.5'), '0.5')
  assert.equal(normalizeNumberText('5.'), '5')
  assert.equal(normalizeNumberText('.'), '')
  assert.equal(normalizeNumberText(''), '')
})
