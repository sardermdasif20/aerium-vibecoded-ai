import {el,button,field,input,area,select,bar,panel,heading,persisted,nativeExport,downloadText,table,chooseFile} from "./ui.js";

export function assistant(d,label,source,prompt,onApprove){
 const slot=el("div"),details=el("details",{className:"pro-panel"},el("summary",{},label),slot);
 let loaded=false;
 details.ontoggle=d.task(async()=>{
  if(!details.open || loaded)return;loaded=true;
  try{
   const {providerPicker,generate}=await import("../intelligence/common.js");const picker=await providerPicker(d.ctx);
   const instructions=area(prompt,{rows:2,maxLength:4000}),result=area("",{rows:5,readOnly:true}),apply=onApprove?button("Apply reviewed text",d.task(()=>{if(!result.value.trim())throw Error("Generate and review a suggestion first.");onApprove(result.value);})):null;
   slot.replaceChildren(picker.el,field("Request",instructions),button("Send current content to selected model",d.task(async()=>{
    const target=picker.get();const content=String(source()).slice(0,46000);if(!content.trim())throw Error("Add some content first.");
    result.value="";
    try{d.ctx.setOrb("Generating");await generate(target,[{role:"user",content:instructions.value}],{context:content,signal:d.ctx.signal,onText:s=>{result.value=s;},max_tokens:1500});}finally{d.ctx.setOrb("Idle");}
   }),true),field("Model response",result),...(apply?[apply]:[]));
  }catch(e){loaded=false;throw e;}
 });return details;
}

const blankBilling=()=>({type:"Invoice",number:"001",sender:"",client:"",date:new Date().toISOString().slice(0,10),currency:"USD",tax:"0",items:[{description:"Professional services",qty:"1",price:"0.00"}],terms:""});
export async function business(d){
 const {ctx,section,task}=d;let model=await ctx.store.get("billing",blankBilling());
 const db=persisted(d,"billing",()=>model);
 const cash=(v)=>new Intl.NumberFormat(undefined,{style:"currency",currency:model.currency}).format(v/100);
 function totals(){
  const costs=model.items.map(r=>Math.round(Number(r.qty)*Math.round(Number(r.price)*100)));
  if(costs.some(n=>!Number.isSafeInteger(n)||n<0)||model.items.some(r=>!r.qty||!r.price)||!Number.isFinite(+model.tax)||+model.tax>100||+model.tax<0)throw Error("Use nonnegative amounts and a tax rate between 0 and 100.");
  const subtotal=costs.reduce((a,b)=>a+b,0),tax=Math.round(subtotal*Number(model.tax)/100);if(!Number.isSafeInteger(subtotal+tax))throw Error("Amount exceeds precision limits.");
  return {costs,subtotal,tax,total:subtotal+tax};
 }
 function document(){
  const t=totals();const text=(kind,text)=>({kind,text});
  return {title:model.type+" "+model.number,blocks:[text("paragraph",model.date),text("paragraph","From: "+model.sender),text("paragraph","To: "+model.client),
   {kind:"table",rows:[["Description","Quantity","Rate","Amount"],...model.items.map((r,i)=>[r.description,r.qty,cash(Math.round(+r.price*100)),cash(t.costs[i])])]},
   text("paragraph","Subtotal: "+cash(t.subtotal)),text("paragraph","Tax ("+model.tax+"%): "+cash(t.tax)),text("heading","Total: "+cash(t.total)),text("paragraph",model.terms)]};
 }
 function draw(){
  section.replaceChildren();const summary=el("div",{className:"pro-metrics"});const refresh=()=>{try{const t=totals();summary.replaceChildren(...[["Subtotal",t.subtotal],["Tax",t.tax],["Total",t.total]].map(([l,v])=>el("div",{},l,el("strong",{},cash(v)))));}catch(e){summary.textContent=e.message;}};
  const bound=(obj,key,lab,attrs={})=>{const ctrl=input(obj[key],attrs);ctrl.setAttribute("aria-label",lab);ctrl.oninput=()=>{obj[key]=ctrl.value;db.save();refresh();};return ctrl;};
  const type=select(["Invoice","Quotation"],model.type),cur=select(["USD","EUR","GBP","RON","CAD","AUD","JPY"],model.currency);
  type.onchange=()=>{model.type=type.value;db.save();draw();};cur.onchange=()=>{model.currency=cur.value;db.save();refresh();};
  const papers=panel(heading("Line items"),...model.items.map((r,i)=>el("div",{className:"pro-note"},field("Description",bound(r,"description","Line "+(i+1)+" description",{maxLength:240})),
   bar(field("Quantity",bound(r,"qty","Quantity",{type:"number",min:"0.001",max:"999999",step:"0.001"})),field("Unit price",bound(r,"price","Unit price",{type:"number",min:0,max:"99999999",step:".01"})),button("Remove item",()=>{if(model.items.length>1){model.items.splice(i,1);db.save();draw();}})))),
   button("Add line item",()=>{if(model.items.length<45){model.items.push({description:"",qty:"1",price:"0.00"});db.save();draw();}}),field("Terms",bound(model,"terms","Terms",{maxLength:1000})),summary);
  section.append(bar(button("Export editable DOCX",task(()=>nativeExport(d,"/writer/docx",document(),"docx")),true),button("Export PDF",task(()=>nativeExport(d,"/writer/pdf",document(),"pdf"))),button("Open business plan templates",()=>ctx.open("writer"))),
  el("div",{className:"pro-columns"},papers,panel(heading("Document details"),field("Type",type),field("Number",bound(model,"number","Document number",{maxLength:100})),field("Issue date",bound(model,"date","Issue date",{type:"date"})),field("Issuer",bound(model,"sender","Issuer",{maxLength:200})),field("Client",bound(model,"client","Client",{maxLength:200})),field("Currency",cur),field("Tax rate (%)",bound(model,"tax","Tax rate (%)",{type:"number",min:0,max:100,step:".01"})))));refresh();
 }
 draw();return db.flush;
}

