const stylePath = new URL('./studio.css', import.meta.url).href;
export function setup(root) {
  if (!document.querySelector('link[data-intel-style]')) {
    document.head.append(h('link', {rel:'stylesheet',href:stylePath,'data-intel-style':''}));
  }
  const main=h('div',{class:'intel'});
  root.replaceChildren(main);
  return main;
}
export function h(tag, attrs={}, ...children) {
  const node=document.createElement(tag);
  for (const [k,v] of Object.entries(attrs||{})) {
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2),v);
    else if(k==='class') node.className=v;
    else if(k==='value') node.value=v;
    else if(v===true) node.setAttribute(k,'');
    else if(v!==false && v!=null) node.setAttribute(k,String(v));
  }
  node.append(...children.flat(Infinity).filter(x=>x!=null));
  return node;
}
export function btn(label, action, kind='') {
  return h('button',{type:'button',class:'in-btn '+kind,onclick:async event=>{
    try { await action(event); } catch(error){ if(error.name!=='AbortError') notice(event.target.closest('.intel'),error.message||String(error)); }
  }},label);
}
export function notice(root,message) {
  if(!root) return;
  let el=root.querySelector('.in-alert');
  if(!el){el=h('div',{class:'in-alert',role:'status'}); root.prepend(el);}
  el.replaceChildren(document.createTextNode(message),btn('Dismiss',()=>el.remove(),'quiet'));
}
export function title(name,summary,tools=[]) {
  return h('header',{class:'in-header'},h('div',{},h('h2',{},name),summary&&h('p',{},summary)),h('div',{class:'in-tools'},tools));
}
export function field(label,control){return h('label',{class:'in-field'},h('span',{},label),control);}
export function pick(items,selected){const s=h('select',{});for(const [v,l] of items) s.append(h('option',{value:v},l));if(selected!=null)s.value=selected;return s;}
export function download(filename,text,mime='text/plain'){
  const url=URL.createObjectURL(new Blob([text],{type:mime})); const a=h('a',{href:url,download:filename});a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export const uid=()=>crypto.randomUUID();
export function date(t){return new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});}
export function openFile(accept,handler,multiple=false,root=null){
  const input=h('input',{type:'file',accept,multiple});
  input.addEventListener('change',async()=>{try{if(input.files.length)await handler(multiple?[...input.files]:input.files[0]);}catch(e){if(root)notice(root,e.message);}});
  input.click();
}
export async function toBase64(file){
  if(file.size>2e6) throw Error('Choose a file smaller than 2 MB.');
  return await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=()=>fail(Error('Could not read the file'));reader.readAsDataURL(file);});
}
export async function documentText(ctx,file){
  if(file.size>2e6) throw Error('Choose a file smaller than 2 MB.');
  if(/\.pdf$/i.test(file.name)){
    const r=await ctx.api('/api/intelligence/extract',{method:'POST',body:{filename:file.name,data:await toBase64(file)}});
    const pages=r.pages.filter(p=>p.text.trim()).map(p=>({title:file.name+' · p. '+p.page,text:p.text,origin:file.name,page:p.page}));
    if(!pages.length)throw Error('This PDF contains no extractable text. Scanned pages require OCR.');
    return pages;
  }
  if(!/\.(md|markdown|txt|csv|json|html|xml|js|ts|css|py|log|yaml|yml)$/i.test(file.name))throw Error('Choose a PDF or a supported text document.');
  const raw=await file.text();if(!raw.trim())throw Error('This document is empty.');
  const parts=[];
  for(let i=0;i<Math.min(raw.length,144000);i+=6000)parts.push({title:file.name+' · section '+(parts.length+1),text:raw.slice(i,i+6000),origin:file.name});
  return parts;
}
export function snippets(pages,query,limit=4){
  const tokens=query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[];
  return pages.map((p,i)=>{const body=(p.title+' '+p.text).toLowerCase();return {p,i,score:tokens.reduce((s,t)=>s+Math.min(4,body.split(t).length-1),0)};})
    .sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,limit).map(x=>x.p);
}
export async function providerPicker(ctx,{secondary=false}={}){
  const prefs=ctx.shared('model-manager'), {providers:configured,preferred}=await ctx.api('/api/intelligence/providers');
  const key=secondary?'comparison':'default';
  const saved=await prefs.get(key,{});
  const provider=pick(configured.map(x=>[x.id,x.label+(x.configured?'':' · needs key')]),saved.provider||(secondary?'llamacpp':configured.some(p=>p.id===preferred&&p.configured)?preferred:'ollama'));
  provider.setAttribute('aria-label','Provider');
  const model=h('input',{type:'text','aria-label':'Model identifier',placeholder:'Model identifier',maxlength:180});
  const list=h('datalist',{id:'models-'+uid()});model.setAttribute('list',list.id);
  const state=h('small',{class:'in-status',role:'status'});
  const selected=()=>configured.find(x=>x.id===provider.value)??configured[0];
  if(!provider.value)provider.value=configured[0]?.id||'';
  const persist=()=>prefs.set(key,{provider:provider.value,model:model.value.trim()});
  const sync=()=>{const p=selected(); model.value=(saved.provider===p.id?saved.model:'')||p.default_model||''; list.replaceChildren();state.textContent=p.configured?(p.local?'Local server':'External service'):'Server configuration required';};
  sync();
  let automatic=!saved.provider;
  provider.onchange=async()=>{automatic=false;sync();await persist();};
  model.onchange=persist;
  async function discover(){
    const identity=provider.value;state.textContent='Checking model directory…';
    try{
      const data=await ctx.api('/api/intelligence/providers/'+identity+'/models');
      if(identity!==provider.value)return;
      list.replaceChildren(...data.models.map(x=>h('option',{value:x.id})));
      if(!model.value && data.models.length){model.value=data.models[0].id;await persist();}
      state.textContent=data.models.length+' model'+(data.models.length===1?'':'s')+' reported by server';
    }catch(error){if(identity===provider.value)state.textContent=error.message||'Discovery failed';}
  }
  async function connectLocal(force=false){
    const initial=provider.value, currentModel=model.value.trim();
    if(!force&&!['ollama','llamacpp'].includes(initial))return false;
    state.textContent='Checking local model servers…';
    try{
      const {servers}=await ctx.api('/api/intelligence/local-models',{signal:ctx.signal});
      if(provider.value!==initial||model.value.trim()!==currentModel)return false;
      const chosenServer=servers.find(s=>s.provider===initial);
      const server=chosenServer?.models.length?chosenServer:(force||automatic?servers.find(s=>s.models.length):null);
      if(!server){
        state.textContent=(chosenServer?.available||((force||automatic)&&servers.some(s=>s.available)))
          ? (initial==='ollama'?'Ollama is running with no installed models. Run ollama pull qwen2.5:1.5b, then connect again.'
            :'A local server responded with no models. Load a model on that server, then connect again.')
          : 'No local model server responded. Start Ollama or llama.cpp, then connect again.';
        return false;
      }
      const existing=server.models.find(m=>server.provider===initial&&m.id===currentModel);
      if(!force&&currentModel&&!existing){
        state.textContent=currentModel+' is not listed by '+selected().label+'. Use Discover to select a model or Connect local model to choose another installed model.';
        return false;
      }
      const candidate=existing??server.models.find(m=>m.id===selected().default_model)??server.models[0];
      if(provider.value!==server.provider||model.value!==candidate.id){
        provider.value=server.provider;model.value=candidate.id;await persist();
      }
      state.textContent='Connected to '+candidate.id;return true;
    }catch(error){if(error.name!=='AbortError')state.textContent=error.message;return false;}
  }
  const el=h('div',{class:'in-model'},field('Provider',provider),field('Model',model),list,btn('Discover',discover),state);
  return {el,connectLocal,state,get:()=>{const p=selected();if(!p.configured)throw Error('Configure '+p.label+' in the server environment first.');if(!model.value.trim())throw Error('Discover models or enter a model identifier.');return {provider:p.id,model:model.value.trim()};},discover,provider,model};
}
export function controller(ctx) {
  const ctl=new AbortController();
  if(ctx.signal?.aborted)ctl.abort();else ctx.signal?.addEventListener('abort',()=>ctl.abort(),{once:true,signal:ctl.signal});return ctl;
}
export async function generate(target,messages,{signal,onText=()=>{},mode='Quick',instructions='',context='',temperature=.6,max_tokens=1024}={}){
  const reply=await fetch('/api/intelligence/chat',{method:'POST',headers:{'Content-Type':'application/json','X-Aerium-Request':'workspace'},body:JSON.stringify({...target,messages,mode,instructions,context,temperature,max_tokens}),signal});
  if(!reply.ok){const info=await reply.json().catch(()=>({}));throw Error(typeof info.detail==='string'?info.detail:info.detail?.[0]?.msg||'Provider request rejected (HTTP '+reply.status+')');}
  const reader=reply.body.getReader(),decoder=new TextDecoder();let buffer='',content='',metrics=null;
  try {
    for(;;){
      const {done,value}=await reader.read();buffer+=decoder.decode(value,{stream:!done});
      const parts=buffer.split('\n');buffer=parts.pop();
      for(const row of parts.filter(Boolean)){
        const frame=JSON.parse(row);if(frame.type==='error')throw Error(frame.message);
        if(frame.type==='text'){content+=frame.text;onText(content);}
        if(frame.type==='done')metrics=frame;
      }
      if(done)break;
    }
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  if(!metrics)throw Error('The model stream ended unexpectedly.');
  if(!content.trim())throw Error('The provider returned no public answer text.');
  return {content,...metrics};
}
export async function prose(target,source) {
  const {renderMarkdown}=await import('./renderer.js');target.innerHTML=renderMarkdown(source);
  target.querySelectorAll('a').forEach(a=>{a.rel='noopener noreferrer';a.target='_blank';if(!/^https?:\/\//i.test(a.href))a.removeAttribute('href');});
  target.querySelectorAll('pre').forEach(pre=>{pre.append(btn('Copy code',async()=>{await navigator.clipboard.writeText(pre.querySelector('code')?.textContent||'');},'copy'));});
}
export function jsonFile(name,value){download(name,JSON.stringify(value,null,2),'application/json');}
