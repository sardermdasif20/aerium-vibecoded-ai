export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k,v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : String(v));
  }
  for(const child of children.flat(Infinity)) if(child != null) node.append(child instanceof Node ? child : String(child));
  return node;
}
export function svg(tag, attrs={}, ...children) {
  const n = document.createElementNS('http://www.w3.org/2000/svg',tag);
  Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));
  children.flat(Infinity).forEach(c=> n.append(c));
  return n;
}
export const button = (label, action, kind='')=>el('button',{type:'button',class:kind,onclick:action},label);
export const label = (name,control)=>el('label',{},el('span',{},name),control);
export const select = choices=>el('select',{},...choices.map(x=>Array.isArray(x)?el('option',{value:x[0]},x[1]):el('option',{value:x},x)));
export const field = (type='text',props={})=>el('input',{type,...props});
export const panel = (...c)=>el('section',{class:'lf-panel'},...c);
export const bar = (...c)=>el('div',{class:'lf-bar'},...c);
export const list = (...c)=>el('div',{class:'lf-list'},...c);
export const heading=(t)=>el('h3',{},t);
export const muted=(t)=>el('p',{class:'lf-muted'},t);
export const stat=(l,v)=>el('div',{class:'lf-stat'},el('span',{},l),el('strong',{},v));
export const notice=()=>el('p',{class:'lf-notice',role:'status','aria-live':'polite'});
export const grid=(...c)=>el('div',{class:'lf-grid'},...c);
export const uid=()=>globalThis.crypto?.randomUUID?.() ?? ('r'+Date.now().toString(36)+Math.random().toString(36).slice(2));
export const day=(dt=new Date())=>[dt.getFullYear(),String(dt.getMonth()+1).padStart(2,'0'),String(dt.getDate()).padStart(2,'0')].join('-');
export const dayShift=(s,n)=>{const d=new Date(s+'T12:00:00'); d.setDate(d.getDate()+n); return day(d)};
export function download(filename,data,type='text/plain'){
  const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  const a=el('a',{href:url,download:filename}); a.click(); setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export function csv(rows){return rows.map(r=>r.map(x=>{let s=String(x??''); if(/^[=+@\-\t\r]/.test(s) && !Number.isFinite(Number(s))) s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n')}
export function form(action,...children){
  const n=el('form',{class:'lf-form'},...children);
  const msg=notice(); n.append(msg);
  n.addEventListener('submit',async e=>{e.preventDefault();const submit=n.querySelector('[type=submit]');if(submit?.disabled)return;
    if(submit)submit.disabled=true;
    try{msg.textContent='';await action(n,msg)}catch(err){msg.textContent=err.message??String(err)}finally{if(submit)submit.disabled=false}
  });
  return n;
}
export const submit=t=>el('button',{class:'lf-primary',type:'submit'},t);
export function saveButton(t,fn,ctx,kind=''){
  return button(t,async e=>{const b=e.currentTarget;b.disabled=true;try{await fn()}catch(err){ctx.notify(err.message??String(err))}finally{b.disabled=false}},kind);
}
export function inputDef(spec,val){
  const a={required:spec.required!==false,name:spec.key,maxlength:spec.maxlength??300,step:spec.step,min:spec.min,max:spec.max};
  const n=spec.options?select(spec.options):spec.type==='textarea'?el('textarea',{...a,rows:4,maxlength:spec.maxlength??14000}):field(spec.type||'text',a);
  n.name=spec.key; if(a.required)n.required=true; n.value=val??spec.default??(spec.type==='date'?day():spec.options?.[0]??'');
  return label(spec.label,n);
}
export const val=(n,key)=>n.elements.namedItem(key).value.trim();
export function toolIntro(root,studio,description){
  root.classList.add('lf-app');
  const top=el('div',{class:'lf-intro'},el('div',{},el('span',{class:'lf-kicker'},studio),el('p',{},description)));
  const body=el('div',{class:'lf-body'});root.replaceChildren(top,body);return body;
}
export function empty(title,details){return el('div',{class:'lf-empty'},el('strong',{},title),muted(details))}
export function installCSS(){if(!document.querySelector('link[data-life-style]'))document.head.append(el('link',{rel:'stylesheet',href:new URL('./style.css',import.meta.url).href,'data-life-style':true}))}