export async function projects(d){
 const {ctx,section}=d;let state=await ctx.store.get("boards",{current:0,boards:[{name:"My project",items:[]}]});
 const db=persisted(d,"boards",()=>state);const stages=["Backlog","In progress","Done"];
 function draw(){
  section.replaceChildren();const board=state.boards[state.current];const selectBoard=select(state.boards.map((p,i)=>[i,p.name]),state.current);selectBoard.onchange=()=>{state.current=+selectBoard.value;db.save();draw();};
  const name=input("",{placeholder:"New project",maxLength:110}),title=input("",{placeholder:"Task title",maxLength:200}),owner=input("",{maxLength:90}),due=input("",{type:"date"});
  const add=()=>{if(!title.value.trim())return d.say("Enter a task title.",true);board.items.push({id:crypto.randomUUID(),title:title.value.trim(),owner:owner.value,due:due.value,stage:0});db.save();draw();};
  section.append(bar(field("Project",selectBoard),field("Project name",name),button("Create project",()=>{if(!name.value.trim())return d.say("Enter a project name.",true);state.boards.push({name:name.value.trim(),items:[]});state.current=state.boards.length-1;db.save();draw();})),
   panel(heading("New task"),bar(field("Task",title),field("Owner",owner),field("Due date",due),button("Add task",add,true))),
   el("div",{className:"pro-board"},...stages.map((s,i)=>panel(heading(s+" · "+board.items.filter(r=>r.stage===i).length),...board.items.filter(r=>r.stage===i).map(r=>{
    const edit=input(r.title,{maxLength:200,"aria-label":"Task title",onchange:e=>{if(e.target.value.trim()){r.title=e.target.value.trim();db.save();}else e.target.value=r.title;}});
    const picker=select(stages.map((t,j)=>[j,t]),i);picker.setAttribute("aria-label","Move "+r.title);picker.onchange=()=>{r.stage=+picker.value;db.save();draw();};
    return el("article",{className:"pro-note"},edit,el("p",{className:"pro-meta"},[r.owner,r.due].filter(Boolean).join(" · ")),field("Stage",picker),button("Remove task",()=>{board.items=board.items.filter(t=>t.id!==r.id);db.save();draw();}));
   })))),button("Export board",()=>downloadText(JSON.stringify(board,null,2),board.name+".json","application/json")));
 }
 draw();return db.flush;
}

