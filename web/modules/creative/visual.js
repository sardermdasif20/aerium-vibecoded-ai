import {frame,el,field,btn,slider,select,file,download,renderPNG,clamp,color,restrictedImage} from './ui.js';
import {landscape,palettes,vectorSource} from './art.js';

export async function mount(root,ctx){
  if(ctx.id==='pixel-art-studio')return pixels(root,ctx);
  if(['design-studio','icon-studio'].includes(ctx.id))return vector(root,ctx);
  return photo(root,ctx)
}
function surface(node){return el('div',{class:'cr-surface'},node)}
function paletteBar(onPick){
  return el('div',{class:'cr-swatches'},...['#17445a','#158785','#7cdbc0','#b6ecff','#fff1bf','#f09b78','#80587b','#ffffff'].map(c=>{
    const b=btn('',()=>onPick(c));b.style.background=c;b.setAttribute('aria-label','Use '+c);return b
  }))
}
async function pixels(root,ctx){
  const ui=frame(root,ctx,'Paint a sprite on the 24 × 24 grid.');const n=24;
  let cells=await ctx.store.get('pixels',null);if(!Array.isArray(cells)||cells.length!==n*n){
    cells=Array(n*n).fill('');for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const dx=x-11.5,dy=y-12.5;if(dx*dx/55+dy*dy/32<1||x>=18&&x<=21&&Math.abs(dy)<x-16)cells[y*n+x]=dy<0?'#7cdbc0':'#158785';
      if(x===8&&y===12)cells[y*n+x]='#17445a';
    }
  }
  let ink='#17445a',erase=false,mirror=false,undo=[],painting=false,lastCell=null;
  const cv=el('canvas',{width:480,height:480,class:'cr-pixel',tabIndex:0,aria:'Sprite grid. Use arrows to move and Space to paint.'}),c=cv.getContext('2d');
  let cursor=[12,12];function draw(){
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){c.fillStyle=cells[y*n+x]||((x+y)%2?'#e7efe8':'#f6faf5');c.fillRect(x*20,y*20,20,20)}
    if(document.activeElement===cv){c.strokeStyle='#de541a';c.lineWidth=2;c.strokeRect(cursor[0]*20+1,cursor[1]*20+1,18,18)}
  }
  function checkpoint(){undo.push(cells.slice());if(undo.length>24)undo.shift()}
  function paint(x,y){const v=erase?'':ink;cells[y*n+x]=v;if(mirror)cells[y*n+n-1-x]=v;draw()}
  function point(e){const rect=cv.getBoundingClientRect();return [clamp(Math.floor((e.clientX-rect.left)/rect.width*n),0,n-1),clamp(Math.floor((e.clientY-rect.top)/rect.height*n),0,n-1)]}
  cv.onpointerdown=e=>{checkpoint();painting=true;cv.setPointerCapture(e.pointerId);lastCell=point(e);paint(...lastCell)};
  cv.onpointermove=e=>{if(!painting)return;const now=point(e),steps=Math.max(Math.abs(now[0]-lastCell[0]),Math.abs(now[1]-lastCell[1]),1);
    for(let i=1;i<=steps;i++)paint(...now.map((v,k)=>Math.round(lastCell[k]+(v-lastCell[k])*i/steps)));lastCell=now};
  cv.onpointerup=cv.onpointercancel=()=>{painting=false};
  cv.onfocus=cv.onblur=draw;
  cv.onkeydown=e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(d){e.preventDefault();cursor=cursor.map((v,k)=>clamp(v+d[k],0,n-1));draw()}else if(e.key===' '){e.preventDefault();checkpoint();paint(...cursor)}};
  let scale=12;const picker=el('input',{type:'color',value:ink,oninput:e=>{ink=e.target.value;erase=false}});
  const er=btn('Eraser',()=>{erase=!erase;er.setAttribute('aria-pressed',String(erase))});
  ui.main.append(surface(cv),paletteBar(v=>{ink=v;picker.value=v;erase=false;er.setAttribute('aria-pressed','false')}));ui.side.append(field('Ink',picker),er,
    el('label',{class:'cr-check'},el('input',{type:'checkbox',onchange:e=>mirror=e.target.checked}),'Mirror brush'),
    btn('Undo stroke',()=>{if(undo.length){cells=undo.pop();draw()}}),btn('Clear grid',()=>{checkpoint();cells.fill('');draw()}),
    slider('Export scale',1,32,scale,v=>scale=v));
  ui.actions.append(btn('Save sprite',async()=>{await ctx.store.set('pixels',cells);ui.say('Sprite saved in your workspace.')}),btn('Export PNG',()=>{
    const out=el('canvas',{width:n*scale,height:n*scale}),g=out.getContext('2d');cells.forEach((v,i)=>{if(v){g.fillStyle=color(v);g.fillRect(i%n*scale,Math.floor(i/n)*scale,scale,scale)}});renderPNG(out,'aerium-sprite.png')
  },true));draw()
}
async function photo(root,ctx){
  const wall=ctx.id==='wallpaper-studio',ui=frame(root,ctx,wall?'Compose an original landscape and export it at the selected resolution.':'Import a photo or edit the included procedural landscape.');
  const defaults={width:960,height:600,seed:21,palette:'Lagoon',orb:true,brightness:100,contrast:100,saturation:100,hue:0,zoom:100,x:50,y:50,angle:0,flip:false,key:'#00ff00',tolerance:0};
  const s={...defaults,...await ctx.store.get('settings',{})};let input=null,sourceName='Procedural landscape',busy=false;
  const canvas=el('canvas',{aria:'Edited image preview'}),original=el('canvas',{width:1200,height:750});let lastArt='';
  function draw(){
    const w=canvas.width=clamp(s.width,32,3840),h=canvas.height=clamp(s.height,32,2160);
    const key=[s.palette,s.seed,s.orb].join();if(key!==lastArt){landscape(original.getContext('2d'),1200,750,s.palette,s.seed,s.orb);lastArt=key}
    const src=input||original,sw=src.naturalWidth||src.width,sh=src.naturalHeight||src.height;
    const c=canvas.getContext('2d',{willReadFrequently:true});c.save();c.translate(w/2,h/2);c.rotate(s.angle*Math.PI/180);if(s.flip)c.scale(-1,1);
    const angle=Math.abs(s.angle%180)===90,tw=angle?h:w,th=angle?w:h,scale=Math.max(tw/sw,th/sh)*s.zoom/100;
    const sx=(tw-sw*scale)*(s.x/100-.5),sy=(th-sh*scale)*(s.y/100-.5);
    c.filter='brightness('+s.brightness+'%) contrast('+s.contrast+'%) saturate('+s.saturation+'%) hue-rotate('+s.hue+'deg)';
    c.drawImage(src,sx-sw*scale/2,sy-sh*scale/2,sw*scale,sh*scale);c.restore();
    if(s.tolerance>0){const img=c.getImageData(0,0,w,h),rgb=[1,3,5].map(i=>parseInt(s.key.slice(i,i+2),16)),t=s.tolerance*s.tolerance;
      for(let i=0;i<img.data.length;i+=4){if((img.data[i]-rgb[0])**2+(img.data[i+1]-rgb[1])**2+(img.data[i+2]-rgb[2])**2<=t)img.data[i+3]=0}c.putImageData(img,0,0)}
    info.textContent=sourceName+' · '+w+' × '+h;
  }
  const info=el('span',{class:'cr-time'});let pending=0;const redraw=()=>{if(!pending)pending=requestAnimationFrame(()=>{pending=0;draw()})};
  function range(name,key,min,max,step=1){return slider(name,min,max,s[key],v=>{s[key]=v;redraw()},step)}
  ui.main.append(surface(canvas),info);
  const generate=()=>{input=null;sourceName='Procedural landscape';draw()};
  const resolution=select([['960x600','960 × 600'],['1920x1080','Full HD · 1920 × 1080'],['1080x1920','Portrait · 1080 × 1920'],['1080x1080','Square · 1080 × 1080'],['3840x2160','UHD · 3840 × 2160']],s.width+'x'+s.height,v=>{[s.width,s.height]=v.split('x').map(Number);draw()},'Canvas dimensions');
  ui.side.append(file('Import image','image/png,image/jpeg,image/webp,image/gif,image/avif',f=>restrictedImage(f,img=>{input=img;sourceName=f.name;draw()},ui.say)),
    field('Canvas',resolution),field('Landscape palette',select(Object.keys(palettes),s.palette,v=>{s.palette=v;generate()},'Landscape palette')),
    btn('New landscape',()=>{s.seed=Math.floor(Math.random()*200000);generate()}),el('label',{class:'cr-check'},el('input',{type:'checkbox',checked:s.orb,onchange:e=>{s.orb=e.target.checked;generate()}}),'Glass sphere'));
  const detail=el('details',{open:!wall},el('summary',{},'Photo adjustments'));
  detail.append(range('Crop zoom','zoom',100,400),range('Crop horizontal','x',0,100),range('Crop vertical','y',0,100),range('Brightness','brightness',40,180),range('Contrast','contrast',40,180),range('Saturation','saturation',0,200),range('Hue','hue',-180,180),btn('Rotate 90°',()=>{s.angle=(s.angle+90)%360;draw()}),btn('Flip horizontal',()=>{s.flip=!s.flip;draw()}),field('Chroma key',el('input',{type:'color',value:s.key,oninput:e=>{s.key=e.target.value;redraw()}})),range('Key tolerance','tolerance',0,255));
  ui.side.append(detail);
  let imgType='image/png';ui.actions.append(field('Format',select([['image/png','PNG'],['image/webp','WebP'],['image/jpeg','JPEG']],imgType,v=>imgType=v,'Export format')),btn('Save settings',async()=>{await ctx.store.set('settings',s);ui.say('Settings saved. Photo imports stay in this tab.')}),btn('Export image',()=>renderPNG(canvas,'aerium-'+(wall?'wallpaper':'image')+'.'+imgType.split('/')[1],imgType),true));
  if(!wall){const genBox=el('details',{},el('summary',{},'Local AI generation')),prompt=el('textarea',{placeholder:'Describe an image',maxLength:2000,aria:'Image prompt'});
    const go=btn('Generate with local engine',async()=>{if(busy||!prompt.value.trim())return;busy=true;go.disabled=true;ui.say('Contacting the configured image engine…');
      try{const response=await fetch('/api/creative/image',{method:'POST',headers:{'Content-Type':'application/json','X-Aerium-Request':'workspace'},body:JSON.stringify({prompt:prompt.value}),signal:ctx.signal});
        if(!response.ok){const j=await response.json();throw Error(j.detail||'Image generation failed.')}
        const blob=await response.blob();restrictedImage(new File([blob],'generation.png',{type:'image/png'}),img=>{input=img;sourceName='Local AI generation';draw();ui.say('Image received from the local engine.')},ui.say)
      }catch(e){if(!ctx.signal?.aborted)ui.say(e.message)}finally{busy=false;go.disabled=false}});
    genBox.append(prompt,go);ui.side.append(genBox)}
  draw();return ()=>cancelAnimationFrame(pending)
}
async function vector(root,ctx){
  const icon=ctx.id==='icon-studio',ui=frame(root,ctx,'Select a layer to edit it. Drag on the artboard to position it.');
  const make=(kind,x,y,size,fill,text='')=>({kind,x,y,size,fill,text,font:'serif'});
  const initial=icon?{w:512,h:512,bg:'#164454',layers:[make('circle',256,256,340,'#72d5b6'),make('triangle',256,248,200,'#fff1c4'),make('circle',256,269,68,'#168a83')]}:
    {w:840,h:515,bg:'#d8ebde',layers:[make('circle',630,225,370,'#a5cec0'),make('circle',697,270,240,'#5ca899'),make('triangle',594,285,160,'#f4cb92'),make('text',40,265,80,'#194d4d','Tidelands'),make('text',47,322,24,'#296760','A field journal')]};
  let doc=await ctx.store.get('artboard',initial);if(!Array.isArray(doc?.layers)||!doc.layers.length)doc=initial;
  let idx=doc.layers.length-1,ver=0,history=[];const canvas=el('canvas',{width:doc.w,height:doc.h,aria:'Vector artboard'}),g=canvas.getContext('2d'),layers=el('ol',{class:'cr-list'}),props=el('div',{class:'cr-main'});
  function snapshot(){history.push(JSON.stringify(doc));if(history.length>25)history.shift()}
  function paint(){const src=vectorSource(doc),img=new Image(),version=++ver;img.onload=()=>{if(version===ver){g.clearRect(0,0,doc.w,doc.h);g.drawImage(img,0,0)}};img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(src)}
  function show(){
    paint();layers.replaceChildren(...doc.layers.map((l,i)=>{const b=btn(l.kind==='text'?l.text||'Text':l.kind,()=>{idx=i;show()});b.setAttribute('aria-pressed',String(i===idx));return el('li',{},b)}).reverse());
    const l=doc.layers[idx];props.replaceChildren();if(!l)return;
    const property=(label,key,min,max)=>slider(label,min,max,l[key],v=>{l[key]=v;paint()});
    props.append(field('Layer color',el('input',{type:'color',value:l.fill,onchange:e=>{l.fill=e.target.value;paint()}})),property('Size','size',4,Math.max(doc.w,doc.h)),property('Horizontal','x',0,doc.w),property('Vertical','y',0,doc.h));
    if(l.kind==='text')props.append(field('Text',el('input',{value:l.text,maxLength:140,onchange:e=>{l.text=e.target.value;show()}})),field('Typeface',select(['serif','sans-serif'],l.font,v=>{l.font=v;paint()},'Typeface')));
    props.append(btn('Bring forward',()=>{if(idx<doc.layers.length-1){snapshot();[doc.layers[idx],doc.layers[idx+1]]=[doc.layers[idx+1],doc.layers[idx]];idx++;show()}}),
      btn('Delete layer',()=>{snapshot();doc.layers.splice(idx,1);idx=Math.max(0,idx-1);show()}))
  }
  let dragging=false;canvas.onpointerdown=e=>{if(!doc.layers[idx])return;snapshot();dragging=true;canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(!dragging)return;const r=canvas.getBoundingClientRect(),l=doc.layers[idx];l.x=Math.round(clamp((e.clientX-r.left)/r.width*doc.w,0,doc.w));l.y=Math.round(clamp((e.clientY-r.top)/r.height*doc.h,0,doc.h));paint()};canvas.onpointerup=canvas.onpointercancel=()=>{dragging=false;show()};
  const add=kind=>{if(doc.layers.length>=64){ui.say('The artboard holds up to 64 layers.');return}snapshot();doc.layers.push(make(kind,doc.w*.5,doc.h*.5,kind==='text'?45:120,'#158785',kind==='text'?'New text':''));idx=doc.layers.length-1;show()};
  ui.main.append(surface(canvas),el('div',{class:'cr-row'},...['circle','rectangle','triangle','text'].map(k=>btn('Add '+k,()=>add(k))),btn('Undo layer action',()=>{if(history.length){doc=JSON.parse(history.pop());idx=Math.max(0,doc.layers.length-1);show()}})));
  ui.side.append(field('Artboard background',el('input',{type:'color',value:doc.bg,oninput:e=>{doc.bg=e.target.value;paint()}})),el('h3',{},'Layers'),layers,props);
  ui.actions.append(btn('Save artboard',async()=>{await ctx.store.set('artboard',doc);ui.say('Artboard saved.')}),btn('Export SVG',()=>download(new Blob([vectorSource(doc)],{type:'image/svg+xml'}),'aerium-design.svg'),true),btn('Export PNG',()=>renderPNG(canvas,'aerium-design.png')));show()
}
