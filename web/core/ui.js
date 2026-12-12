export function icon(name, size=20) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','ui-icon');svg.setAttribute('width',size);svg.setAttribute('height',size);
  svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');
  const use=document.createElementNS(svg.namespaceURI,'use');use.setAttribute('href','/assets/icons.svg#'+name);svg.append(use);return svg;
}
export function el(tag, props={}, ...children){
  const node=document.createElement(tag);
  for(const [key,val] of Object.entries(props)){
    if(key==='class')node.className=val;
    else if(key.startsWith('on'))node.addEventListener(key.slice(2),val);
    else if(key==='text')node.textContent=val;
    else if(val!==undefined&&val!==null)node.setAttribute(key,val);
  }
  children.flat().filter(x=>x!=null).forEach(x=>node.append(x));return node;
}
export function button(text, glyph, action, cls=''){
  return el('button',{class:cls,type:'button',onclick:action},glyph?icon(glyph,18):null,text?el('span',{text}):null);
}
export function ib(label,glyph,action){return el('button',{class:'icon-btn',title:label,'aria-label':label,onclick:action},icon(glyph,18));}
export function download(name, data, type='application/json'){
  const url=URL.createObjectURL(new Blob([data],{type}));const a=el('a',{href:url,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
export async function api(path, options={}){
  const headers=new Headers(options.headers||{});headers.set('X-Aerium-Request','workspace');
  if(options.body&&typeof options.body==='object'&&!(options.body instanceof FormData)&&!(options.body instanceof Blob)&&!(options.body instanceof URLSearchParams)){
    options={...options,body:JSON.stringify(options.body)};headers.set('Content-Type','application/json');
  } else if(typeof options.body==='string'&&!headers.has('Content-Type')) headers.set('Content-Type','application/json');
  const resp=await fetch(path,{...options,headers});if(!resp.ok){let msg=resp.statusText;try{const e=await resp.json();msg=typeof e.detail==='string'?e.detail:e.detail?.[0]?.msg||msg;}catch{}const err=new Error(msg);err.status=resp.status;throw err;}
  if(resp.status===204)return null;return resp.json();
}
export function store(namespace){
  const base='/api/store/'+encodeURIComponent(namespace);
  return {async get(key,fallback=null){try{return (await api(base+'/'+encodeURIComponent(key))).value;}catch(e){if(e.status===404)return fallback;throw e;}},
  set:(key,value)=>api(base+'/'+encodeURIComponent(key),{method:'PUT',body:{value}}),
  del:key=>api(base+'/'+encodeURIComponent(key),{method:'DELETE'}),
  list:async()=>(await api(base)).items};
}