export async function meetings(d){
 const {ctx,section,task,say}=d;let model=await ctx.store.get("minutes",{title:"Meeting minutes",participants:"",transcript:"",decisions:"",actions:""});
 const db=persisted(d,"minutes",()=>model);const control={};
 function bound(k,label,long=false){const ctrl=long?area(model[k],{rows:k==="transcript"?9:3,maxLength:32000}):input(model[k],{maxLength:200});control[k]=ctrl;ctrl.oninput=()=>{model[k]=ctrl.value;db.save();};return field(label,ctrl);}
 function doc(){return {title:model.title,blocks:[{kind:"paragraph",text:"Participants: "+model.participants},...["transcript","decisions","actions"].flatMap(k=>[{kind:"heading",text:k[0].toUpperCase()+k.slice(1)},...Array.from({length:Math.max(1,Math.ceil(model[k].length/8192))},(_,i)=>({kind:"paragraph",text:model[k].slice(i*8192,(i+1)*8192)}))]) ]};}
 section.append(el("div",{className:"pro-columns"},panel(bound("title","Meeting title"),bound("participants","Participants"),bound("transcript","Transcript or notes",true)),
 panel(heading("Minutes"),bound("decisions","Agreed decisions",true),bound("actions","Action items and owners",true),button("Export minutes DOCX",task(()=>nativeExport(d,"/writer/docx",doc(),"docx")),true),chooseFile("Transcribe WAV with local Whisper",".wav,audio/wav",task(async e=>{
  const file=e.target.files[0];if(!file)return;if(file.size>15e6)throw Error("Use a WAV file smaller than 15 MB.");
  const res=await fetch("/api/creative/transcribe",{method:"POST",headers:{"X-Aerium-Request":"workspace","Content-Type":"audio/wav"},body:file,signal:ctx.signal});
  const data=await res.json();if(!res.ok)throw Error(data.detail||"Local transcription failed.");if(typeof data.text!=="string")throw Error("Unsupported transcription response.");
  model.transcript+=(model.transcript?"\n":"")+data.text;control.transcript.value=model.transcript;db.save();say("Transcription added.");
 })))),assistant(d,"Generate meeting summary",()=>model.transcript,"Summarize the meeting and quote the evidence for each decision. Identify open questions and avoid invented commitments.",s=>{model.decisions=s;control.decisions.value=s;db.save();}));
 return db.flush;
}

const allowedRequests=[
 ["/api/health","Service health"],["/api/resources","Resource monitor"],["/api/intelligence/providers","Configured providers"],["/registry.json","Application registry"]
];
export async function apiLab(d){
 const {ctx,section,task}=d;const choose=select(allowedRequests),out=el("pre",{tabIndex:0}),summary=el("p",{role:"status"});let last="";
 section.append(panel(heading("Request builder"),field("Local GET endpoint",choose),bar(button("Send GET request",task(async()=>{
  const start=performance.now(),reply=await fetch(choose.value,{signal:ctx.signal,cache:"no-store"});
  const body=await reply.text();try{last=JSON.stringify(JSON.parse(body),null,2);}catch{last=body;}
  summary.textContent="HTTP "+reply.status+" · "+Math.round(performance.now()-start)+" ms · "+new TextEncoder().encode(body).length+" bytes";out.textContent=last;
 }),true),button("Download response",task(()=>{if(!last)throw Error("Send a request first.");downloadText(last,"response.json","application/json");}))),summary,out));
}
