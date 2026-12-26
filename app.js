const $=id=>document.getElementById(id)
const token=location.hash.slice(1)||sessionStorage.token
if(token) sessionStorage.token=token
history.replaceState(null,'','/')
const money=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
let data, busy=false
async function api(action='',payload,secret=''){
  const response=await fetch('/api'+action,{
    method:payload?'POST':'GET',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Review':secret},
    body:JSON.stringify(payload)
  })
  if(!response.ok) throw Error(({
    401:'Abra o link privado exibido no terminal.',
    403:'Acesso negado. Confira a chave de análise.',
    409:'Loja bloqueada ou transação já processada. Atualize o painel.',
    429:'Limite de requisições atingido. Aguarde um minuto.'
  })[response.status]||'Operação recusada. Confira os dados.')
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
  for(const [id,state] of Object.entries({balance:'Pago',held:'Em análise',returned:'Reembolsado'})){
    $(id).textContent=money(list.reduce((sum,p)=>sum+(p.state===state?p.cents:0),0))
  }
  const active=store.status==='Ativa'
  $('status').textContent='Conta • '+store.status
  $('submitCharge').disabled=!active
  $('rows').replaceChildren()
  if(!list.length) add($('rows'),'p','Simule a primeira cobrança para acompanhar o pagamento aqui.')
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
          $('warning').textContent=action==='confirm'?'Banir a loja e devolver '+money(p.cents)+' ao pagador?':'Liberar '+money(p.cents)+' como pagamento legítimo?'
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
    if(p.state==='Pago') button('Denunciar','report')
    if(p.state==='Pendente' && active) button('Simular quitação','settle')
    if(p.state==='Em análise'){
      button('Confirmar fraude','confirm')
      button('Descartar alerta','clear')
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
    $('error').textContent='Informe de R$ 0,01 a R$ 100.000,00 sem separador de milhar.'
    return
  }
  update('/charge',{store:$('shop').value,method:$('method').value,scenario:$('scenario').value,
    cents:Math.round(Number(value.replace(',','.'))*100),request:crypto.randomUUID()})
}
update()
