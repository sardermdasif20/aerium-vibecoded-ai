export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,Number(n)||0));
export const color=(x,f='#008a8a')=>/^#[0-9a-f]{6}$/i.test(x)?x:f;
export function el(tag,props={},...children){
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(props)){
    if(key==='class')node.className=value;
    else if(key.startsWith('on'))node.addEventListener(key.slice(2),value);
    else if(key==='aria')node.setAttribute('aria-label',value);
    else if(key==='style')Object.assign(node.style,value);
    else node[key]=value;
  }
  node.append(...children.filter(x=>x!=null));return node;
}
export function btn(label,fn,primary=false){
  return el('button',{type:'button',class:primary?'cr-primary':'',onclick:fn},label);
}
export function field(text,input){return el('label',{class:'cr-field'},el('span',{},text),input)}
export function slider(label,min,max,value,change,step=1){
  const out=el('output',{},String(value)),input=el('input',{type:'range',min,max,step,value,aria:label});
  input.addEventListener('input',()=>{out.value=input.value;change(Number(input.value))});
  const node=field(label,input);node.firstChild.append(out);return node;
}
export function select(items,value,change,label){
  return el('select',{aria:label,onchange:e=>change(e.target.value)},...items.map(item=>{
    const [v,s]=Array.isArray(item)?item:[item,item];
    return el('option',{value:v,selected:v===value},s)
  }));
}
export function file(label,accept,onFile,multiple=false){
  const inp=el('input',{type:'file',accept,multiple,aria:label});
  inp.addEventListener('change',()=>{if(inp.files.length)onFile(multiple?Array.from(inp.files):inp.files[0]);inp.value=''});
  return field(label,inp);
}
export function formatTime(s){s=Math.max(0,Number(s)||0);return `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`}
export function download(blob,name){
  const url=URL.createObjectURL(blob),a=el('a',{href:url,download:name});
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
export function renderPNG(canvas,name,type='image/png'){
  canvas.toBlob(b=>{if(b)download(b,name)},type,.93)
}
export function frame(root,ctx,subtitle){
  const status=el('p',{class:'cr-status',role:'status'},subtitle);
  const title=el('div',{class:'cr-title'},el('h2',{},ctx.name),status);
  const actions=el('div',{class:'cr-actions'});
  const header=el('header',{class:'cr-head'},title,actions);
  const main=el('div',{class:'cr-main'}),side=el('aside',{class:'cr-side','aria':'Inspector'});
  const shell=el('section',{class:'cr-shell'},header,el('div',{class:'cr-work'},main,side));root.replaceChildren(shell);
  return {main,side,shell,status,actions,say:text=>{status.textContent=text}};
}
export function loadStyle(){
  const href=new URL('./creative.css',import.meta.url).href;
  if(![...document.styleSheets].some(s=>s.href===href)&&!document.querySelector('link[data-cr-style]')){
    const link=el('link',{rel:'stylesheet',href});link.dataset.crStyle='1';document.head.append(link)
  }
}
export function audioCtx(){const AC=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AC)throw Error('Web Audio is unavailable in this browser.');return new AC()}
export function wav(buffer,start=0,end=buffer.length/buffer.sampleRate,gain=1,fade=0){
  const sr=buffer.sampleRate,n=Math.min(2,buffer.numberOfChannels),from=clamp(Math.round(start*sr),0,buffer.length),to=clamp(Math.round(end*sr),from,buffer.length);
  const samples=to-from,raw=new ArrayBuffer(44+samples*n*2),view=new DataView(raw);
  const str=(i,s)=>[...s].forEach((ch,j)=>view.setUint8(i+j,ch.charCodeAt(0)));
  str(0,'RIFF');view.setUint32(4,36+samples*n*2,true);str(8,'WAVE');str(12,'fmt ');view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,n,true);view.setUint32(24,sr,true);view.setUint32(28,sr*n*2,true);
  view.setUint16(32,n*2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,samples*n*2,true);
  const channels=Array.from({length:n},(_,c)=>buffer.getChannelData(c));
  for(let i=0;i<samples;i++){const f=fade?Math.min(1,i/(fade*sr),(samples-1-i)/(fade*sr)):1;
    for(let c=0;c<n;c++){const x=clamp(channels[c][i+from]*gain*f,-1,1);view.setInt16(44+(i*n+c)*2,x<0?x*32768:x*32767,true)}}
  return new Blob([raw],{type:'audio/wav'})
}
export function restrictedImage(file,onload,onerror){
  if(!['image/png','image/jpeg','image/webp','image/gif','image/avif'].includes(file.type)||file.size>25*1024*1024){onerror('Choose a PNG, JPEG, WebP, GIF or AVIF under 25 MB.');return}
  const img=new Image(),url=URL.createObjectURL(file);
  img.onload=()=>{URL.revokeObjectURL(url);if(img.naturalWidth*img.naturalHeight>32000000){onerror('The decoded image exceeds 32 megapixels.');return}onload(img)};
  img.onerror=()=>{URL.revokeObjectURL(url);onerror('The browser could not decode this image.')};img.src=url;
}

export async function transcribeRange(buffer,start,end,signal){
  const duration=end-start;
  if(duration<=0||duration>240)throw Error('Select up to four minutes to transcribe.');
  const offline=new OfflineAudioContext(1,Math.ceil(duration*16000),16000),source=offline.createBufferSource();
  source.buffer=buffer;source.connect(offline.destination);source.start(0,start,duration);
  const audio=wav(await offline.startRendering());
  const response=await fetch('/api/creative/transcribe',{method:'POST',headers:{'X-Aerium-Request':'workspace','Content-Type':'audio/wav'},body:audio,signal});
  const result=await response.json();
  if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:'The local transcription engine rejected this request.');
  return result.text;
}
