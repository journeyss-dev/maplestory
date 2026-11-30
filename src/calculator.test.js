import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reducer, initialState } from './calculator.js'

const run = (steps) =>
  steps.split(' ').reduce((s, t) => {
    if (/^\d$/.test(t)) return reducer(s, { type: 'num', value: t })
    if (t === '.') return reducer(s, { type: 'dot' })
    if (t === '=') return reducer(s, { type: 'equals' })
    if (t === 'AC') return reducer(s, { type: 'clear' })
    return reducer(s, { type: 'op', value: t })
  }, initialState).current

test('사칙연산', () => {
  assert.equal(run('1 2 + 8 ='), '20')
  assert.equal(run('6 * 7 ='), '42')
  assert.equal(run('5 - 8 ='), '-3')
})

test('0으로 나누기', () => assert.equal(run('9 / 0 ='), 'Error'))
test('부동소수점 보정', () => assert.equal(run('0 . 1 + 0 . 2 ='), '0.3'))
test('연속 연산', () => assert.equal(run('2 + 3 * 4 ='), '20'))
