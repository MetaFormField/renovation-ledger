const $=s=>document.querySelector(s),el=id=>$('#'+id),dlg=el('editor'),cats=['全部','电器设备','全屋定制','施工辅材','硬装主材','厨卫五金','家具软装','其他费用']
const paths={home:'M3 11 12 3 21 11V21H3Z M9 21V14H15V21',save:'M4 15v5h16v-5M12 3v13m-5-5 5 5 5-5',plus:'M4 12h16M12 4v16',chart:'M4 20V10h4v10zM10 20V4h4v16zM16 20V8h4v12z',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',close:'M5 5l14 14M19 5 5 19',check:'M5 12l4 4 10-10',next:'M9 6l6 6-6 6',pen:'M4 16l13-13 4 4-13 13-5 1Z',room:'M4 21V4h16v17M4 11h16M12 11v10M9 15v2m6-2v2'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.innerHTML=icon(e.dataset.i))
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),yuan=n=>'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2}),has=n=>n!==''&&n!=null&&Number.isFinite(+n)
function newLedger(){return {version:1,budget:'',rows:data.flatMap((d,c)=>!c?[]:d.split('|').flatMap(g=>{let [place,...items]=g.split(' ');return items.map(name=>({c,name,place,qty:'1',on:false}))}))}}
let state=newLedger(),cat=0,dirty=false,locked=false
function valid(s){return s?.version===1&&(s.budget===''||has(s.budget))&&Array.isArray(s.rows)&&s.rows.every(r=>r&&Number.isInteger(r.c)&&r.c>=1&&r.c<=7&&typeof r.name==='string'&&typeof r.on==='boolean'&&Object.values(r).every(x=>['number','string','boolean'].includes(typeof x)))}
let key='homeLedger1'
const directoryKey='homeLedgerDirectory'
let directory={active:key,books:[{id:key,name:'装修小账本'}]}
let directoryText=null
let savedText=null
function readBook(id){
 const raw=localStorage.getItem(id)
 if(!raw)throw Error('账本数据缺失')
 const ledger=JSON.parse(raw)
 if(!valid(ledger))throw Error('账本内容无效')
 return {ledger,raw}
}
function storeLedger(ledger){
 if(locked||localStorage.getItem(key)!==savedText)throw Error('当前账本已在其他页面修改，请刷新后再试。')
 const raw=JSON.stringify(ledger)
 localStorage.setItem(key,raw)
 savedText=raw
}
try{
 directoryText=localStorage.getItem(directoryKey)
 if(directoryText){
  const stored=JSON.parse(directoryText)
  if(!stored.books.some(b=>b.id===stored.active))throw Error()
  directory=stored
  key=directory.active
 }
 if(directoryText||localStorage.getItem(key)){
  const loaded=readBook(key)
  state=loaded.ledger
  savedText=loaded.raw
 }else storeLedger(state)
}catch{locked=true}
function save(selection){
 try{storeLedger(state)}
 catch{locked=true;alert('无法保存当前账本，请先导出备份，再检查浏览器空间或刷新页面。')}
 render(selection)
}
const money=r=>{let [p,q]=r.c!==2?[r.price,r.qty]:r.mode==='展开'?[r.flat,r.fa]:r.mode==='投影'?[r.proj,r.pa]:[r.full,1];return has(p)&&has(q)?Math.round((p*q+Number(r.extra||0)+1e-9)*100)/100:null}
const sum=rs=>Math.round(rs.reduce((s,r)=>s+(money(r)||0),0)*100)/100
const stages=['全部','设计与准备','拆改与砌筑','水电与暖通','防水与铺贴','木工与吊顶','墙面与油漆','门窗与地板','全屋定制','厨卫与灯具安装','家具家电与软装','验收与入住','综合费用']
let byStage=false
function stageOf(r){
 if(stages.indexOf(r.stage)>0)return stages.indexOf(r.stage)
 const n=r.name||'',p=r.place
 if(r.c===2)return 8
 if(r.c===6)return 10
 if(r.c===5)return 9
 if(r.c===1)return /中央空调|新风|地暖|前置过滤|软水/.test(n)?3:/热水器|浴霸|马桶|晾衣架|门锁|毛巾架|油烟机|燃气灶|集成灶/.test(n)?9:10
 if(r.c===3){
  if(/拆除|清运|砌墙/.test(n))return 2
  return ({前期:1,水电:3,泥工:4,木工:5,油漆:6})[p]||12
 }
 if(r.c===4){
  if(/地板|踢脚线/.test(n))return 7
  if(/墙布|背景墙/.test(n))return 6
  return ({门窗:7,墙地面:4,吊顶:5,照明:9,电气:9})[p]||12
 }
 if(/验房|物业管理/.test(n))return 1
 if(/灯具安装|洁具安装|五金安装/.test(n))return 9
 if(/家电安装/.test(n))return 10
 return p==='入住'?11:12
}
function cap(s,j){
 const v=s.stageBudgets?.[j]
 return has(v)&&+v>=0?+v:null
}
function stageStats(j,showAmount=true){
 const picked=state.rows.filter(r=>r.on&&stageOf(r)===j),spent=sum(picked),limit=cap(state,j)
 const left=limit==null?null:Math.round((limit-spent)*100)/100
 const missing=picked.filter(r=>money(r)==null).length
 const budgetAndBalance='<span>预算 '+(limit==null?'未设':yuan(limit))+'</span>'+
  (left==null?'':'<span class="'+(left<0?'over':'')+'">'+(left<0?'超出':'剩余')+yuan(Math.abs(left))+'</span>')+
  (missing?'<span class="over">'+missing+' 项待补价</span>':'')
 if(!showAmount)return '<div class="stageStats">'+budgetAndBalance+'</div>'
 return '<div class="stageStats"><div class="stageBudgetBalance">'+budgetAndBalance+
  '</div><span class="stageSelected">已选 <b>'+yuan(spent)+'</b></span></div>'
}
function stagePlan(){
 openBox('装修阶段预算','<form><div class="content"><p class="muted">每个项目只计入一个阶段。阶段预算独立设置，不会改变装修总预算。</p><div id="allocation" role="status" aria-live="polite" aria-atomic="true"></div>'+stages.slice(1).map((s,i)=>'<label class="stageInput"><span><strong>'+s+'</strong><small>已选 '+yuan(sum(state.rows.filter(r=>r.on&&stageOf(r)===i+1)))+'</small></span><input type="number" min="0" step="0.01" inputmode="decimal" placeholder="预算（元）" value="'+(cap(state,i+1)??'')+'"></label>').join('')+'</div><div class="actions"><button class="primary">保存阶段预算</button></div></form>')
 const form=$('#editor form')
 function entries(){return ['',...Array.from(form.querySelectorAll('input'),x=>x.value)]}
 function refresh(){
  const cents=entries().reduce((a,b)=>a+Math.round(Number(b)*100),0)
  const remaining=Math.round(Number(state.budget)*100)-cents
  const message=!has(state.budget)?'尚未填写总预算，可先保存阶段预算。':
   remaining<0?'阶段预算合计超出总预算 '+yuan(-remaining/100)+'，仍可保存。':'未分配 '+yuan(remaining/100)
  const warn=!has(state.budget)||remaining<0
  el('allocation').innerHTML='已分配 '+yuan(cents/100)+'<br><span class="'+(warn?'allocationWarning':'')+'">'+message+'</span>'
 }
 refresh();form.oninput=()=>{dirty=true;refresh()}
 form.onsubmit=e=>{e.preventDefault();state.stageBudgets=entries();save();dismiss()}
}
function switchView(next,j=0){
 byStage=next
 el('byCat').setAttribute('aria-pressed',String(!next))
 el('byStage').setAttribute('aria-pressed',String(next))
 el('plan').hidden=!next
 $('nav').innerHTML=(next?stages:cats).map((name,i)=>'<button data-cat="'+i+'">'+name+'</button>').join('')
 $('nav').scrollLeft=0;tab(j)
 if(j)$('nav').children[j].scrollIntoView({block:'nearest',inline:'center'})
}
el('byCat').onclick=()=>switchView(false)
el('byStage').onclick=()=>switchView(true)
el('plan').onclick=stagePlan

