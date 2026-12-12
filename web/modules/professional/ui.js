const base = "/api/professional";
export function el(tag, attrs = {}, ...items) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val == null) continue;
    if (key === "className") node.className = val;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), val);
    else if (key in node && !["list","style"].includes(key)) node[key] = val;
    else node.setAttribute(key, String(val));
  }
  node.append(...items.flat().filter(x => x != null).map(x => typeof x === "number" ? String(x) : x));
  return node;
}
export const button = (label, fn, primary=false) => el("button",{type:"button",className:primary?"pro-button pro-accent":"pro-button",onclick:fn},label);
export const field = (label,control) => el("label",{className:"pro-field"},el("span",{},label),control);
export const input = (value="",attrs={}) => el("input",{value,...attrs});
export const area = (value="",attrs={}) => el("textarea",{value,rows:5,...attrs});
export const select = (options,value) => {
  const node=el("select");
  for (const item of options) {
    const [key,label]=Array.isArray(item)?item:[item,item];
    node.append(el("option",{value:key},label));
  }
  node.value=value ?? node.options[0]?.value;
  return node;
};
export const bar=(...kids)=>el("div",{className:"pro-bar"},...kids);
export const panel=(...kids)=>el("section",{className:"pro-panel"},...kids);
export const heading=t=>el("h3",{},t);
export function createDesk(root, ctx, subtitle, glyph, theme) {
  root.replaceChildren();
  const view=el("div",{className:"pro-desk pro-"+theme});
  const section=el("div",{className:"pro-body"});
  const status=el("div",{className:"pro-msg",role:"status","aria-live":"polite",hidden:true});
  view.append(el("header",{className:"pro-mast"},
    el("div",{className:"pro-emblem","aria-hidden":"true"},glyph),
    el("div",{},el("h2",{},ctx.name),el("p",{},subtitle))),status,section);
  root.append(view);
  const say=(text,err=false)=>{
    if (ctx.signal?.aborted) return;
    status.hidden=false;status.textContent=text;status.classList.toggle("pro-fail",err);
  };
  const task=fn=>async event=>{
    const trigger=event?.currentTarget;
    if (trigger?.tagName==="BUTTON") trigger.disabled=true;
    try { await fn(event); }
    catch (e) { if(e.name!=="AbortError")say(e.message||"The operation failed.",true); }
    finally { if(trigger?.isConnected && trigger.tagName==="BUTTON")trigger.disabled=false; }
  };
  return {view,section,say,task,ctx};
}
export function persisted(d,key,getState) {
  let timer=0, queue=Promise.resolve(),pending=false;
  const flush=()=>{
    clearTimeout(timer);
    if(!pending)return queue;
    pending=false;
    const captured=structuredClone(getState());
    queue=queue.then(()=>d.ctx.store.set(key,captured)).catch(e=>d.say("Save failed. "+e.message,true));
    return queue;
  };
  const save=()=>{pending=true;clearTimeout(timer);timer=setTimeout(flush,250);};
  d.ctx.signal?.addEventListener("abort",flush,{once:true});
  return {save,flush};
}
export async function endpoint(path,data,signal,asBlob=false) {
  const res=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json","X-Aerium-Request":"workspace"},body:JSON.stringify(data),signal});
  if(!res.ok){
    let msg;try{msg=(await res.json()).detail;}catch{}
    throw Error(typeof msg==="string"?msg:"This request exceeds the supported format or size.");
  }
  return asBlob?res.blob():res.json();
}
export function download(blob,name) {
  const link=el("a",{download:name.replace(/[\\/:*?"<>|]/g,"_").slice(0,125),href:URL.createObjectURL(blob)});
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
export function downloadText(value,name,type="text/plain;charset=utf-8"){download(new Blob([value],{type}),name);}
export async function nativeExport(d,path,data,suffix) {
  const blob=await endpoint(path,data,d.ctx.signal,true);
  download(blob,(data.title||d.ctx.name)+"."+suffix);d.say("Exported "+suffix.toUpperCase()+" file.");
}
export const chooseFile=(title,accept,onchange,multiple=false)=>{
  const picker=el("input",{type:"file",accept,multiple,"aria-label":title,onchange});
  return field(title,picker);
};
export async function fileB64(file,max=5800000){
  if(!file || file.size>max)throw Error("Choose a smaller file (under "+Math.floor(max/1000)+" KB).");
  return new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(",")[1]);reader.onerror=()=>fail(Error("File read failed."));reader.readAsDataURL(file);});
}
export function parseCSV(raw) {
  if(raw.length>1500000)throw Error("CSV exceeds the 1.5 MB import limit.");
  const text=raw.replace(/^\uFEFF/,"");const rows=[];let row=[],cell="",quoted=false,justClosed=false;
  function endCell(){if(cell.length>2048)throw Error("A cell exceeds 2,048 characters.");row.push(cell);cell="";justClosed=false;if(row.length>64)throw Error("Use up to 64 columns.");}
  function endRow(){endCell();rows.push(row);row=[];if(rows.length>2000)throw Error("Use up to 2,000 rows.");}
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted && c==='"' && text[i+1]==='"'){cell+='"';i++;continue;}
    if(c==='"' && quoted){quoted=false;justClosed=true;continue;}
    if(c==='"' && !cell && !justClosed){quoted=true;continue;}
    if(!quoted && c===","){endCell();continue;}
    if(!quoted && (c==="\n" || c==="\r")){
      if(c==="\r" && text[i+1]==="\n")i++;
      endRow();continue;
    }
    if(justClosed && !quoted)throw Error("Unexpected text after a closing CSV quote.");
    cell+=c;
  }
  if(quoted)throw Error("Unclosed quotation mark in CSV.");
  if(cell || row.length || justClosed || !rows.length)endRow();
  return rows;
}
export function csv(rows,safe=true){
  return rows.map(row=>row.map(raw=>{
    let s=String(raw??"");
    if(safe && /^[\s]*[=@+\-\t\r]/.test(s) && !Number.isFinite(Number(s))) s="'"+s;
    return /[",\n\r]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
  }).join(",")).join("\r\n");
}
export function table(headers,rows) {
  return el("div",{className:"pro-scroll"},el("table",{className:"pro-tab"},
    el("thead",{},el("tr",{},headers.map(h=>el("th",{scope:"col"},h)))),
    el("tbody",{},rows.map(r=>el("tr",{},r.map(c=>el("td",{},String(c??""))))))));
}
export function chart(values,type="bar"){
  const points=values.filter(p=>Number.isFinite(p[1])).slice(0,60);
  if(!points.length)return el("p",{},"Select a column with numeric values to plot.");
  const ns="http://www.w3.org/2000/svg";
  const s=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const[k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
  const W=600,H=160, left=58, right=W-12,top=12,bottom=H-22;
  const min=Math.min(0,...points.map(p=>p[1])),max=Math.max(0,...points.map(p=>p[1]));
  const x=i=>left+(i+.5)*(right-left)/points.length;
  const y=v=>bottom-(v-min)/(max-min||1)*(bottom-top);
  const svg=s("svg",{viewBox:"0 0 600 160",class:"pro-chart",role:"img","aria-label":(type==="line"?"Line":"Bar")+" chart, "+points.length+" observations, range "+min+" to "+max});
  for(let i=0;i<4;i++){const v=min+(max-min)*i/3;
    svg.append(s("line",{x1:left,x2:right,y1:y(v),y2:y(v),stroke:"#bad6d3"}));
    const label=s("text",{x:left-5,y:y(v)+4,"text-anchor":"end","font-size":10,fill:"#264d56"});label.textContent=Number(v.toPrecision(3));svg.append(label);
  }
  if(type==="line")svg.append(s("polyline",{points:points.map((p,i)=>x(i)+","+y(p[1])).join(" "),fill:"none",stroke:"#097477","stroke-width":3}));
  for(const [i,p]of points.entries()){
    const width=Math.max(1,(right-left)/points.length*.6);
    const mark=type==="line"?s("circle",{cx:x(i),cy:y(p[1]),r:3,fill:"#075d67"}):s("rect",{x:x(i)-width/2,y:Math.min(y(p[1]),y(0)),width,height:Math.max(1,Math.abs(y(p[1])-y(0))),rx:2,fill:"#19858a"});
    const title=s("title",{});title.textContent=p[0]+": "+p[1];mark.append(title);svg.append(mark);
  }
  return svg;
}
