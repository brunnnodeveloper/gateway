import { DatabaseSync } from 'node:sqlite'

export const methods = ['Pix','Credit card','Debit card','Boleto','Apple Pay','Google Pay']
export const stores = ['Lime House','Sun Studio']
export function check(condition, status = 400) {
  if (!condition) throw Object.assign(new Error('Invalid operation'), {status})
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
  // Preserve holds, bans and retry keys from the original database.
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    const legacy = {
    "store": {
        "Casa Lima": "Lime House",
        "Estúdio Sol": "Sun Studio"
    },
    "method": {
        "Crédito": "Credit card",
        "Débito": "Debit card"
    },
    "state": {
        "Pago": "Paid",
        "Em análise": "Under review",
        "Pendente": "Pending",
        "Reembolsado": "Refunded",
        "Recusado": "Declined"
    },
    "scenario": {
        "Recusa": "Decline",
        "Alerta": "Alert"
    },
    "action": {
        "Pago": "Paid",
        "Em análise": "Under review",
        "Pendente": "Pending",
        "Reembolsado": "Refunded",
        "Recusado": "Declined",
        "Alerta descartado": "Alert dismissed",
        "Fraude confirmada • devolução integral": "Fraud confirmed • full refund"
    }
}
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const [column, labels] of Object.entries(legacy)) {
        const table = column === 'action' ? 'events' : 'payments'
        const update = db.prepare(`UPDATE ${table} SET ${column}=? WHERE ${column}=?`)
        for (const [old, current] of Object.entries(labels)) update.run(current, old)
      }
      db.exec('PRAGMA user_version=1; COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const get = id => db.prepare('SELECT * FROM payments WHERE id=?').get(id)
  const event = db.prepare('INSERT INTO events(payment,action) VALUES(?,?)')
  function status(store) {
    const states = db.prepare('SELECT DISTINCT state FROM payments WHERE store=?').all(store).map(p=>p.state)
    if (states.includes('Refunded')) return 'Banned'
    return states.includes('Under review') ? 'Blocked' : 'Active'
  }
  function execute(action, data, admin) {
    check(data && typeof data === 'object' && !Array.isArray(data))
    if (action === 'charge') {
      const {store,method,cents,request,scenario} = data
      check(Object.keys(data).length===5 && stores.includes(store) && methods.includes(method))
      check(Number.isSafeInteger(cents) && cents>0 && cents<=10000000)
      check(typeof request==='string' && /^[a-f0-9-]{36}$/.test(request))
      check(['Normal','Decline','Alert'].includes(scenario))
      const prior = db.prepare('SELECT * FROM payments WHERE request=?').get(request)
      if (prior) {
        check(Object.keys(data).every(k=>data[k]===prior[k]),409)
        return prior
      }
      check(status(store)==='Active',409)
      const state = scenario==='Decline' ? 'Declined' :
        scenario==='Alert' ? 'Under review' :
        ['Pix','Boleto'].includes(method) ? 'Pending' : 'Paid'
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
        check(p.state==='Pending' && status(p.store)==='Active',409)
        state='Paid'
        break
      case 'report':
        check(p.state==='Paid',409)
        state='Under review'
        break
      case 'confirm':
      case 'clear':
        check(admin,403)
        check(p.state==='Under review',409)
        state=action==='confirm' ? 'Refunded' : 'Paid'
        break
      default: check(false,404)
    }
    db.prepare('UPDATE payments SET state=? WHERE id=?').run(state,id)
    if (state==='Refunded') {
      db.prepare('INSERT INTO refunds(payment,cents) SELECT id,cents FROM payments WHERE id=?').run(id)
    }
    event.run(id, state==='Refunded' ? 'Fraud confirmed • full refund' :
      action==='clear' ? 'Alert dismissed' : state)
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
