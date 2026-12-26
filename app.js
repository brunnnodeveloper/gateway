const $=id=>document.getElementById(id)
const token=location.hash.slice(1)||sessionStorage.token
if(token) sessionStorage.token=token
history.replaceState(null,'','/')
const money=cents=>(cents/100).toLocaleString('en-US',{style:'currency',currency:'BRL'})
let data, busy=false
async function api(action='',payload,secret=''){
  const response=await fetch('/api'+action,{
    method:payload?'POST':'GET',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Review':secret},
    body:JSON.stringify(payload)
  })
  if(!response.ok) throw Error(({
    401:'Open the private link printed in your terminal.',
    403:'Access denied. Check your review key.',
    409:'Merchant blocked or transaction already processed. Refresh the dashboard.',
    429:'Rate limit reached. Wait one minute.'
  })[response.status]||'Request rejected. Check your inputs.')
  return response.json()
}
function add(parent,tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  parent.append(el)
  return el
}
function render(){
  const store=data.stores.find(s=>s.name===$('shop').value)
  const list=data.payments.filter(p=>p.store===store.name)
  for(const [id,state] of Object.entries({balance:'Paid',held:'Under review',returned:'Refunded'})){
    $(id).textContent=money(list.reduce((sum,p)=>sum+(p.state===state?p.cents:0),0))
  }
  const active=store.status==='Active'
  $('status').textContent='Account • '+store.status
  $('submitCharge').disabled=!active
  $('rows').replaceChildren()
  if(!list.length) add($('rows'),'p','Create a test charge to see its status here.')
  for(const p of list){
    const row=add($('rows'),'div','')
    row.className='row'
    const info=add(row,'div','#'+p.id+' · '+p.method)
    add(info,'div',money(p.cents))
    add(row,'small',p.state)
    function button(title,action){
      add(row,'button',title).onclick=()=>{
        if(['confirm','clear'].includes(action)){
          $('decision').textContent=title+' • #'+p.id
          $('warning').textContent=action==='confirm'?'Ban this merchant and refund '+money(p.cents)+' to the payer?':'Release '+money(p.cents)+' as a legitimate payment?'
          const dialog=$('review')
          dialog.returnValue=''
          dialog.onclose=()=>{
            const key=$('secret').value
            $('secret').value=''
            if(dialog.returnValue==='yes') update('/'+action,{id:p.id},key)
          }
          dialog.showModal()
        }else update('/'+action,{id:p.id})
      }
    }
    if(p.state==='Paid') button('Report','report')
    if(p.state==='Pending' && active) button('Simulate settlement','settle')
    if(p.state==='Under review'){
      button('Confirm fraud','confirm')
      button('Dismiss alert','clear')
    }
  }
  $('audit').replaceChildren()
  for(const e of data.events) add($('audit'),'p',e.created+' · #'+e.payment+' · '+e.action)
}
async function update(action,payload,key){
  if(busy)return
  busy=true
  $('error').textContent=''
  try{
    if(action) await api(action,payload,key)
    data=await api()
    if(!$('shop').length){
      for(const s of data.stores) add($('shop'),'option',s.name)
      for(const m of data.methods) add($('method'),'option',m)
    }
    render()
  }catch(e){$('error').textContent=e.message}
  finally{busy=false}
}
$('shop').onchange=render
$('charge').onsubmit=e=>{
  e.preventDefault()
  const value=$('amount').value
  if(!/^\d{1,6}([,.]\d{1,2})?$/.test(value)||Number(value.replace(',','.'))>100000||!Number(value.replace(',','.'))){
    $('error').textContent='Enter 0.01 to 100000.00 without a thousands separator.'
    return
  }
  update('/charge',{store:$('shop').value,method:$('method').value,scenario:$('scenario').value,
    cents:Math.round(Number(value.replace(',','.'))*100),request:crypto.randomUUID()})
}
update()