const bar=$('.budgetBar')
const compact=el('compactBudget')
const reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')
let foldStart=0,foldDistance=1,lastFold=-1
function followScroll(){
 const progress=Math.min(1,Math.max(0,(window.scrollY-foldStart)/foldDistance))
 if(progress===lastFold)return
 lastFold=progress
 bar.style.setProperty('--fold',progress)
 bar.style.setProperty('--cut',progress*foldDistance+'px')
 const folded=progress>=0.5
 if(folded!==bar.classList.contains('folded')){
  bar.classList.toggle('folded',folded)
  el('summary').inert=folded
  compact.inert=!folded
 }
}
function measureBudget(){
 if($('main').hidden)return
 const inset=parseFloat(getComputedStyle(bar).top)||0
 foldStart=$('main header').getBoundingClientRect().bottom+window.scrollY+
  (parseFloat(getComputedStyle(bar).marginTop)||0)-inset
 foldDistance=Math.max(1,bar.offsetHeight-48)
 const width=compact.firstElementChild.offsetWidth+compact.lastElementChild.offsetWidth
 compact.style.setProperty('--fit',width?Math.min(1,Math.max(0,compact.clientWidth-32)/width):1)
 lastFold=-1
 followScroll()
}
compact.onclick=()=>window.scrollTo({top:0,behavior:reduceMotion?.matches?'instant':'smooth'})
window.addEventListener('scroll',followScroll,{passive:true})
window.addEventListener('resize',measureBudget)
if(window.ResizeObserver)new ResizeObserver(measureBudget).observe(bar)
function renderCompact(budget,total){
 const remaining=Math.round((Number(budget)-total)*100)/100
 const amount=value=>'¥'+Number(value.toFixed(2))
 compact.firstElementChild.textContent=has(budget)?amount(+budget)+'/'+amount(remaining):'—/—'
 compact.firstElementChild.classList.toggle('budget-over',has(budget)&&remaining<0)
 compact.lastElementChild.textContent='总价'+amount(total)
 compact.setAttribute('aria-label', '总预算和剩余预算 '+compact.firstElementChild.textContent+'，总价 '+amount(total)+'，点击回到顶部')
 measureBudget()
}

