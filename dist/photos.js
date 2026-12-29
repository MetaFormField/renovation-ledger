// Store image bytes separately so photos do not exhaust localStorage.
let dbPromise
function galleryDB(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open('ledgerPictures',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('images')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>resolve(req.result)
 })
 return dbPromise
}
async function pictures(mode,run){
 const db=await galleryDB()
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('images',mode)
  const req=run(tx.objectStore('images'))
  tx.oncomplete=()=>resolve(req?.result)
  tx.onabort=()=>reject(tx.error)
 })
}
function pictureKeys(r){return String(r.photoIds||'').split(',').filter(id=>/^[a-f0-9-]{36}$/.test(id))}
const photoKey=()=>crypto.randomUUID()
async function getPhoto(id){
 const value=await pictures('readonly',s=>s.get(id))
 if(!value)throw Error('图片未找到')
 return value
}
async function writePhotos(entries){
 if(entries.length)await pictures('readwrite',s=>{for(const [id,value] of entries)s.put(value,id)})
}
function releasePhotos(old){
 const used=new Set(state.rows.flatMap(pictureKeys))
 const remove=old.filter(id=>!used.has(id))
 if(remove.length)pictures('readwrite',s=>remove.forEach(id=>s.delete(id))).catch(console.warn)
}
async function photoBackup(){
 const copy=JSON.parse(JSON.stringify(state)),images={}
 for(const id of new Set(copy.rows.flatMap(pictureKeys)))images[id]=await getPhoto(id)
 return {...copy,images}
}
async function unpackPhotos(s){
 const ids=new Map(),entries=[]
 for(const r of s.rows){
  const mapped=pictureKeys(r).map(id=>{
   if(!ids.has(id)){
    const data=s.images?.[id]
    if(typeof data!=='string'||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(data))throw Error('图片数据不完整')
    ids.set(id,photoKey());entries.push([ids.get(id),data])
   }
   return ids.get(id)
  })
  r.photoIds=mapped.join(',')
 }
 delete s.images
 await writePhotos(entries)
 return s
}
async function compressPhoto(file){
 const url=URL.createObjectURL(file)
 try{
  const image=new Image()
  await new Promise((ok,fail)=>{image.onload=ok;image.onerror=fail;image.src=url})
  const canvas=document.createElement('canvas'),scale=Math.min(1,1440/Math.max(image.naturalWidth,image.naturalHeight))
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  const value=canvas.toDataURL('image/jpeg',.8)
  canvas.width=canvas.height=1
  if(!value.startsWith('data:image/jpeg;base64,'))throw Error()
  return value
 }finally{URL.revokeObjectURL(url)}
}
const photoMarkup=`<section id="photos">
 <h3>商品图片 <small id="pictureCount"></small></h3>
 <div id="gallery"></div>
 <input id="album" type="file" accept="image/*" multiple hidden>
 <small id="photoMessage" role="status"></small>
</section>`

