import { DatabaseSync } from 'node:sqlite'

export const methods = ['Pix','Crédito','Débito','Boleto','Apple Pay','Google Pay']
export const stores = ['Casa Lima','Estúdio Sol']
export function check(condition, status = 400) {
  if (!condition) throw Object.assign(new Error('Operação inválida'), {status})
}

export function gateway(file) {
  const db = new DatabaseSync(file)
  db.exec(`
    CREATE TABLE IF NOT EXISTS payments(
      id INTEGER PRIMARY KEY, store TEXT, method TEXT, cents INTEGER,
      state TEXT, request TEXT UNIQUE, scenario TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS refunds(
      payment INTEGER PRIMARY KEY REFERENCES payments(id),
      cents INTEGER NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS events(
      id INTEGER PRIMARY KEY, payment INTEGER REFERENCES payments(id),
      action TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
  `)
  const get = id => db.prepare('SELECT * FROM payments WHERE id=?').get(id)
  const event = db.prepare('INSERT INTO events(payment,action) VALUES(?,?)')
  function status(store) {
    const states = db.prepare('SELECT DISTINCT state FROM payments WHERE store=?').all(store).map(p=>p.state)
    if (states.includes('Reembolsado')) return 'Banida'
    return states.includes('Em análise') ? 'Bloqueada' : 'Ativa'
  }
  function execute(action, data, admin) {
    check(data && typeof data === 'object' && !Array.isArray(data))
    if (action === 'charge') {
      const {store,method,cents,request,scenario} = data
      check(Object.keys(data).length===5 && stores.includes(store) && methods.includes(method))
      check(Number.isSafeInteger(cents) && cents>0 && cents<=10000000)
      check(typeof request==='string' && /^[a-f0-9-]{36}$/.test(request))
      check(['Normal','Recusa','Alerta'].includes(scenario))
      const prior = db.prepare('SELECT * FROM payments WHERE request=?').get(request)
      if (prior) {
        check(Object.keys(data).every(k=>data[k]===prior[k]),409)
        return prior
      }
      check(status(store)==='Ativa',409)
      const state = scenario==='Recusa' ? 'Recusado' :
        scenario==='Alerta' ? 'Em análise' :
        ['Pix','Boleto'].includes(method) ? 'Pendente' : 'Pago'
      const {lastInsertRowid:id} = db.prepare(
        'INSERT INTO payments(store,method,cents,state,request,scenario) VALUES(?,?,?,?,?,?)'
      ).run(store,method,cents,state,request,scenario)
      event.run(id,state)
      return get(id)
    }
    const {id} = data
    check(Object.keys(data).length===1 && Number.isSafeInteger(id))
    const p = get(id)
    check(p,404)
    let state
    switch(action) {
      case 'settle':
        check(p.state==='Pendente' && status(p.store)==='Ativa',409)
        state='Pago'
        break
      case 'report':
        check(p.state==='Pago',409)
        state='Em análise'
        break
      case 'confirm':
      case 'clear':
        check(admin,403)
        check(p.state==='Em análise',409)
        state=action==='confirm' ? 'Reembolsado' : 'Pago'
        break
      default: check(false,404)
    }
    db.prepare('UPDATE payments SET state=? WHERE id=?').run(state,id)
    if (state==='Reembolsado') {
      db.prepare('INSERT INTO refunds(payment,cents) SELECT id,cents FROM payments WHERE id=?').run(id)
    }
    event.run(id, state==='Reembolsado' ? 'Fraude confirmada • devolução integral' :
      action==='clear' ? 'Alerta descartado' : state)
    return get(id)
  }
  return {
    snapshot:()=>({methods,stores:stores.map(name=>({name,status:status(name)})),
      refunds:db.prepare('SELECT * FROM refunds ORDER BY payment').all(),
      payments:db.prepare('SELECT * FROM payments ORDER BY id DESC').all(),
      events:db.prepare('SELECT * FROM events ORDER BY id DESC LIMIT 50').all()}),
    run(...args) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = execute(...args)
        db.exec('COMMIT')
        return result
      } catch(error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  }
}
