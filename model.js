const types = {startEvent:'Начало', task:'Задача', exclusiveGateway:'Решение', endEvent:'Конец'}
const size = n => n.type === 'task' ? [150,64] : n.type === 'exclusiveGateway' ? [54,54] : [44,44]
function endpoints(a,b){
  const dx=b.x-a.x, dy=b.y-a.y
  function border(n,sign){
    const [w,h]=size(n)
    const x=Math.abs(dx)/w, y=Math.abs(dy)/h
    const scale=n.type==='task'?Math.max(x,y):n.type==='exclusiveGateway'?x+y:Math.hypot(x,y)
    return [n.x+sign*dx/(2*scale),n.y+sign*dy/(2*scale)]
  }
  return [border(a,1),border(b,-1)]
}
function validate(nodes,edges){
  const starts=nodes.filter(n=>n.type==='startEvent')
  if(starts.length!==1) return 'Нужно одно начальное событие'
  if(!nodes.some(n=>n.type==='endEvent')) return 'Добавьте конечное событие'
  for(const n of nodes){
    const incoming=edges.filter(e=>e.to===n)
    const outgoing=edges.filter(e=>e.from===n)
    if(!n.name.trim()) return 'Укажите подпись элемента'
    if(n.type!=='startEvent'&&!incoming.length) return 'Нет входящего потока: '+n.name
    if(n.type!=='endEvent'&&!outgoing.length) return 'Нет исходящего потока: '+n.name
    if(n.type==='exclusiveGateway'&&(outgoing.length<2||new Set(outgoing.map(e=>e.name.trim())).size!==outgoing.length||outgoing.some(e=>!e.name.trim()))) return 'Задайте разные подписи для двух или более выходов шлюза'
    if(nodes.some(m=>m!==n&&Math.abs(m.x-n.x)<(size(m)[0]+size(n)[0])/2&&Math.abs(m.y-n.y)<(size(m)[1]+size(n)[1])/2)) return 'Раздвиньте элементы: '+n.name
  }
  function visit(seeds,from,to){
    const seen=new Set(seeds)
    for(const n of seen) for(const e of edges) if(e[from]===n) seen.add(e[to])
    return seen.size===nodes.length
  }
  if(!visit(starts,'from','to')) return 'Есть недоступные элементы'
  if(!visit(nodes.filter(n=>n.type==='endEvent'),'to','from')) return 'Есть путь без выхода к завершению'
}
const ns='http://www.omg.org/spec/'
const namespaces={bpmn:ns+'BPMN/20100524/MODEL',bpmndi:ns+'BPMN/20100524/DI',dc:ns+'DD/20100524/DC',di:ns+'DD/20100524/DI'}
function serialize(nodes,edges){
  const xml=document.implementation.createDocument(namespaces.bpmn,'bpmn:definitions')
  const root=xml.documentElement
  root.setAttribute('targetNamespace','urn:constructor:bpmn')
  function add(parent,tag,attrs){
    const el=xml.createElementNS(namespaces[tag.split(':')[0]],tag)
    for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v)
    parent.append(el)
    return el
  }
  const proc=add(root,'bpmn:process',{id:'Process_1',isExecutable:false})
  const diagram=add(root,'bpmndi:BPMNDiagram',{id:'Diagram_1'})
  const plane=add(diagram,'bpmndi:BPMNPlane',{id:'Plane_1',bpmnElement:'Process_1'})
  for(const {id,name,type,x,y} of nodes){
    add(proc,'bpmn:'+type,{id,name})
    const shape=add(plane,'bpmndi:BPMNShape',{id:'Shape_'+id,bpmnElement:id})
    const [width,height]=size({type})
    add(shape,'dc:Bounds',{x:x-width/2,y:y-height/2,width,height})
  }
  for(const {id,name,from,to} of edges){
    add(proc,'bpmn:sequenceFlow',{id,name,sourceRef:from.id,targetRef:to.id})
    const edge=add(plane,'bpmndi:BPMNEdge',{id:'Edge_'+id,bpmnElement:id})
    for(const [x,y] of endpoints(from,to)) add(edge,'di:waypoint',{x,y})
  }
  return new XMLSerializer().serializeToString(xml)
}
function parse(text){
  const xml=new DOMParser().parseFromString(text,'application/xml')
  const list=(prefix,tag)=>[...xml.getElementsByTagNameNS(namespaces[prefix],tag)]
  const proc=list('bpmn','process')
  if(proc.length!==1||xml.querySelector('parsererror')) throw Error()
  const nodes=[],edges=[],ids=new Set()
  for(const el of proc[0].children){
    const type=el.localName,id=el.id,name=el.getAttribute('name')||''
    if(!id||ids.has(id)||el.namespaceURI!==namespaces.bpmn||name.length>32) throw Error()
    ids.add(id)
    if(type==='sequenceFlow') continue
    if(!Object.hasOwn(types,type)) throw Error()
    const bounds=list('bpmndi','BPMNShape').find(s=>s.getAttribute('bpmnElement')===id).firstElementChild
    const [w,h]=size({type})
    const x=Number(bounds.getAttribute('x'))+w/2,y=Number(bounds.getAttribute('y'))+h/2
    if(!(x>=80&&x<=920&&y>=50&&y<=310)) throw Error()
    nodes.push({id,name,type,x,y})
  }
  for(const el of list('bpmn','sequenceFlow')){
    const from=nodes.find(n=>n.id===el.getAttribute('sourceRef')),to=nodes.find(n=>n.id===el.getAttribute('targetRef'))
    if(!from||!to||from===to||from.type==='endEvent'||to.type==='startEvent'||edges.some(e=>e.from===from&&e.to===to)) throw Error()
    edges.push({id:el.id,name:el.getAttribute('name')||'',from,to})
  }
  if(validate(nodes,edges)) throw Error()
  return {nodes,edges}
}