const collapsedGroups=new Set()
function groupHeader(name,ids){
 const selected=ids.map(i=>state.rows[i]).filter(row=>row.on)
 const missing=selected.filter(row=>money(row)==null).length
 const amount=missing===selected.length&&missing?'待补价':yuan(sum(selected))
 const groupKey=byStage?'stage-'+stages.indexOf(name):'cat-'+cats.indexOf(name)
 const expanded=!collapsedGroups.has(groupKey)
 return `<section class="group">
  <h3><button class="groupToggle" data-group="${groupKey}" aria-expanded="${expanded}" aria-controls="${groupKey}">
   <span class="groupInfo"><span>${esc(name)}</span>
    <span class="groupCounts">共 ${ids.length} 项 <b>已选 ${selected.length} 项</b></span>
   </span>
   <span class="groupAmount">${amount}${missing&&missing<selected.length?'<small>'+missing+' 项待补价</small>':''}</span>
   ${icon('next')}
  </button></h3>
  <div id="${groupKey}" ${expanded?'':'hidden'}>`
}
function toggleGroup(button){
 const key=button.dataset.group
 const collapse=button.getAttribute('aria-expanded')==='true'
 if(collapse)collapsedGroups.add(key)
 else collapsedGroups.delete(key)
 button.setAttribute('aria-expanded',String(!collapse))
 el(key).hidden=collapse
}

function render(selection){
let rs=state.rows,on=rs.filter(r=>r.on),miss=on.filter(r=>money(r)==null).length,total=sum(on),b=state.budget
const hasBudget=has(b),overBudget=hasBudget&&total>b
el('summary').innerHTML=`
 <div class="stats">
  <button id="budget"><small>总预算 ${icon('pen')}</small><b>${hasBudget?yuan(+b):'设置预算'}</b></button>
  <div><small>${overBudget?'已超预算':'剩余预算'}</small><b class="${overBudget?'budget-over':''}">${hasBudget?yuan(Math.abs(b-total)):'—'}</b></div>
 </div>
 <div class="selected-total">
  <small>已选总价</small><span class="pill">${on.length} 项</span>
  <div class="amount">${yuan(total)}</div>
 </div>`
el('budget').onclick=budget
renderCompact(b,total)
el('alert').innerHTML=miss?'<button class=warn>'+miss+' 项已选但缺少报价，暂未计入总价。查看项目</button>':''
el('alert').onclick=()=>reset(4)
let q=el('query').value.trim().toLowerCase(),f=el('filter').selectedIndex,groups=new Map(),n=0
const groupId=r=>byStage?stageOf(r):r.c
rs.map((r,i)=>({r,i})).sort((a,b)=>groupId(a.r)-groupId(b.r)||(b.r.editedAt||0)-(a.r.editedAt||0)).forEach(({r,i})=>{if(cat&&cat!==groupId(r)||![stages[stageOf(r)],...Object.values(r)].join(' ').toLowerCase().includes(q)||![true,r.on,money(r)!=null,money(r)==null,r.on&&money(r)==null][f])return
let k=byStage?stages[stageOf(r)]:cats[r.c];if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);n++})