function previewPhotos(panel,index){
 const strip=el('photoStrip')
 strip.replaceChildren()
 for(const image of panel.querySelectorAll('.preview img')){
  const slide=document.createElement('button')
  slide.type='button'
  slide.append(image.cloneNode())
  slide.onclick=()=>el('donePhoto').click()
  strip.append(slide)
 }
 showScreen(el('viewer'))
 const total=strip.children.length
 function update(current){
  el('photoPosition').textContent=(current+1)+' / '+total
  el('previousPhoto').disabled=current===0
  el('nextPhoto').disabled=current===total-1
 }
 function go(current){
  index=Math.min(total-1,Math.max(0,current))
  strip.scrollLeft=index*strip.clientWidth
  update(index)
 }
 strip.onscroll=()=>{
  if(!strip.clientWidth)return
  index=Math.round(strip.scrollLeft/strip.clientWidth)
  update(index)
 }
 el('previousPhoto').onclick=()=>go(index-1)
 el('nextPhoto').onclick=()=>go(index+1)
 el('viewer').onkeydown=e=>{
  if(e.key==='ArrowLeft')go(index-1)
  if(e.key==='ArrowRight')go(index+1)
 }
 go(index)
 el('donePhoto').focus({preventScroll:true})
}
function enableSorting(button,move){
 let timer,start,dragging=false,skipClick=false
 const tile=button.parentElement
 function finish(){
  clearTimeout(timer)
  dragging=false
  start=null
  tile.classList.remove('moving')
  tile.style.transform=''
 }
 button.oncontextmenu=e=>e.preventDefault()
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  skipClick=false
  start=e
  timer=setTimeout(()=>{
   dragging=skipClick=true
   tile.classList.add('moving')
   button.setPointerCapture(e.pointerId)
  },350)
 }
 button.addEventListener('touchmove',e=>{if(dragging)e.preventDefault()},{passive:false})
 button.onpointermove=e=>{
  if(!start)return
  const x=e.clientX-start.clientX,y=e.clientY-start.clientY
  if(dragging)tile.style.transform='translate('+x+'px,'+y+'px) scale(1.04)'
  else if(Math.hypot(x,y)>9)finish()
 }
 button.onpointercancel=finish
 button.onpointerup=e=>{
  const active=dragging
  finish()
  if(!active)return
  tile.style.pointerEvents='none'
  const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-tile]')
  tile.style.pointerEvents=''
  if(target)move(Number(target.dataset.tile))
 }
 button.addEventListener('click',e=>{
  if(skipClick){e.stopImmediatePropagation();skipClick=false}
 },true)
}
function attachPhotos(r){
 const original=pictureKeys(r),ids=original.slice(),pending=new Map()
 const panel=el('gallery'),msg=el('photoMessage'),form=panel.closest('form')
 let busy=false
 function renderGallery(){
  panel.replaceChildren()
  el('pictureCount').textContent=ids.length?ids.length+' 张':''
  for(const [index,id] of ids.entries()){
   const tile=document.createElement('div')
   tile.dataset.tile=index
   tile.innerHTML='<button type="button" class="preview" aria-label="放大商品图片"><img alt="商品图片"></button><button class="discard" type="button" aria-label="删除图片"><span>'+icon('close')+'</span></button>'
   const img=tile.querySelector('img')
   if(pending.has(id))img.src=pending.get(id)
   else getPhoto(id).then(value=>img.src=value).catch(()=>img.alt='图片不可用')
   img.draggable=false
   if(ids.length>1)enableSorting(tile.firstChild,target=>{
    if(index===target)return
    ids.splice(index,1)
    ids.splice(target,0,id)
    dirty=true
    renderGallery()
   })
   tile.firstChild.onclick=()=>{if(img.getAttribute('src'))previewPhotos(panel,index)}
   tile.lastChild.onclick=()=>{
    if(!window.confirm('确定删除这张图片吗？'))return
    ids.splice(index,1)
    pending.delete(id)
    dirty=true
    renderGallery()
    msg.textContent='保存后生效'
   }
   panel.append(tile)
  }
  const add=document.createElement('button')
  add.type='button'
  add.id='addPhoto'
  add.setAttribute('aria-label','添加商品图片')
  add.innerHTML=icon('plus')
  add.onclick=()=>el('album').click()
  panel.append(add)
 }
 function loading(value){
  busy=value
  for(const button of form.querySelectorAll('button,input[type=file]'))button.disabled=value
  el('close').disabled=value
 }
 async function choose(e){
  const files=Array.from(e.target.files)
  e.target.value=''
  if(!files.length)return
  loading(true);msg.textContent='正在处理图片…'
  let failed=0
  try{
   for(const file of files){
    try{
     const id=photoKey(),data=await compressPhoto(file)
     pending.set(id,data);ids.push(id);dirty=true
    }catch{failed++}
   }
   renderGallery()
   msg.textContent=failed?failed+' 张图片无法读取，请换用 JPG 或 PNG。':ids.length>1?'长按拖动排序，首张作为封面。':'点击图片可放大。'
  }finally{loading(false)}
 }
 el('album').onchange=choose
 renderGallery()
 return {original,async commit(obj){
  if(busy)return false
  loading(true)
  try{
   await writePhotos([...pending])
   obj.photoIds=ids.join(',')
   return true
  }catch{msg.textContent='图片保存失败，请检查浏览器可用空间，或移除新图片后再试。';msg.scrollIntoView({block:'center'});return false}
  finally{loading(false)}
 }}
}
let observer
function thumbnails(){
 observer?.disconnect()
 const load=node=>getPhoto(node.dataset.photo).then(data=>{if(node.isConnected)node.src=data}).catch(()=>node.hidden=true)
 if('IntersectionObserver' in window)observer=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);load(entry.target)}
 })
 document.querySelectorAll('img[data-photo]').forEach(node=>observer?observer.observe(node):load(node))
}
