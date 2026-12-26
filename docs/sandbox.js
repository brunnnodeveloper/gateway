import { simulation, merchants, methods } from './simulation.mjs'

const $ = id => document.getElementById(id)
const money = cents => (cents / 100).toLocaleString('en-US', {style:'currency', currency:'BRL'})
let demo = simulation()

function add(parent, tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  parent.append(el)
  return el
}

function update(operation) {
  try {
    const p = operation()
    const message = {
      Pending:'Select Simulate settlement to complete the payment.',
      Paid:'Select Report to flag this payment and block the merchant.',
      Declined:'No funds were collected. Try the Normal scenario.',
      'Under review':'Confirm fraud to refund the payer or dismiss the alert to release the funds.',
      Refunded:'The original payer received a full simulated refund.'
    }
    render('#' + p.id + ' · ' + money(p.cents) + ' · ' + p.state + '. ' + message[p.state])
    $('rows').scrollTop = 0
    if (matchMedia('(max-width: 800px)').matches) $('guide').scrollIntoView({block:'start'})
  } catch (error) {
    $('error').textContent = error.message
  }
}

function review(p, action) {
  const confirm = action === 'confirm'
  $('decision').textContent = (confirm ? 'Confirm fraud' : 'Dismiss alert') + ' · #' + p.id
  $('warning').textContent = confirm
    ? 'Ban ' + p.store + ' for this simulation and refund ' + money(p.cents) + ' to the original payer?'
    : 'Release ' + money(p.cents) + ' as a legitimate payment?'
  const dialog = $('review')
  dialog.returnValue = ''
  dialog.onclose = () => {
    if (dialog.returnValue === 'yes') update(() => demo.change(p.id, action))
  }
  dialog.showModal()
}

function render(message = '') {
  const store = $('shop').value
  const status = demo.status(store)
  const list = demo.payments.filter(p => p.store === store)
  const active = status === 'Active'
  $('error').textContent = ''
  $('status').textContent = 'Account · ' + status
  $('guide').dataset.locked = String(!active)
  const hint = {
    Active: 'Try a Pix charge, simulate settlement, then report the payment to review it.',
    Blocked: 'Merchant blocked. Resolve all reports before accepting or settling payments.',
    Banned: 'Merchant banned. Switch merchants or reset the demo to accept new charges.'
  }
  $('guide').textContent = message && active ? message : [message,hint[status]].join(' ').trim()
  for (const field of $('charge').elements) field.disabled = !active
  for (const [id,state] of Object.entries({balance:'Paid',held:'Under review',returned:'Refunded'})) {
    $(id).textContent = money(list.reduce((sum,p) => sum + (p.state === state ? p.cents : 0), 0))
  }
  $('rows').replaceChildren()
  if (!list.length) add($('rows'),'p','Create a test charge to see its status here.')
  for (const p of list) {
    const row = add($('rows'),'div','')
    row.className = 'row'
    row.dataset.state = p.state
    const info = add(row,'div','#' + p.id + ' · ' + p.method)
    add(info,'div',money(p.cents))
    add(row,'small',p.state)
    function button(title, action) {
      const btn = add(row,'button',title)
      btn.dataset.action = action
      btn.onclick = () => {
        if (['confirm','clear'].includes(action)) review(p,action)
        else update(() => demo.change(p.id,action))
      }
    }
    if (p.state === 'Paid') button('Report','report')
    if (p.state === 'Pending' && active) button('Simulate settlement','settle')
    if (p.state === 'Under review') {
      button('Confirm fraud','confirm')
      button('Dismiss alert','clear')
    }
  }
  $('audit').replaceChildren()
  if (!demo.events.length) add($('audit'),'p','No events yet.')
  for (const e of demo.events) add($('audit'),'p',[e.created,e.store,'#'+e.payment,e.action].join(' · '))
}

for (const store of merchants) add($('shop'),'option',store)
for (const method of methods) add($('method'),'option',method)
$('shop').onchange = () => render()
$('charge').onsubmit = e => {
  e.preventDefault()
  const value = $('amount').value
  if (!/^\d{1,6}([,.]\d{1,2})?$/.test(value)) {
    $('error').textContent = 'Enter an amount such as 125.00 without a thousands separator.'
    return
  }
  update(() => demo.charge({store:$('shop').value, method:$('method').value,
    scenario:$('scenario').value, cents:Math.round(Number(value.replace(',','.')) * 100)}))
}
$('reset').onclick = () => {
  $('restart').returnValue = ''
  $('restart').showModal()
}
$('restart').onclose = () => {
  if ($('restart').returnValue !== 'reset') return
  demo = simulation()
  $('shop').selectedIndex = 0
  $('charge').reset()
  render()
}
document.querySelector('a[href="#tour"]').onclick = () => { $('tour').open = true }
render()
