import test from 'node:test'
import assert from 'node:assert/strict'
import {gateway,methods,stores} from './engine.mjs'

const payment=(method='Crédito')=>({method,cents:12345,request:crypto.randomUUID(),store:stores[0],scenario:'Normal'})
test('seis meios e quitação única',()=>{
  const g=gateway(':memory:')
  for(const method of methods){
    const p=g.run('charge',payment(method))
    if(['Pix','Boleto'].includes(method)){
      assert.equal(p.state,'Pendente')
      assert.equal(g.run('settle',{id:p.id}).state,'Pago')
      assert.throws(()=>g.run('settle',{id:p.id}))
    }else assert.equal(p.state,'Pago')
  }
})
test('validação, recusa e idempotência',()=>{
  const g=gateway(':memory:')
  const p=payment()
  assert.equal(g.run('charge',p).id,g.run('charge',p).id)
  for(const patch of [{cents:2},{card:'teste'},{cents:-1},{cents:1.5},{method:'outro'}])
    assert.throws(()=>g.run('charge',{...p,...patch}))
  const {id}=g.run('charge',{...payment(),scenario:'Recusa'})
  assert.throws(()=>g.run('report',{id}))
})
test('bloqueio, isolamento, revisão e devoluções sem duplicação',()=>{
  const g=gateway(':memory:')
  const pix=g.run('charge',payment('Pix'))
  const first=g.run('charge',payment())
  const second=g.run('charge',{...payment(),scenario:'Alerta'})
  assert.throws(()=>g.run('settle',{id:pix.id}))
  assert.throws(()=>g.run('charge',payment()))
  g.run('charge',{...payment(),store:stores[1]})
  assert.throws(()=>g.run('clear',{id:second.id}))
  g.run('clear',{id:second.id},true)
  assert.equal(g.snapshot().stores[0].status,'Ativa')
  for(const {id,cents} of [first,second]){
    g.run('report',{id})
    assert.throws(()=>g.run('confirm',{id}))
    assert.equal(g.run('confirm',{id},true).cents,cents)
    assert.throws(()=>g.run('confirm',{id},true))
  }
  assert.equal(g.snapshot().stores[0].status,'Banida')
  assert.deepEqual(g.snapshot().refunds.map(r=>[r.payment,r.cents]),[[first.id,first.cents],[second.id,second.cents]])
  assert.equal(g.snapshot().payments.filter(p=>p.state==='Reembolsado').length,2)
})