el('count').textContent=n+' 项'
const listMarkup=[...groups].map(([g,ids])=>groupHeader(g,ids)+(byStage?stageStats(stages.indexOf(g),false):'')+ids.map(i=>{
let r=rs[i],m=money(r),focusText=highlights(r),info=['brand','model','color','store'].filter(k=>!r['focus_'+k]).map(k=>r[k]).filter(Boolean).join(' · ')
return '<div class=row><button class=check data-check="'+i+'" aria-label="选用'+esc(r.name)+'" aria-pressed="'+r.on+'"><span class="box '+(r.on?'checked':'')+'">'+(r.on?icon('check'):'')+'</span></button><button class=edit data-edit="'+i+'">'+(pictureKeys(r).length?'<img class="thumb" data-photo="'+pictureKeys(r)[0]+'" alt="">':'')+'<span>'+esc(r.name)+('<small>'+esc([byStage?cats[r.c]:stages[stageOf(r)],r.place].filter(Boolean).join(' · '))+'</small>')+(focusText?'<small class="important">★ '+focusText+'</small>':'')+(info?'<small>'+esc(info)+'</small>':'')+'</span>'+(m==null?'<em>'+(r.on?'待补价':'填报价')+'</em>':'<span class=price>'+yuan(m)+'</span>')+icon('next')+'</button></div>'}).join('')+'</div></section>').join('')||'<div class=empty>没有符合条件的项目<br><button class=wide onclick="reset()">显示全部</button></div>'
const list=el('list')
if(selection){
 const next=document.createElement('template')
 next.innerHTML=listMarkup
 const currentGroup=selection.closest('.group')
 const groupKey=currentGroup.querySelector('[data-group]').dataset.group
 const nextGroup=next.content.querySelector('[data-group="'+groupKey+'"]')?.closest('.group')
 if(!nextGroup)currentGroup.remove()
 else{
   for(const selector of ['.groupCounts','.groupAmount','.stageStats']){
   const current=currentGroup.querySelector(selector)
   const updated=nextGroup.querySelector(selector)
   if(current&&updated)current.innerHTML=updated.innerHTML
  }
  const updated=nextGroup.querySelector('[data-check="'+selection.dataset.check+'"]')
  if(!updated)selection.closest('.row').remove()
  else{
   selection.setAttribute('aria-pressed',updated.getAttribute('aria-pressed'))
   selection.innerHTML=updated.innerHTML
   const price=selection.nextElementSibling.querySelector('em')
   if(price)price.textContent=updated.nextElementSibling.querySelector('em').textContent
  }
 }
 if(!list.firstElementChild)list.replaceChildren(next.content)
}else{
 list.innerHTML=listMarkup
 thumbnails()
}
el('status').textContent=locked?'无法保存，请及时备份':'记录保存在此浏览器，请定期备份'

}
$('nav').innerHTML=cats.map((c,i)=>'<button data-cat="'+i+'">'+c+'</button>').join('')
function tab(i){cat=i;[...$('nav').children].forEach((b,j)=>b.classList.toggle('on',j===i));render()}
function reset(i=0){el('filter').selectedIndex=i;el('query').value='';$('nav').scrollLeft=0;tab(0);window.scrollTo(0,0)}
$('nav').onclick=e=>{if(e.target.dataset.cat)tab(+e.target.dataset.cat)}
el('query').oninput=()=>render();el('filter').onchange=()=>render()
el('list').onclick=e=>{let d=e.target.closest('button')?.dataset;if(d?.group)return toggleGroup(e.target.closest('button'));if(d?.check){let r=state.rows[d.check];r.on=!r.on;save(e.target.closest('button'))}if(d?.edit)edit(+d.edit)}
const stack=[]
function showScreen(screen){
 document.activeElement?.blur()
 const prev=stack.at(-1)?.screen
 if(prev===screen){window.scrollTo(0,0);return}
 stack.push({screen,y:window.scrollY})
 if(prev)prev.hidden=true
 else $('main').hidden=$('footer').hidden=true
 screen.hidden=false;window.scrollTo(0,0)
}
function hideScreen(){
 const item=stack.pop()
 if(!item)return
 item.screen.hidden=true
 if(stack.length)stack.at(-1).screen.hidden=false
 else $('main').hidden=$('footer').hidden=false
 window.scrollTo(0,item.y)
}
function ask(message,yes){
 const panel=document.createElement('dialog')
 panel.className='confirm-dialog'
 panel.setAttribute('aria-label','操作确认')
 panel.innerHTML='<p></p><form method="dialog"><button value="no" autofocus>否</button><button value="yes">是</button></form>'
 panel.firstChild.textContent=message
 panel.addEventListener('close',()=>{panel.remove();if(panel.returnValue==='yes')yes()},{once:true})
 document.body.append(panel)
 panel.showModal()
}
el('donePhoto').onclick=()=>{el('photoStrip').replaceChildren();hideScreen()}
function openBox(title,html){
 dlg.querySelector('.notice')?.remove()
 el('manage').hidden=true;el('manage').onclick=null
 el('title').textContent=title;el('body').innerHTML=html;dirty=false;showScreen(dlg)
}
function dismiss(){
 el('body').replaceChildren();dlg.querySelector('.notice')?.remove()
 window.requestAnimationFrame?.(updateTitle)
 dirty=false;hideScreen()
}
function closeBox(){if(dirty)ask('是否放弃未保存的修改？',dismiss);else dismiss()}
el('close').onclick=closeBox
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||!stack.length)return
 const top=stack.at(-1).screen
 if(top===dlg)el('close').click()
 else if(top===el('viewer'))el('donePhoto').click()
 else el('cancelFields').click()
})
function budget(){openBox('设置装修总预算','<form class=content><label>总预算（元）<input type=number inputmode=decimal min=0 step=.01 value="'+esc(state.budget)+'" placeholder="填写金额，留空可取消预算"></label><button class="wide primary">保存预算</button></form>');$('form').onsubmit=e=>{e.preventDefault();state.budget=$('form input').value;save();dismiss()}}
const sizes=['width','height','depth']
const reservedSizes={reservedWidth:'预留宽度',reservedHeight:'预留高度',reservedDepth:'预留进深（厚度）'}
function definitions(r){
 const fields={name:'项目名称',c:'分类',stage:'装修阶段',place:'位置 / 分组',brand:'品牌 / 商家',model:r.c===2?'板材型号':'型号',width:'宽度',height:'高度',depth:'进深（厚度）'}
 Object.assign(fields,r.c===2?{color:'颜色',mode:'计价方式',proj:'投影单价（元/㎡）',pa:'投影面积（㎡）',flat:'展开单价（元/㎡）',fa:'展开面积（㎡）',full:'整单报价（元）'}:{price:'单价（元）',qty:'数量（平米）'},{extra:'增减项（优惠填负数）',store:'门店 / 联系人',date:'报价日期',note:'备注'})
 if(r.c===1)Object.assign(fields,reservedSizes)
 for(const key of Object.keys(r))if(/^label_x\d+$/.test(key))fields[key.slice(6)]='自定义字段'
 return fields
}
function labelFor(r,k,defs){return String(r['label_'+k]||defs[k])}
function highlights(r){
 const defs=definitions(r)
 return Object.keys(defs).filter(k=>r['focus_'+k]).map(k=>{
 const value=k==='c'?cats[r.c]:k==='stage'?stages[stageOf(r)]:r[k]
 return esc(labelFor(r,k,defs))+'：'+(value==null||value===''?'待填':esc(value)+(sizes.includes(k)?' mm':''))
 }).join(' · ')
}
function manageFields(row,apply){
 const box=el('manager'), draft={...row},defs=definitions(draft)
 function line(k){
 const custom=/^x\d+$/.test(k)
 return '<div class="config" data-key="'+k+'"><label>'+esc(defs[k])+'<input maxlength="32" required aria-label="字段名称" value="'+esc(labelFor(draft,k,defs))+'"></label><label class="pin"><input type="checkbox" '+(draft['focus_'+k]?'checked':'')+'>重点</label>'+(custom?'<button type="button" aria-label="删除自定义字段" class="remove">'+icon('close')+'</button>':'')+'</div>'
 }
 const list=el('settings')
 list.innerHTML=Object.keys(defs).map(line).join('')
 list.onclick=e=>{
 const button=e.target.closest('.remove')
 if(!button)return
 const item=button.closest('.config'),k=item.dataset.key
 const remove=()=>{delete draft[k];delete draft['label_'+k];delete draft['focus_'+k];item.remove()}
 if(draft[k])ask('删除这个字段和已填写的内容？',remove)
 else remove()
 }
 el('newField').onclick=()=>{
 let k='x'+Date.now()
 while(Object.hasOwn(draft,'label_'+k))k+='1'
 defs[k]='自定义字段';draft['label_'+k]=''
 list.insertAdjacentHTML('beforeend',line(k))
 const input=list.lastElementChild.querySelector('input')
 input.value='';input.placeholder='例如：保修年限';input.focus();input.scrollIntoView({block:'center'})
 }
 el('fieldForm').onsubmit=e=>{
 e.preventDefault()
 const names=new Set()
 for(const item of list.children){
 const k=item.dataset.key,[title,focus]=item.querySelectorAll('input'),value=title.value.trim()
 if(!value||names.has(value)){alert('请填写不重复的字段名称');title.focus();return}
 names.add(value)
 if(value!==defs[k]||/^x\d+$/.test(k))draft['label_'+k]=value
 else delete draft['label_'+k]
 if(focus.checked)draft['focus_'+k]=true
 else delete draft['focus_'+k]
 }
 hideScreen();apply(draft)
 }
 el('cancelFields').onclick=()=>hideScreen()
 box.querySelector('.notice')?.remove();showScreen(box)
}
function edit(i=-1,copy){
let r=copy||state.rows[i]||{c:byStage?1:cat||1,stage:byStage&&cat?stages[cat]:'',qty:'1',on:false,name:''},fresh=i<0
openBox(fresh?'新增项目':'编辑报价','<form><div class=content>'+photoMarkup+'<div class=grid id=fields></div>'+(fresh?'':'<button type=button class=wide id=another>为此项目新增一份报价</button><button type=button class=danger id=del>删除此条记录</button>')+'</div><div class=actions><div><small>本项总价</small><b id=price></b></div><button class=primary>保存</button></div></form>')
el('manage').hidden=false
let autoStage=fresh&&!r.stage
const photos=attachPhotos(r)
function draw(){
 const defs=definitions(r),keys=Object.keys(defs)
 const nums=['qty','price','extra','flat','proj','pa','fa','full',...sizes,...Object.keys(reservedSizes)]
 function field(k){
 const title=esc(labelFor(r,k,defs))+(sizes.includes(k)&&r['focus_'+k]?'（mm）':'')
 const opts=k==='stage'?stages.slice(1):k==='c'?cats.slice(1):k==='mode'?['整单','投影','展开']:null
 const attrs=nums.includes(k)?'type=number step=any '+(k==='extra'?'inputmode=text':'min=0 inputmode=decimal'):k==='date'?'type=date':k==='name'?'required maxlength=80':''
 const input=opts?'<select name="'+k+'">'+opts.map(v=>'<option '+((k==='c'?cats[r.c]:k==='stage'?stages[stageOf(r)]:r.mode)===v?'selected':'')+'>'+v+'</option>').join('')+'</select>':'<input name="'+k+'" '+attrs+' value="'+esc(r[k])+'">'
 const control=k==='date'?'<span class="date-control">'+input+
 '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v5m10-5v5M3 10h18"/></svg></span>':input
 return '<label class="'+(k==='note'?'full':'')+'">'+title+control+'</label>'
 }
 const priceRows=r.c===2?[['mode','full'],['proj','pa'],['flat','fa']]:[['price','qty']]
 const topRows=[['name','brand'],...priceRows]
 const fixedKeys=new Set([...topRows.flat(),'c','stage','date','note','extra','store',...sizes,...Object.keys(reservedSizes)])
 const focus=keys.filter(k=>!fixedKeys.has(k)&&r['focus_'+k])
 const regular=keys.filter(k=>!fixedKeys.has(k)&&!r['focus_'+k])
 const pair=row=>'<div class="full grid">'+row.map(field).join('')+'</div>'
 const reserveKeys=Object.keys(reservedSizes)
 const reserveOn=r.reserveOn??reserveKeys.some(k=>r[k]!==''&&r[k]!=null)
 const toggle=r.c===1?'<label class="reserve-toggle"><input type="checkbox" role="switch" name="reserveOn" '+(reserveOn?'checked':'')+'>做预留</label>':''
 const reserved=r.c===1?'<section class="reserved-spec" '+(reserveOn?'':'hidden')+'><h3>预留规格（mm）</h3><div class="grid cols3">'+reserveKeys.map(field).join('')+'</div></section>':''
 const spec='<fieldset class="full spec dimensions"><legend>规格（mm）'+toggle+'</legend><div class="cols3">'+sizes.map(field).join('')+'</div>'+reserved+'</fieldset>'
 const dateAndSelection='<div class="full grid quote-date">'+field('date')+
 '<label class="choose"><input name=on type=checkbox '+(r.on?'checked':'')+'>选用此项</label></div>'
 el('fields').innerHTML=topRows.map(pair).join('')+spec+
 (focus.length?'<fieldset class="full spec focus"><legend>★ 重点</legend><div class="grid">'+focus.map(field).join('')+'</div></fieldset>':'')+
 regular.map(field).join('')+pair(['extra','store'])+pair(['c','stage'])+field('note')+dateAndSelection
 el('manage').onclick=()=>manageFields(values(),draft=>{r=draft;dirty=true;draw();window.scrollTo(0,0)})
 calc()
}
function values(){
 const values=Object.fromEntries(new FormData($('form')))
 return {...r,...values,c:cats.indexOf(values.c),on:!!values.on,reserveOn:values.c===cats[1]?!!values.reserveOn:r.reserveOn}
}
function calc(){let x=values(),p=money(x);el('price').textContent=p==null?(x.c===2?'待填'+x.mode+'报价':'待补价'):yuan(p)}
draw();$('form').oninput=()=>{dirty=true;calc()};$('form').onchange=e=>{if(e.target.name==='reserveOn')$('.reserved-spec').hidden=!e.target.checked;if(e.target.name==='stage')autoStage=false;if(e.target.name==='c'){r=values();if(autoStage)r.stage='';r.qty??='1';draw()}}
$('form').onsubmit=async e=>{e.preventDefault();let obj=values();obj.name=obj.name.trim();if(!obj.name)return alert('请填写项目名称');if(!await photos.commit(obj))return;obj.editedAt=Date.now(); if(fresh){let j=state.rows.findIndex(a=>a.name===obj.name&&a.c===obj.c&&a.place===obj.place);state.rows.splice(j<0?0:j+1,0,obj)}else state.rows[i]=obj;save();if(!locked)releasePhotos(photos.original);dismiss();if(fresh)reset();if(cat&&cat!==(byStage?stageOf(obj):obj.c))switchView(byStage,byStage?stageOf(obj):obj.c);const row=document.querySelector('[data-edit="'+state.rows.indexOf(obj)+'"]');if(row?.parentElement.parentElement.hidden)toggleGroup(row.closest('.group').querySelector('.groupToggle'));row?.closest('.group').scrollIntoView({block:'start'})}
if(!fresh){el('del').onclick=()=>{ask('确定删除这条记录和商品图片吗？',()=>{state.rows.splice(i,1);save();if(!locked)releasePhotos(photos.original);dismiss()})};el('another').onclick=()=>{if(dirty)return alert('请先保存当前报价，再新增另一份。');edit(-1,{...Object.fromEntries(Object.entries(r).filter(([key])=>/^(label_|focus_)/.test(key))),c:r.c,stage:stages[stageOf(r)],name:r.name,place:r.place,width:r.width||'',height:r.height||'',depth:r.depth||'',on:false,qty:r.qty||'1'})}}
}
el('add').onclick=()=>edit()
el('report').onclick=()=>{let a=state.rows.filter(r=>r.on);openBox('预算汇总','<div class=content><h2>已选 '+a.length+' 项　'+yuan(sum(a))+'</h2><p class=muted>其中 '+a.filter(r=>money(r)==null).length+' 项待补价，暂未计入金额</p>'+cats.slice(1).map((c,j)=>{let rs=a.filter(r=>r.c===j+1);return '<div class=split>'+c+'（'+rs.length+'）<b>'+yuan(sum(rs))+'</b></div>'}).join('')+'<button class="primary wide" id=only>查看已选明细</button><h2>装修阶段</h2><button class="wide" id="editPlan">设置各阶段预算</button>'+stages.slice(1).map((name,i)=>'<button class="stageReport" data-phase="'+(i+1)+'">'+name+'<small>查看材料</small>'+stageStats(i+1)+'</button>').join('')+'</div>');el('editPlan').onclick=stagePlan;dlg.querySelectorAll('.stageReport').forEach(b=>b.onclick=()=>{dismiss();reset();switchView(true,+b.dataset.phase);$('nav').scrollIntoView({block:'start'})});el('only').onclick=()=>{dismiss();reset(1)}}
reset()

