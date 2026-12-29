const workbookMime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const importNumbers=new Set([...sizes,'extra','qty','price','flat','full','proj','fa','pa'])
function readCell(cell){
 let value=cell.value
 if(value instanceof Date)return value.toISOString().slice(0,10)
 if(value&&typeof value==='object'){
  if('formula' in value||'sharedFormula' in value){
   if(value.result==null)throw Error('单元格 '+cell.address+' 的公式没有计算结果，请用 Excel 重新计算并保存。')
   value=value.result
  }else if(value.richText)value=value.richText.map(part=>part.text).join('')
  else if(value.text!=null)value=value.text
 }
 if(value!=null&&!['string','number','boolean'].includes(typeof value))throw Error('无法读取单元格 '+cell.address+'。')
 return value??''
}
function readAmount(value,cell,allowNegative=false){
 const cleaned=String(value).trim().replace(/[¥￥,，\s]/g,'')
 if(!cleaned)return ''
 const n=Number(cleaned)
 if(!Number.isFinite(n)||(!allowNegative&&n<0))throw Error(cell+' 需要填写有效数字。')
 return String(n)
}
function importDetails(book){
 const rows=[],references=new Map(),knownIds=new Map()
 let recognized=0
 const alt={on:['选用','选用状态'],name:['事项','项目名称'],price:['价格','价格(元)','单价(元)'],full:['整单价(元)'],proj:['投影单价(元/㎡)'],flat:['展开单价(元/㎡)'],pa:['投影面积(㎡)'],fa:['展开面积(㎡)'],extra:['增减项(元)'],place:['位置','分类'],brand:['品牌','品牌或商家'],model:['型号或规格'],store:['门店或联系人']}
 for(let c=1;c<cats.length;c++){
  const sheet=book.getWorksheet(cats[c])
  if(!sheet)continue
  const canonical={...definitions({c}),on:'是否选用'}
  let header,map
  for(let n=1;n<=Math.min(10,sheet.rowCount);n++){
   const columns=new Map()
   sheet.getRow(n).eachCell((cell,col)=>{if(typeof cell.value==='string')columns.set(cell.value.trim(),col)})
   const lookup=name=>columns.get(name)
   const mapped={}
   for(const [key,label] of Object.entries(canonical)){
    if(key==='c')continue
    const titles=[label+(sizes.includes(key)?'（mm）':''),label,...(alt[key]||[])]
    if(sizes.includes(key))titles.push(label+'(mm)')
    if(key==='depth')titles.push('进深(mm)','进深（mm）')
    mapped[key]=titles.map(lookup).find(Boolean)
   }
   if(mapped.name&&mapped.on){map=mapped;header={n,columns};break}
  }
  if(!header)throw Error('「'+sheet.name+'」找不到项目和选用状态的表头。')
  recognized++
  const extras=[...header.columns].filter(([name])=>name.startsWith('自定义 · ')).map(([name,col])=>[name.slice(6),col])
  const used=new Set([...Object.values(map),...extras.map(e=>e[1]),...['总价（元）','总价(元)','重点字段','字段改名记录','记录信息'].map(k=>header.columns.get(k))])
  for(const [label,col] of header.columns)if(!used.has(col)&&label!=='单位')extras.push([label,col])
  for(let n=header.n+1;n<=sheet.rowCount;n++){
   const row=sheet.getRow(n),get=col=>col?readCell(row.getCell(col)):'',named=k=>get(header.columns.get(k))
   const name=String(get(map.name)).trim()
   if(!name){
    if([...Object.entries(map).filter(([k])=>!['name','on','qty'].includes(k)).map(([,col])=>col),...extras.map(e=>e[1])].some(col=>get(col)!==''))throw Error(sheet.name+'第 '+n+' 行缺少项目名称。')
    continue
   }
   const pick=get(map.on)
   if(!['','未选','选用','☐ 未选','☑ 选用',true,false,1,0].includes(pick))throw Error(sheet.name+'第 '+n+' 行选用状态无法识别。')
   const r={c,name,on:['选用','☑ 选用',true,1].includes(pick)}
   for(const [k,col] of Object.entries(map)){
    if(!col||['name','on'].includes(k))continue
    const value=get(col)
    r[k]=importNumbers.has(k)?readAmount(value,sheet.name+' '+row.getCell(col).address,k==='extra'):String(value)
   }
   r.qty??='1'
   if(r.stage&&!stages.slice(1).includes(r.stage))throw Error(sheet.name+'第 '+n+' 行的装修阶段无法识别。')
   if(r.mode&&!['整单','投影','展开'].includes(r.mode))throw Error(sheet.name+'第 '+n+' 行的计价方式无法识别。')
   const metadata=named('记录信息')
   let meta={}
   if(metadata){try{meta=JSON.parse(metadata)||{}}catch{throw Error(sheet.name+'第 '+n+' 行的记录信息无效。')}}
   const definitionsForRow=definitions(r)
   const focus=String(named('重点字段'))
   const listed=new Set(focus.split('、'))
   const storedFocus=new Set(Array.isArray(meta.focus)?meta.focus:[])
   const storedCustom=new Set(Array.isArray(meta.customFocus)?meta.customFocus:[])
   const aliases=new Map(String(named('字段改名记录')).split('\n').map(line=>{const ix=line.indexOf(' → ');return ix<0?[]:[line.slice(0,ix),line.slice(ix+3)]}))
   const marked=col=>col&&row.getCell(col).fill?.fgColor?.argb==='FFFFF0BC'
   for(const [k,label] of Object.entries(definitionsForRow)){
    const alias=aliases.get(label)
    if(alias)r['label_'+k]=alias
    if(listed.has(alias||label)||marked(map[k])||storedFocus.has(k))r['focus_'+k]=true
   }
   extras.forEach(([label,col],i)=>{
    const value=get(col),highlight=listed.has(label)||marked(col)||storedCustom.has(label)
    if(value===''&&!highlight&&!(Array.isArray(meta.extra)&&meta.extra.includes(label)))return
    const k='x'+(i+1)
    r['label_'+k]=label;r[k]=String(value)
    if(highlight)r['focus_'+k]=true
   })
   if(Number.isFinite(meta.editedAt)&&meta.editedAt>0)r.editedAt=meta.editedAt
   references.set(c+':'+n,r)
   if(typeof meta.id==='string'&&!knownIds.has(meta.id))knownIds.set(meta.id,r)
   rows.push({r,order:Number.isInteger(meta.order)?meta.order:Infinity})
  }
 }
 if(!recognized)throw Error('请选择小账本导出的 .xlsx，文件中需要有七大分类的明细工作表。')
 rows.sort((a,b)=>a.order-b.order)
 return {rows:rows.map(entry=>entry.r),references,knownIds}
}
async function importLedger(book){
 const {rows,references,knownIds}=importDetails(book)
 const overview=book.getWorksheet('预算总览')
 let budget=''
 if(overview){
  if(readCell(overview.getCell('A3'))==='总预算（元）')budget=readAmount(readCell(overview.getCell('A4')),'总预算')
  else if(String(readCell(overview.getCell('C5'))).includes('总预算'))budget=readAmount(readCell(overview.getCell('C6')),'总预算')
 }
 const stageBudgets=stages.map(()=>'')
 book.getWorksheet('阶段预算')?.eachRow((row,n)=>{
  if(n===1)return
  const index=stages.indexOf(readCell(row.getCell(1)))
  if(index>0)stageBudgets[index]=readAmount(readCell(row.getCell(2)),'阶段预算 · '+stages[index])
 })
 const photoSheet=book.getWorksheet('商品图片'),images={}
 if(photoSheet)for(const photo of photoSheet.getImages()){
  const row=photoSheet.getRow(photo.range.tl.nativeRow+1)
  const idKey=readCell(row.getCell(7)),category=cats.indexOf(readCell(row.getCell(1)))
  const target=idKey?knownIds.get(idKey):references.get(category+':'+readCell(row.getCell(2)))
  if(!target)throw Error('商品图片表第 '+row.number+' 行找不到对应项目，请核对明细。')
  const image=book.getImage(photo.imageId)
  if(!image?.buffer)throw Error('商品图片表第 '+row.number+' 行图片无法读取。')
  const id=photoKey()
  const blob=new Blob([image.buffer],{type:'image/'+image.extension})
  if(['jpg','jpeg'].includes(image.extension)){
   images[id]=await new Promise((ok,fail)=>{
    const reader=new FileReader()
    reader.onload=()=>ok(String(reader.result).replace(/^data:image\/jpg;/,'data:image/jpeg;'))
    reader.onerror=fail
    reader.readAsDataURL(blob)
   })
  }else images[id]=await compressPhoto(blob)
  target.photoIds=[...pictureKeys(target),id].join(',')
 }
 return {version:1,budget,stageBudgets,rows,images}
}
function offerFile(blob,name,anchor){
 const url=URL.createObjectURL(blob),a=document.createElement('a')
 a.className='wide';a.download=name;a.href=url;a.textContent=name.includes('空白模板')?'保存空白模板':name.endsWith('.xlsx')?'保存当前清单':'保存备份文件'
 anchor.after(a)
 setTimeout(()=>URL.revokeObjectURL(url),300000)
 if(navigator.canShare&&typeof File==='function'){
  const files=[new File([blob],name,{type:blob.type})]
  if(navigator.canShare({files})){
   const button=document.createElement('button')
   button.className='wide';button.textContent='分享或存储到“文件”'
   button.onclick=()=>navigator.share({files}).catch(e=>{if(e.name!=='AbortError')alert('请使用保存按钮。')})
   a.after(button)
  }
 }
}
function configureData(){
 openBox('设置','<div class="content"><div class="dataActions"><button id="download">下载当前清单（Excel）</button><button id="template">下载空白模板（Excel）</button><button id="upload">上传 Excel</button><button id="backup">导出备份（含图片）</button><button id="restore">从备份恢复</button></div><p id="dataStatus" class="muted" role="status">可上传小账本导出的 Excel 或恢复 JSON 备份。文件在当前浏览器处理。</p><input hidden type="file" id="dataFile"></div>')
 const input=el('dataFile'),status=el('dataStatus')
 const buttons=[...dlg.querySelectorAll('.dataActions button')]
 function disable(value){buttons.forEach(button=>button.disabled=value);el('close').disabled=value}
 async function prepare(work){
  dlg.querySelectorAll('.notice,.wide').forEach(node=>node.remove())
  disable(true);status.textContent='正在生成文件…'
  try{
   const {blob,name,message}=await work()
   status.textContent=message||'文件已就绪'
   offerFile(blob,name,status)
  }catch(error){status.textContent=error.message||'生成失败，请重试。'}
  finally{disable(false)}
 }
 el('download').onclick=()=>prepare(downloadLedger)
 el('template').onclick=()=>prepare(()=>downloadLedger(true))
 el('backup').onclick=()=>prepare(async()=>({blob:new Blob([JSON.stringify(await photoBackup())],{type:'application/json'}),name:'装修清单-'+Date.now()+'.json'}))
 el('upload').onclick=()=>{input.accept='.xlsx,'+workbookMime;input.click()}
 el('restore').onclick=()=>{input.accept='.json,application/json';input.click()}
 input.onchange=async()=>{
  const file=input.files[0]
  if(!file)return
  const excel=input.accept.startsWith('.xlsx')
  input.value='';disable(true);status.textContent='正在读取文件…'
  dlg.querySelectorAll('.notice,.wide').forEach(node=>node.remove())
  try{
   let data
   if(excel){
    const Excel=await loadExcel(),book=new Excel.Workbook()
    try{await book.xlsx.load(await file.arrayBuffer())}
    catch{throw Error('无法打开此文件，请选择有效的 .xlsx 工作簿。')}
    data=await importLedger(book)
    if(!data.rows.length)throw Error("Excel 中尚无项目，请填写明细后再上传。")
   }else data=JSON.parse(await file.text())
   if(!valid(data))throw Error('数据结构无效，请选择小账本导出的文件。')
   const photos=Object.keys(data.images||{}).length
   status.textContent='已读取 '+data.rows.length+' 条项目和 '+photos+' 张商品图片。'
   ask('确认用文件中的 '+data.rows.length+' 条项目替换当前小账本？',async()=>{
    disable(true)
    const old=state.rows.flatMap(pictureKeys)
    let next
    try{
     next=await unpackPhotos(data)
     storeLedger(next)
     state=next;locked=false;releasePhotos(old);dismiss();reset()
    }catch{
     if(next)releasePhotos(next.rows.flatMap(pictureKeys))
     status.textContent='保存失败，请检查浏览器存储空间后重试。'
    }finally{disable(false)}
   })
  }catch(error){status.textContent=error.message||'读取失败，请核对文件。'}
  finally{disable(false)}
 }
}
el('settingsButton').onclick=configureData
