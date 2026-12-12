import {frame,el,field,btn,slider,select,file,download,clamp,color,renderPNG} from './ui.js';
export function primitive(kind){
  if(kind==='box'){return {v:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],f:[[0,1,2,3],[4,7,6,5],[0,4,5,1],[2,6,7,3],[1,5,6,2],[0,3,7,4]]}}
  const v=[],f=[],lat=10,lon=kind==='crystal'?6:22;
  if(kind==='crystal'){
    v.push([0,1.48,0],[0,-1.3,0]);for(let i=0;i<lon;i++){const a=i/lon*Math.PI*2;v.push([Math.cos(a),.25,Math.sin(a)]);v.push([Math.cos(a)*.78,-.55,Math.sin(a)*.78])}
    for(let i=0;i<lon;i++){const a=2+i*2,b=2+((i+1)%lon)*2;f.push([0,a,b],[a,a+1,b+1,b],[1,b+1,a+1])}return {v,f}
  }
  for(let i=0;i<=lat;i++)for(let j=0;j<lon;j++){
    const a=2*Math.PI*j/lon,b=i/lat*Math.PI*(kind==='ring'?2:1);
    v.push(kind==='ring'?[(.8+.28*Math.cos(b))*Math.cos(a),.28*Math.sin(b),(.8+.28*Math.cos(b))*Math.sin(a)]:[Math.sin(b)*Math.cos(a),Math.cos(b),Math.sin(b)*Math.sin(a)])
  }
  for(let i=0;i<lat;i++)for(let j=0;j<lon;j++){const a=i*lon+j,b=i*lon+(j+1)%lon;f.push([a,b,b+lon,a+lon])}
  return {v,f}
}
export function parseOBJ(text){
  if(text.length>2e6)throw Error('OBJ exceeds 2 MB.');const v=[],f=[];
  for(const raw of text.split(/\r?\n/)){
    const [tag,...parts]=raw.split('#')[0].trim().split(/\s+/);
    if(tag==='v'){const p=parts.slice(0,3).map(Number);if(p.length!==3||p.some(x=>!Number.isFinite(x)||Math.abs(x)>1e8))throw Error('Invalid vertex coordinate.');v.push(p)}
    if(tag==='f'){if(parts.length<3||parts.length>64)throw Error('Faces must have 3 to 64 vertices.');const a=parts.map(t=>{const n=Number(t.split('/')[0]);return n<0?v.length+n:n-1});if(a.some(n=>!Number.isInteger(n)||n<0||n>=v.length))throw Error('Invalid OBJ vertex index.');f.push(a)}
    if(v.length>6000||f.length>6000)throw Error('Import a mesh below 6,000 faces and vertices.')
  }
  if(!v.length||!f.length)throw Error('The OBJ must contain vertices and indexed faces.');
  const mid=[],span=[];for(let i=0;i<3;i++){const a=v.map(p=>p[i]),lo=Math.min(...a),hi=Math.max(...a);mid[i]=(lo+hi)/2;span[i]=hi-lo}
  const scale=2/(Math.max(...span)||1);return {v:v.map(p=>p.map((x,j)=>(x-mid[j])*scale)),f}
}
function obj(kind,name,x,y,s,fill){return {kind,name,x,y,z:0,s,angle:0,fill}}
const defaults=()=>({yaw:-.47,pitch:.3,distance:7,light:35,objects:[obj('crystal','Sea glass',-.76,.1,1.08,'#84e0cf'),obj('ball','Pearl',.84,-.38,.66,'#ffdea4'),obj('ring','Tidal ring',.6,-.81,1.14,'#5d9fa3')]});
function transform([x,y,z],o){
  const radians=Math.PI/180,rx=(o.rx||0)*radians,ry=o.angle*radians,rz=(o.rz||0)*radians;
  [y,z]=[y*Math.cos(rx)-z*Math.sin(rx),y*Math.sin(rx)+z*Math.cos(rx)];
  [x,z]=[x*Math.cos(ry)+z*Math.sin(ry),-x*Math.sin(ry)+z*Math.cos(ry)];
  [x,y]=[x*Math.cos(rz)-y*Math.sin(rz),x*Math.sin(rz)+y*Math.cos(rz)];
  return [x*o.s+o.x,y*o.s+o.y,z*o.s+o.z]
}
export function objText(objects,getMesh){
  let base=1;const rows=['# AERIUM scene · geometry in world space'];
  objects.forEach((o,i)=>{const m=getMesh(o);rows.push('o object_'+(i+1));m.v.forEach(p=>rows.push('v '+transform(p,o).map(v=>v.toFixed(5)).join(' ')));m.f.forEach(f=>rows.push('f '+f.map(v=>v+base).join(' ')));base+=m.v.length});
  return rows.join('\n')+'\n'
}
export async function mount(root,ctx){
  const ui=frame(root,ctx,'Orbit the scene by dragging. Select an object to edit its material and transform.');
  let scene=await ctx.store.get('scene',defaults());if(!scene||!Array.isArray(scene.objects))scene=defaults();let index=0,raf=0,drag=null;
  const cache=Object.fromEntries(['box','ball','ring','crystal'].map(k=>[k,primitive(k)]));const mesh=o=>o.kind==='custom'?o.mesh:cache[o.kind];
  const cv=el('canvas',{width:900,height:570,aria:'Shaded 3D scene, drag to orbit',tabIndex:0}),c=cv.getContext('2d'),list=el('ol',{class:'cr-list'}),edit=el('div',{class:'cr-main'});
  function camera(p){const a=scene.yaw,b=scene.pitch,x=Math.cos(a)*p[0]+Math.sin(a)*p[2],z=-Math.sin(a)*p[0]+Math.cos(a)*p[2];return [x,Math.cos(b)*p[1]-Math.sin(b)*z,Math.sin(b)*p[1]+Math.cos(b)*z]}
  function project(p){const [x,y,z]=camera(p),f=775/Math.max(1.3,scene.distance+z);return [450+x*f,308-y*f,z]}
  function line(a,b){const p=project(a),q=project(b);c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.stroke()}
  function draw(){
    const w=cv.width,h=cv.height,grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#b5cec8');grad.addColorStop(.6,'#e4f0e2');grad.addColorStop(1,'#93b7b0');c.fillStyle=grad;c.fillRect(0,0,w,h);c.lineWidth=1;c.strokeStyle='#416e6b35';
    for(let i=-6;i<=6;i++){line([i,-1.32,-5],[i,-1.32,5]);line([-6,-1.32,i],[6,-1.32,i])}
    const polygons=[];
    for(const o of scene.objects){const m=mesh(o);if(!m)continue;const world=m.v.map(p=>transform(p,o)),pts=world.map(project),rgb=[1,3,5].map(i=>parseInt(color(o.fill).slice(i,i+2),16));
      const shadow=project([o.x,-1.31,o.z]);c.fillStyle='#153f421a';c.beginPath();c.ellipse(shadow[0],shadow[1],80*o.s,16*o.s,0,0,Math.PI*2);c.fill();
      for(const face of m.f){const [a,b,d]=face.map(i=>world[i]),u=b.map((v,i)=>v-a[i]),v=d.map((x,i)=>x-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n)||1;
        const rad=scene.light*Math.PI/180,lit=Math.abs((n[0]*Math.cos(rad)*.8+n[1]*.6+n[2]*Math.sin(rad)*.8)/length),intensity=(scene.intensity??100)/100,brightness=.47+lit*.58*intensity,shine=Math.max(0,lit-.8)*200*intensity;
        polygons.push({p:face.map(i=>pts[i]),z:face.reduce((v,i)=>v+pts[i][2],0)/face.length,fill:'rgb('+rgb.map(v=>Math.round(clamp(v*brightness+shine,0,255))).join(',')+')'})
      }
    }
    polygons.sort((a,b)=>b.z-a.z);for(const poly of polygons){c.beginPath();poly.p.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=c.strokeStyle=poly.fill;c.lineWidth=.65;c.fill();c.stroke()}
  }
  function update(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})}
  function show(){
    list.replaceChildren(...scene.objects.map((o,i)=>{const b=btn(o.name,()=>{index=i;show()});b.setAttribute('aria-pressed',String(i===index));return el('li',{},b)}));edit.replaceChildren();const o=scene.objects[index];if(o)edit.append(field('Material color',el('input',{type:'color',value:color(o.fill),oninput:e=>{o.fill=e.target.value;update()}})),...[
      ['Position X','x',-3,3,.05],['Position Y','y',-3,3,.05],['Position Z','z',-3,3,.05],['Scale','s',.1,3,.05],['Rotation X','rx',0,360,1],['Rotation Y','angle',0,360,1],['Rotation Z','rz',0,360,1]
    ].map(([label,key,min,max,step])=>slider(label,min,max,o[key]??0,v=>{o[key]=v;update()},step)),
    btn('Remove object',()=>{scene.objects.splice(index,1);index=Math.max(0,index-1);show()}));draw()
  }
  function add(kind,name,custom){if(scene.objects.length>=12){ui.say('The scene holds twelve objects.');return}const o=obj(kind,name,0,0,.8,'#93cabe');if(custom)o.mesh=custom;scene.objects.push(o);index=scene.objects.length-1;show()}
  cv.onpointerdown=e=>{drag=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)};
  cv.onpointermove=e=>{if(!drag)return;scene.yaw+=(e.clientX-drag[0])*.012;scene.pitch=clamp(scene.pitch+(e.clientY-drag[1])*.008,-.8,1.2);drag=[e.clientX,e.clientY];update()};cv.onpointerup=cv.onpointercancel=()=>drag=null;
  cv.onkeydown=e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();scene.yaw+=e.key==='ArrowLeft'?-.12:e.key==='ArrowRight'?.12:0;scene.pitch=clamp(scene.pitch+(e.key==='ArrowDown'?-.1:e.key==='ArrowUp'?.1:0),-.8,1.2);update()};
  const zoom=slider('Camera distance',4,15,scene.distance,v=>{scene.distance=v;update()},.1);
  let kind='ball';ui.main.append(el('div',{class:'cr-surface'},cv),el('div',{class:'cr-row'},select(['ball','ring','crystal','box'],kind,v=>kind=v,'Primitive'),btn('Add object',()=>add(kind,kind)),btn('Reset camera',()=>{scene.pitch=.3;scene.yaw=-.47;zoom.querySelector('input').value=7;zoom.querySelector('input').dispatchEvent(new Event('input'))})),
    zoom,slider('Light direction',0,360,scene.light,v=>{scene.light=v;update()}),
    slider('Light intensity (%)',0,150,scene.intensity??100,v=>{scene.intensity=v;update()}));
  ui.side.append(file('Import Wavefront OBJ','.obj',async f=>{try{if(f.size>2e6)throw Error('OBJ exceeds 2 MB.');const text=await f.text();if(!ctx.signal.aborted)add('custom',f.name,parseOBJ(text))}catch(e){ui.say(e.message)}}),el('h3',{},'Scene objects'),list,edit);
  ui.actions.append(btn('Save scene',async()=>{try{await ctx.store.set('scene',scene);ui.say('Scene saved.')}catch(e){ui.say(e.message)}}),btn('Export OBJ',()=>download(new Blob([objText(scene.objects,mesh)],{type:'text/plain'}),'aerium-scene.obj'),true),btn('Render PNG',()=>renderPNG(cv,'aerium-scene.png')));show();return ()=>cancelAnimationFrame(raf)
}
