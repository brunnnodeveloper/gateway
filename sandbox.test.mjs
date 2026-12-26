import test from 'node:test'
import assert from 'node:assert/strict'
import { simulation, merchants, methods } from './docs/simulation.mjs'
import { gateway } from './engine.mjs'

test('browser and SQLite agree on all methods and scenarios', () => {
  for (const method of methods) {
    for (const scenario of ['Normal','Decline','Alert']) {
      const input = {method,scenario,store:merchants[0],cents:12500,request:crypto.randomUUID()}
      assert.equal(simulation().charge(input).state,gateway(':memory:').run('charge',input).state)
    }
  }
})

test('reports freeze settlement, refunds are unique, bans survive other reviews', () => {
  const s = simulation()
  const [store, other] = merchants
  const charge = (method, merchant=store) => s.charge({method,store:merchant,cents:200,scenario:'Normal'})
  const pending = charge('Pix')
  const a = charge('Credit card')
  const b = charge('Apple Pay')
  s.change(a.id,'report')
  assert.throws(() => charge('Boleto'))
  assert.throws(() => s.change(pending.id,'settle'))
  assert.equal(charge('Debit card', other).state,'Paid')
  s.change(a.id,'clear')
  assert.equal(s.change(pending.id,'settle').state,'Paid')
  s.change(a.id,'report')
  s.change(b.id,'report')
  assert.equal(s.change(a.id,'confirm').state,'Refunded')
  assert.throws(() => s.change(a.id,'confirm'))
  s.change(b.id,'clear')
  assert.equal(s.status(store),'Banned')
  assert.equal(simulation().status(store),'Active')
})
