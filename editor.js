const byId=id=>document.getElementById(id)
const canvas=byId('canvas'), label=byId('label'), status=byId('status')
let nodes=[], edges=[], selected=null, linking=false, source=null, drag=null
const id=()=> 'N'+crypto.randomUUID()
function message(text,error=false){
  status.textContent=text
  status.classList.toggle('error',error)
}
function select(item){
  selected=item
  label.disabled=byId('remove').disabled=!item
  label.value=item?.name||''
  render()
}
function svg(parent,tag,attrs,text){
  const el=document.createElementNS(canvas.namespaceURI,tag)
  for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value)
  if(text) el.textContent=text
  parent.append(el)
  return el
}
function caption(g,name,x,y){
  const lines=['']
  for(const word of name.split(' ')){
    const last=lines.length-1
    if(lines[last]&&(lines[last]+' '+word).length>14) lines.push(word)
    else lines[last]=(lines[last]+' '+word).trim()
  }
  lines.forEach((s,i)=>svg(g,'text',{x,y:y+18*(i-(lines.length-1)/2),...s.length>16?{textLength:130}:{}},s))
}
function render(){
  canvas.replaceChildren()
  const marker=svg(canvas,'marker',{id:'arrow',markerWidth:8,markerHeight:8,refX:8,refY:4,orient:'auto'})
  svg(marker,'path',{d:'M0 0 L8 4 L0 8 Z',fill:'#193e5b'})
  for(const e of edges){
    const [[x,y],[u,v]]=endpoints(e.from,e.to)
    const g=svg(canvas,'g',{'data-edge':e.id})
    const line={x1:x,y1:y,x2:u,y2:v}
    svg(g,'line',{...line,stroke:'transparent','stroke-width':20})
    svg(g,'line',{...line,stroke:selected===e?'#00928a':'#193e5b','stroke-width':selected===e?4:2,'marker-end':'url(#arrow)'})
    svg(g,'text',{x:(x+u)/2,y:(y+v)/2-12,stroke:'#f7fafc','stroke-width':5,'paint-order':'stroke'},e.name)
    g.onpointerdown=()=>{stopLink();select(e);message('Подпишите поток')}
  }
  for(const n of nodes){
    const g=svg(canvas,'g',{'data-node':n.id,transform:'translate('+n.x+' '+n.y+')',class:selected===n?'selected':''})
    const style={class:'shape',stroke:'#193e5b','stroke-width':n.type==='endEvent'?5:2,fill:'white'}
    if(n.type==='task') svg(g,'rect',{...style,x:-75,y:-32,width:150,height:64,rx:10})
    else if(n.type==='exclusiveGateway'){
      svg(g,'path',{...style,d:'M0 -27 L27 0 L0 27 L-27 0 Z'})
      svg(g,'path',{d:'M-10 -10 L10 10 M-10 10 L10 -10',stroke:'#193e5b','stroke-width':4})
    }else svg(g,'circle',{...style,r:22})
    caption(g,n.name,0,n.type==='task'?5:55)
    g.onpointerdown=event=>{
      if(linking) return link(n)
      select(n)
      message('Перетащите элемент или измените подпись')
      const p=point(event)
      drag={n,dx:p.x-n.x,dy:p.y-n.y}
      canvas.setPointerCapture(event.pointerId)
    }
  }
}
function point(event){
  return new DOMPoint(event.clientX,event.clientY).matrixTransform(canvas.getScreenCTM().inverse())
}
canvas.onpointermove=event=>{
  if(!drag) return
  const p=point(event)
  drag.n.x=Math.round(Math.max(80,Math.min(920,p.x-drag.dx)))
  drag.n.y=Math.round(Math.max(50,Math.min(310,p.y-drag.dy)))
  render()
}
canvas.onlostpointercapture=()=>drag=null
canvas.onpointerdown=e=>{if(e.target===canvas){stopLink();select(null);message('Выберите элемент')}}
function stopLink(){
  linking=false
  source=null
  byId('connect').classList.remove('active')
}
byId('connect').onclick=()=>{
  if(linking){stopLink();return message('Соединение отменено')}
  linking=true
  byId('connect').classList.add('active')
  select(null)
  message('Выберите источник потока')
}
function link(n){
  if(!source){
    if(n.type==='endEvent') return message('Из конечного события поток не выходит',true)
    source=n
    select(n)
    return message('Выберите цель потока')
  }
  if(n===source||n.type==='startEvent'||edges.some(e=>e.from===source&&e.to===n)) return message('Недопустимый переход',true)
  const edge={id:id(),from:source,to:n,name:''}
  edges.push(edge)
  stopLink()
  select(edge)
  message('Поток добавлен')
}
for(const btn of document.querySelectorAll('[data-type]')) btn.onclick=()=>{
  stopLink()
  const type=btn.dataset.type
  for(const y of [180,70,290]) for(const x of [90,290,500,710,910]){
    if(nodes.some(n=>Math.abs(n.x-x)<160&&Math.abs(n.y-y)<100)) continue
    const node={type,id:id(),name:types[type],x,y}
    nodes.push(node)
    select(node)
    message('Перетащите элемент или измените подпись')
    return
  }
  message('Освободите место на полотне',true)
}
label.oninput=()=>{selected.name=label.value;render();message('Подпись изменена')}
byId('remove').onclick=()=>{
  stopLink()
  edges=edges.filter(e=>e!==selected&&e.from!==selected&&e.to!==selected)
  nodes=nodes.filter(n=>n!==selected)
  select(null)
  message('Элемент удалён')
}
function check(){
  stopLink()
  select(null)
  const problem=validate(nodes,edges)
  message(problem||'Схема проверена. Ошибок нет',!!problem)
  return !problem
}
byId('check').onclick=check
byId('save').onclick=()=>{
  if(!check()) return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([serialize(nodes,edges)],{type:'application/xml'}))
  a.download='process.bpmn'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
byId('open').onclick=()=>byId('file').click()
byId('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file) return
  e.target.value=''
  try{
    const model=parse(await file.text())
    nodes=model.nodes
    edges=model.edges
    stopLink()
    select(null)
    message('Открыт файл '+file.name)
  }catch{message('Файл повреждён или формат не поддерживается',true)}
}
