export function el(tag,props={},...kids){
  const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){
    if(v==null)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);
    else if(k==='text')n.textContent=v;else if(k==='style')n.style.cssText=v;else if(k in n && !k.startsWith('aria'))n[k]=v;else n.setAttribute(k,v);
  }n.append(...kids.filter(k=>k!=null));return n;
}
export function button(text,click,cls='',props={}){return el('button',{type:'button',class:cls,onclick:click,...props},text);}
export function select(label,values,current,change){
  const field=el('select',{'aria-label':label,onchange:e=>change(e.target.value)});
  values.forEach((v,i)=>field.append(el('option',{value:v,selected:v===current},v)));
  return el('label',{class:'wl-field'},el('span',{},label),field);
}
export const live=text=>el('div',{class:'wl-live','aria-live':'polite',role:'status'},text);
export const grid=(...kids)=>el('div',{class:'wl-grid'},...kids);
export const row=(...kids)=>el('div',{class:'wl-row'},...kids);
export const lead=(title,desc)=>el('div',{class:'wl-title'},el('h2',{},title),desc?el('p',{},desc):null);
export function canvas(label){return el('canvas',{class:'wl-canvas',role:'img','aria-label':label,width:900,height:420});}
export async function sheet(){
  const target=new URL('./wonderland.css',import.meta.url).href;
  let link=[...document.querySelectorAll('link[rel=stylesheet]')].find(l=>l.href===target);
  if(link?.sheet)return;
  if(!link){link=el('link',{rel:'stylesheet',href:target});document.head.append(link);}
  await new Promise(resolve=>{link.addEventListener('load',resolve,{once:true});link.addEventListener('error',resolve,{once:true});});
}
export function photo(canvas,name){canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob);const a=el('a',{href:url,download:name+'.png'});a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);});}
export function badge(text){return el('span',{class:'wl-badge'},text);}
export function tabs(node,sections,initial){
  let current=initial||Object.keys(sections)[0];const buttons=new Map();
  const bar=el('nav',{'aria-label':'Game sections',class:'wl-tabs'}),panel=el('section',{class:'wl-panel'});
  function show(key){current=key;buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===current)));panel.replaceChildren();sections[key](panel);}
  Object.keys(sections).forEach(key=>{const b=button(key,()=>show(key));buttons.set(key,b);bar.append(b);});
  node.append(bar,panel);show(current);return ()=>show(current);
}