function updateTitle(){
 const name=directory.books.find(book=>book.id===key).name
 document.title=name
 const label=el('bookName')
 label.textContent=name
 el('books').setAttribute('aria-label',name+'，打开账本列表')
 label.classList.toggle('fade',label.scrollWidth>label.clientWidth)
}
function commitDirectory(books,active){
 if(locked||directoryText!==localStorage.getItem(directoryKey))throw Error('账本列表已变化，请刷新后再试。')
 const next={books,active}
 const raw=JSON.stringify(next)
 localStorage.setItem(directoryKey,raw)
 directoryText=raw
 directory=next
}
function useBook(id,books=directory.books){
 const loaded=readBook(id)
 commitDirectory(books,id)
 key=id
 state=loaded.ledger
 savedText=loaded.raw
 collapsedGroups.clear()
 dismiss()
 reset()
 switchView(false)
 updateTitle()
}
function createBook(name,books=directory.books){
 const id='homeLedger-'+crypto.randomUUID()
 localStorage.setItem(id,JSON.stringify(newLedger()))
 try{useBook(id,[...books,{id,name}])}
 catch(error){if(directory.active!==id)localStorage.removeItem(id);throw error}
}
function deleteBook(book){
 ask('是否删除「'+book.name+'」及其中的报价和图片？删除后无法恢复。',()=>bookAction(()=>removeBook(book)))
}
function removeBook(book){
 const old=readBook(book.id).ledger
 const rest=directory.books.filter(item=>item.id!==book.id)
 if(!rest.length)createBook('装修小账本',rest)
 else if(book.id===key)useBook(rest[0].id,rest)
 else commitDirectory(rest,key)
 localStorage.removeItem(book.id)
 releasePhotos(old.rows.flatMap(pictureKeys))
 showBooks()
}
function bookAction(action){
 try{action()}
 catch(error){alert(error.name==='QuotaExceededError'?'浏览器空间不足，请先备份。':error.message)}
}
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null
function bookForm(book){
 openBox(book?'重命名账本':'新建账本',`<form class="content" id="bookForm">
  <label>账本名称<input id="newName" required autocomplete="off" placeholder="例如：新家装修"></label>
  <small id="nameCount"></small>
  <button class="primary wide">${book?'保存名称':'创建账本'}</button>
  <button type="button" class="wide" id="backBooks">返回账本列表</button></form>`)
 const input=el('newName')
 input.value=book?.name||''
 function validate(){
  const name=input.value.trim()
  const count=segmenter?Array.from(segmenter.segment(name)).length:Array.from(name).length
  el('nameCount').textContent=count+' / 16 字'
  input.setCustomValidity(!name?'请填写账本名称':count>16?'名称最多 16 个字':'')
  return name
 }
 validate()
 input.oninput=validate
 el('backBooks').onclick=showBooks
 el('bookForm').onsubmit=e=>{
  e.preventDefault()
  const name=validate()
  if(!input.reportValidity())return
  bookAction(()=>{
   if(!book)return createBook(name)
   commitDirectory(directory.books.map(item=>item.id===book.id?{...item,name}:item),key)
   updateTitle()
   showBooks()
  })
 }
 input.focus()
}
function showBooks(){
 openBox('账本列表','<div class="content bookListContent" id="bookList"></div><div class="bookListActions"><button class="primary wide" id="createBook">＋ 新建账本</button></div>')
 el('createBook').onclick=()=>bookForm()
 for(const book of directory.books){
  const card=document.createElement('div')
  card.className='bookCard'
  const ledger=book.id===key?state:readBook(book.id).ledger
  card.innerHTML=`<div class="bookCardHeader"><button class="openBook">${esc(book.name)}${book.id===key?'<small>当前</small>':''}</button>
   <button class="renameBook">重命名</button><button class="deleteBook">删除</button></div>
   <dl class="bookTotals"><div><dt>总预算</dt><dd>${has(ledger.budget)?yuan(ledger.budget):'未设置'}</dd></div>
   <div><dt>已选总价</dt><dd>${yuan(sum(ledger.rows.filter(row=>row.on)))}</dd></div></dl>`
  card.querySelector('.openBook').onclick=()=>bookAction(()=>useBook(book.id))
  card.querySelector('.renameBook').onclick=()=>bookForm(book)
  card.querySelector('.deleteBook').onclick=()=>bookAction(()=>deleteBook(book))
  el('bookList').append(card)
 }
}
el('books').onclick=showBooks
window.addEventListener('resize',updateTitle)
if(window.ResizeObserver)new ResizeObserver(updateTitle).observe(el('bookName'))
updateTitle()
