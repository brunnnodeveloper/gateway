export const methods = ['Pix', 'Credit card', 'Debit card', 'Boleto', 'Apple Pay', 'Google Pay']
export const merchants = ['Lime House', 'Sun Studio']

export function simulation() {
  const payments = []
  const events = []

  function status(store) {
    const list = payments.filter(p => p.store === store)
    if (list.some(p => p.state === 'Refunded')) return 'Banned'
    return list.some(p => p.state === 'Under review') ? 'Blocked' : 'Active'
  }

  function record(p, action) {
    events.unshift({payment:p.id, store:p.store, action, created:new Date().toISOString().slice(0,19).replace('T',' ')})
    events.length = Math.min(events.length, 50)
    return p
  }

  function charge({store, method, cents, scenario}) {
    if (!merchants.includes(store) || status(store) !== 'Active') throw Error('This merchant cannot accept payments.')
    if (!methods.includes(method) || !['Normal','Decline','Alert'].includes(scenario)) throw Error('Select a valid payment method and scenario.')
    if (!Number.isSafeInteger(cents) || cents < 1 || cents > 10000000) throw Error('Amount must be between BRL 0.01 and 100,000.00.')
    const state = scenario === 'Decline' ? 'Declined' : scenario === 'Alert' ? 'Under review'
      : ['Pix','Boleto'].includes(method) ? 'Pending' : 'Paid'
    const p = {id:payments.length + 1, store, method, cents, state}
    payments.unshift(p)
    return record(p, state)
  }

  function change(id, action) {
    const p = payments.find(item => item.id === id)
    if (!p) throw Error('Payment not found.')
    if (action === 'settle' && p.state === 'Pending' && status(p.store) === 'Active') p.state = 'Paid'
    else if (action === 'report' && p.state === 'Paid') p.state = 'Under review'
    else if (action === 'clear' && p.state === 'Under review') p.state = 'Paid'
    else if (action === 'confirm' && p.state === 'Under review') p.state = 'Refunded'
    else throw Error('This action is unavailable for the current payment status.')
    return record(p, action === 'clear' ? 'Alert dismissed' : action === 'confirm' ? 'Fraud confirmed · Full refund' : p.state)
  }
  return {payments, events, status, charge, change}
}
