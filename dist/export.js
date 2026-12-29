const currency='"¥"#,##0.00;[Red]-"¥"#,##0.00'
function paint(cell,color,text='173B36',bold=false){
 cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+color}}
 cell.font={name:'Microsoft YaHei',size:10,color:{argb:'FF'+text},bold}
 cell.alignment={vertical:'middle',wrapText:true}
}
function heading(row){
 row.height=32
 row.eachCell(cell=>{paint(cell,'17574E','FFFFFF',true);cell.alignment.horizontal='center'})
}
function formula(formula,result){return {formula,result}}
function itemFormula(n,custom){
 const missing='IF(A'+n+'="选用","待补价","")'
 const cost=(fields,add,fallback)=>'IF(COUNT('+fields.join(',')+')='+fields.length+',ROUND('+fields.join('*')+'+'+add+',2),'+fallback+')'
 if(!custom)return cost(['K'+n,'L'+n],'M'+n,missing)
 const quote=cols=>cost(cols.map(col=>col+n),'R'+n,missing)
 return 'IF(L'+n+'="展开",'+quote(['P','Q'])+',IF(L'+n+'="投影",'+quote(['N','O'])+','+quote(['M'])+'))'
}
function exportLedger(snapshot, blankRows=0){
 const book=new ExcelJS.Workbook()
 book.calcProperties.fullCalcOnLoad=true
 const summary=book.addWorksheet('预算总览')
 summary.columns=[23,21,17,17,20].map(width=>({width}))
 summary.mergeCells('A1:E1')
 summary.getCell('A1').value='装修预算总览'
 heading(summary.getRow(1))
 summary.getCell('A1').font={bold:true,size:15,color:{argb:'FFFFFFFF'}}
 heading(summary.getRow(3))
 summary.getRow(3).values=['总预算（元）','已选总价（元）','已选项数','待补价项数','剩余预算（元）']
 heading(summary.getRow(3))
 const selected=snapshot.rows.filter(r=>r.on),total=sum(selected),budget=has(snapshot.budget)?Number(snapshot.budget):null
 const missing=selected.filter(r=>money(r)==null).length
 summary.getRow(4).values=[budget,formula('B14',total),formula('C14',selected.length),formula('D14',missing),formula('IF(A4="","",A4-B4)',budget==null?'':Math.round((budget-total)*100)/100)]
 summary.getRow(6).values=['项目分类','已选金额（元）','已选项数','待补价项数','全部记录数']
 heading(summary.getRow(6))
 const numeric=new Set([...sizes,'extra','qty','price','flat','full','proj','fa','pa'])
 const formatMoney=new Set(['extra','price','flat','full','proj','total'])
 for(let c=1;c<cats.length;c++){
  const rows=snapshot.rows.filter(r=>r.c===c),picked=rows.filter(r=>r.on),custom=c===2
  const sheet=book.addWorksheet(cats[c],{views:[{state:'frozen',xSplit:2,ySplit:1,topLeftCell:'C2'}],pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0}})
  const defs={...definitions({c}),on:'是否选用',total:'总价（元）',focus:'重点字段',alias:'字段改名记录'}
  const keys=['on','name','place','total','focus','brand','model',...sizes,...(custom?['color','mode','full','proj','pa','flat','fa']:['price','qty']),'extra','store','date','note','stage']
  const extraNames=new Map()
  for(const r of rows)for(const k of Object.keys(definitions(r)))if(/^x\d+$/.test(k))extraNames.set(labelFor(r,k,{}),true)
  const names=[...extraNames.keys()]
  const headers=[...keys.map(k=>defs[k]+(sizes.includes(k)?'（mm）':'')),...names.map(n=>'自定义 · '+n),defs.alias,'记录信息']
  sheet.columns=headers.map((h,i)=>({width:({on:13,name:21,place:17,total:18,focus:29,model:23,extra:23,note:35,store:23}[keys[i]]||Math.max(16,Math.min(36,h.length*2+4)))}))
  sheet.getColumn(headers.length-1).width=34
  sheet.getColumn(headers.length).hidden=true
  heading(sheet.addRow(headers))
  function setDropdowns(row){
   row.getCell(1).dataValidation={type:'list',formulae:['"未选,选用"'],showErrorMessage:true}
   row.getCell(keys.indexOf('stage')+1).dataValidation={type:'list',formulae:['"'+stages.slice(1).join(',')+'"'],showErrorMessage:true}
   if(custom)row.getCell(12).dataValidation={type:'list',formulae:['"整单,投影,展开"'],showErrorMessage:true}
  }
  rows.forEach((r,i)=>{
   const n=i+2,d=definitions(r),extras=new Map(),hot=new Set(),focus=[],aliases=[]
   for(const k of Object.keys(d)){
    const label=labelFor(r,k,d)
    if(/^x\d+$/.test(k))extras.set(label,k)
    else if(label!==d[k])aliases.push(d[k]+' → '+label)
    if(r['focus_'+k]){hot.add(k);focus.push(label)}
   }
   const values=keys.map(k=>{
    if(k==='stage')return stages[stageOf(r)]
    if(k==='on')return r.on?'选用':'未选'
    if(k==='total')return formula(itemFormula(n,custom),money(r)??(r.on?'待补价':''))
    if(k==='focus')return focus.join('、')
    if(k==='mode')return r.mode||'整单'
    if(numeric.has(k))return has(r[k])?Number(r[k]):null
    return String(r[k]??'')
   })
   const row=sheet.addRow([...values,...names.map(name=>extras.has(name)?String(r[extras.get(name)]??''):''),aliases.join('\n'),JSON.stringify({
    id:c+'-'+n,order:snapshot.rows.indexOf(r),editedAt:r.editedAt||0,
    extra:[...extras.keys()],focus:[...hot].filter(k=>!/^x\d+$/.test(k)),
    customFocus:[...extras].filter(([,k])=>hot.has(k)).map(([name])=>name)
   })])
   row.height=30
   row.eachCell({includeEmpty:true},(cell,col)=>{
    const key=keys[col-1]||extras.get(names[col-1-keys.length])
    const marked=hot.has(key)||(key==='focus'&&focus.length)
    paint(cell,marked?'FFF0BC':key==='total'?'E0F1EC':i%2?'F0F6F5':'FFFFFF',marked?'764610':'173B36',!!marked||key==='total')
    if(formatMoney.has(key))cell.numFmt=currency
    if(col<headers.length&&typeof cell.value==='string')row.height=Math.min(400,Math.max(row.height,17*cell.value.split('\n').reduce((a,x)=>a+Math.max(1,Math.ceil(x.length*2/(sheet.getColumn(col).width-2))),0)+6))
   })
   setDropdowns(row)
  })
  for(let i=0;i<blankRows;i++){
   const row=sheet.getRow(rows.length+i+2)
   row.height=26
   keys.forEach((field,index)=>{
    const cell=row.getCell(index+1)
    paint(cell,field==='total'?'E0F1EC':i%2?'F0F6F5':'FFFFFF')
    if(formatMoney.has(field))cell.numFmt=currency
    if(field==='date')cell.numFmt='yyyy-mm-dd'
    if(field==='model')cell.numFmt='@'
    if(field==='total')cell.value=formula(itemFormula(row.number,custom),'')
   })
   setDropdowns(row)
  }
  const end=Math.max(2,rows.length+blankRows+1)
  sheet.autoFilter={from:'A1',to:{row:end,column:headers.length}}
  const range=k=>"'"+cats[c]+"'!"+k+"2:"+k+end
  summary.getRow(6+c).values=[cats[c],formula('SUMIF('+range('A')+',"选用",'+range('D')+')',sum(picked)),formula('COUNTIF('+range('A')+',"选用")',picked.length),formula('COUNTIF('+range('D')+',"待补价")',picked.filter(r=>money(r)==null).length),formula('COUNTA('+range('B')+')',rows.length)]
 }
 summary.getRow(14).values=['合计',...['B','C','D','E'].map((k,i)=>formula('SUM('+k+'7:'+k+'13)',[total,selected.length,missing,snapshot.rows.length][i]))]
 for(const n of [4,7,8,9,10,11,12,13,14]){
  const row=summary.getRow(n);row.height=29
  for(let i=1;i<=5;i++){
   const cell=row.getCell(i)
   paint(cell,n===4&&i===1?'FFF0BC':n===14||n===4?'DFF0E9':n%2?'F1F7F5':'FFFFFF','173B36',n===14||n===4)
   if(i===2||n===4&&(i===1||i===5))cell.numFmt=currency
  }
 }
 ;['在 A4 填写总预算。各分类表第一列可切换选用状态，待补价项目暂不计入总价。','浅黄色标出重点信息。每行是一份报价，表格右侧保留自定义字段和改名记录。','定制项目按所选方式计算。增减项按整行计入，优惠填写负数。'].forEach((text,i)=>{
  const n=16+i;summary.mergeCells('A'+n+':E'+n);summary.getCell('A'+n).value=text;summary.getRow(n).height=32;paint(summary.getCell('A'+n),'F1F7F5')
 })
 const phases=book.addWorksheet('阶段预算',{views:[{state:'frozen',ySplit:1}]})
 phases.columns=[24,19,19,19,16,16,18].map(width=>({width}))
 heading(phases.addRow(['装修阶段','阶段预算（元）','已选金额（元）','剩余（元）','已选项数','待补价项数','全部项目数']))
 const all=[]
 for(const [idx,name] of stages.slice(1).entries()){
  const j=idx+1,n=j+1,items=snapshot.rows.filter(r=>stageOf(r)===j),chosen=items.filter(r=>r.on)
  const amounts=[cap(snapshot,j),sum(chosen),null,chosen.length,chosen.filter(r=>money(r)==null).length,items.length]
  if(amounts[0]!=null)amounts[2]=Math.round((amounts[0]-amounts[1])*100)/100
  const terms=Array.from({length:4},()=>[])
  for(let c=1;c<cats.length;c++){
   const s=book.getWorksheet(cats[c])
   const ref=k=>"'"+cats[c]+"'!"+k+"2:"+k+Math.max(2,s.rowCount)
   const cond=ref(s.getColumn(s.getRow(1).values.indexOf('装修阶段')).letter)+',$A'+n
   const selected=cond+','+ref('A')+',"选用"'
   terms[0].push('SUMIFS('+ref('D')+','+selected+')')
   terms[1].push('COUNTIFS('+selected+')')
   terms[2].push('COUNTIFS('+cond+','+ref('D')+',"待补价")')
   terms[3].push('COUNTIF('+cond+')')
  }
  const row=phases.addRow([name,amounts[0],formula(terms[0].join('+'),amounts[1]),formula('IF(B'+n+'="","",B'+n+'-C'+n+')',amounts[2]??''),...terms.slice(1).map((arr,k)=>formula(arr.join('+'),amounts[k+3]))])
  all.push(amounts)
  row.height=29
  for(let k=1;k<=7;k++)paint(row.getCell(k),k===2?'FFF0BC':j%2?'F1F7F5':'FFFFFF')
 }
 const last=stages.length
 const line=phases.addRow(['合计',...['B','C','D','E','F','G'].map((col,k)=>{
  const result=all.reduce((t,a)=>t+(a[k]||0),0)
  return k===2?formula('B'+(last+1)+'-C'+(last+1),all.reduce((t,a)=>t+(a[0]||0)-a[1],0)):formula('SUM('+col+'2:'+col+last+')',result)
 })])
 heading(line)
 for(let k=2;k<=4;k++)phases.getColumn(k).numFmt=currency
 phases.mergeCells('A16:G16')
 phases.getCell('A16').value='各分类明细表可筛选装修阶段。合计剩余为已分配预算减去全部已选金额，未设预算的阶段按零分配。'
 phases.getRow(16).height=34
 paint(phases.getCell('A16'),'EAF4EF')
 if(blankRows){
  summary.getCell('A17').value='每行填写一个项目和一份报价。填写单价、数量和装修阶段后，在第一列选择“选用”。'
  summary.getCell('A18').value='定制类请选择整单、投影或展开计价，填写相应价格及面积。每个分类预留 '+blankRows+' 行。'
 }
 return book
}
async function withPhotos(snapshot){
 const book=exportLedger(snapshot)
 let sheet
 for(let c=1;c<cats.length;c++){
  const rows=snapshot.rows.filter(r=>r.c===c)
  for(const [i,r] of rows.entries()){
   for(const id of pictureKeys(r)){
    if(!sheet){
     sheet=book.addWorksheet('商品图片',{views:[{state:'frozen',ySplit:1}]})
     sheet.columns=[18,12,24,22,25,30,18].map(width=>({width}))
     sheet.getColumn(7).hidden=true
     heading(sheet.addRow(['分类','明细行号','项目','品牌','型号','商品图片','记录编号']))
    }
    const data=await getPhoto(id)
    const img=new Image();img.src=data;await img.decode()
    const scale=Math.min(175/img.naturalWidth,136/img.naturalHeight)
    const row=sheet.addRow([cats[c],i+2,r.name,r.brand||'',r.model||'','',c+'-'+(i+2)])
    row.height=112;row.eachCell(cell=>paint(cell,'EFF6F3'))
    sheet.addImage(book.addImage({base64:data,extension:'jpeg'}),{tl:{col:5,row:row.number-1},br:{nativeCol:5,nativeRow:row.number-1,nativeColOff:Math.round(img.naturalWidth*scale*9525),nativeRowOff:Math.round(img.naturalHeight*scale*9525)},editAs:'oneCell'})
   }
  }
 }
 return book
}
let excelLibrary
function loadExcel(){
 if(window.ExcelJS)return Promise.resolve(window.ExcelJS)
 if(!excelLibrary)excelLibrary=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.src='exceljs.min.js'
  script.onload=()=>resolve(window.ExcelJS)
  script.onerror=()=>{script.remove();reject(Error('Excel 组件加载失败，请重试。'))}
  document.head.appendChild(script)
 }).catch(error=>{excelLibrary=null;throw error})
 return excelLibrary
}
async function downloadLedger(template=false){
 const snapshot=template?{rows:[],budget:'',stageBudgets:[]}:JSON.parse(JSON.stringify(state))
 await loadExcel()
 const book=template?exportLedger(snapshot,100):await withPhotos(snapshot)
 const bytes=await book.xlsx.writeBuffer()
 const blob=new Blob([bytes],{type:workbookMime})
 const date=new Date().toLocaleDateString('sv-SE').replaceAll('/','-')
 const name=(template?'装修预算空白模板-':'装修预算清单-')+date+'.xlsx'
 const count=snapshot.rows.reduce((total,r)=>total+pictureKeys(r).length,0)
 const message=template?'空白模板已生成，7 个分类各预留 100 行。':
  '已导出全部 '+snapshot.rows.length+' 条记录、'+count+' 张图片，已选总价 '+yuan(sum(snapshot.rows.filter(r=>r.on)))+'。'
 return {blob,name,message}
}
