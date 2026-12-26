import test from 'node:test'
import assert from 'node:assert/strict'
import {gateway,methods,stores} from './engine.mjs'

const payment=(method='Credit card')=>({method,cents:12345,request:crypto.randomUUID(),store:stores[0],scenario:'Normal'})
test('six payment methods and single settlement',()=>{
  const g=gateway(':memory:')
  for(const method of methods){
    const p=g.run('charge',payment(method))
    if(['Pix','Boleto'].includes(method)){
      assert.equal(p.state,'Pending')
      assert.equal(g.run('settle',{id:p.id}).state,'Paid')
      assert.throws(()=>g.run('settle',{id:p.id}))
    }else assert.equal(p.state,'Paid')
  }
})
test('validation, declines and idempotency',()=>{
  const g=gateway(':memory:')
  const p=payment()
  assert.equal(g.run('charge',p).id,g.run('charge',p).id)
  for(const patch of [{cents:2},{card:'test'},{cents:-1},{cents:1.5},{method:'outro'}])
    assert.throws(()=>g.run('charge',{...p,...patch}))
  const {id}=g.run('charge',{...payment(),scenario:'Decline'})
  assert.throws(()=>g.run('report',{id}))
})
test('blocking, isolation, review and unique refunds',()=>{
  const g=gateway(':memory:')
  const pix=g.run('charge',payment('Pix'))
  const first=g.run('charge',payment())
  const second=g.run('charge',{...payment(),scenario:'Alert'})
  assert.throws(()=>g.run('settle',{id:pix.id}))
  assert.throws(()=>g.run('charge',payment()))
  g.run('charge',{...payment(),store:stores[1]})
  assert.throws(()=>g.run('clear',{id:second.id}))
  g.run('clear',{id:second.id},true)
  assert.equal(g.snapshot().stores[0].status,'Active')
  for(const {id,cents} of [first,second]){
    g.run('report',{id})
    assert.throws(()=>g.run('confirm',{id}))
    assert.equal(g.run('confirm',{id},true).cents,cents)
    assert.throws(()=>g.run('confirm',{id},true))
  }
  assert.equal(g.snapshot().stores[0].status,'Banned')
  assert.deepEqual(g.snapshot().refunds.map(r=>[r.payment,r.cents]),[[first.id,first.cents],[second.id,second.cents]])
  assert.equal(g.snapshot().payments.filter(p=>p.state==='Refunded').length,2)
})
