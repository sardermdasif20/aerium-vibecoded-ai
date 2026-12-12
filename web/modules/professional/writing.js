import {el,button,field,input,area,select,bar,panel,heading,persisted,nativeExport,downloadText,chooseFile,fileB64,endpoint,download} from "./ui.js";

const block=(kind="paragraph",text="")=>({kind,text,bold:false,italic:false,rows:[],image:""});
const templates={
 "Blank document":()=>({title:"Untitled document",blocks:[block()]}),
 "Project brief":()=>({title:"Project brief",blocks:["Objective","Audience","Deliverables","Decision"].flatMap(s=>[block("heading",s),block()])}),
 "Research memo":()=>({title:"Research memo",blocks:["Question","Evidence","Interpretation","References"].flatMap(s=>[block("heading",s),block()])}),
 "Résumé":()=>({title:"Résumé",blocks:["Profile","Experience","Education","Skills"].flatMap(s=>[block("heading",s),block()])}),
 "Cover letter":()=>({title:"Cover letter",blocks:[block("paragraph","Dear hiring team,"),block(),block("paragraph","Sincerely,")]}),
 "Business plan":()=>({title:"Business plan",blocks:["Opportunity","Customers","Operations","Budget","Milestones"].flatMap(s=>[block("heading",s),block()])}),
};
const plain=doc=>[doc.title,...doc.blocks.map(b=>b.kind==="table"?b.rows.map(r=>r.join(" | ")).join("\n"):b.text)].join("\n\n");
export async function writer(d){
 const {ctx,section,say,task}=d;
 let state=await ctx.store.get("desk",{files:[{...templates["Blank document"](),id:crypto.randomUUID(),notes:[],history:[]}],current:0});
 const db=persisted(d,"desk",()=>state);
 const drafts=ctx.shared("writer-drafts");
 let proposed=await drafts.list();
 async function importDraft(item){
  if(state.files.some(file=>file.originDraft===item.key)){
   say("This draft has already been imported.");return;
  }
  const text=String(item.value.text||"").slice(0,180000);
  const paragraphs=text.match(/[\s\S]{1,7800}/g)||[""];
  state.files.push({id:crypto.randomUUID(),originDraft:item.key,title:String(item.value.title||"AI draft").slice(0,200),blocks:paragraphs.map(text=>block("paragraph",text)),notes:[],history:[]});
  state.current=state.files.length-1;db.save();await db.flush();draw();say("AI draft imported as an editable document.");
 }

 function draw(){
  section.replaceChildren();
  const doc=state.files[state.current];const paper=el("div",{className:"pro-paper"});
  const docTitle=input(doc.title,{className:"pro-doc-title",maxLength:200,"aria-label":"Document title",oninput:e=>{doc.title=e.target.value;db.save();},onchange:()=>draw()});
  paper.append(docTitle);
  const replace=(i,delta)=>{const j=i+delta;if(j<0||j>=doc.blocks.length)return;[doc.blocks[i],doc.blocks[j]]=[doc.blocks[j],doc.blocks[i]];db.save();draw();};
  doc.blocks.forEach((b,i)=>{
   const kind=select(b.kind==="image"?["image"]:["paragraph","heading","bullet","quote","table"],b.kind);
   kind.setAttribute("aria-label","Block "+(i+1)+" style");kind.onchange=()=>{b.kind=kind.value;if(kind.value==="table"&&!b.rows.length)b.rows=[["Column","Value"],["",""]];db.save();draw();};
   const blockUI=el("div",{className:"pro-doc-block"});
   if(b.kind==="image")blockUI.append(el("img",{src:b.image,alt:b.text||"Document image"}));
   const control=area(b.kind==="table"?b.rows.map(r=>r.join("\t")).join("\n"):b.text,{rows:b.kind==="heading"?1:3,className:"pro-block-"+b.kind,maxLength:8192,placeholder:b.kind==="table"?"Tab-separated columns":"Write here…","aria-label":b.kind+" block "+(i+1),oninput:e=>{
    if(b.kind==="table")b.rows=e.target.value.split("\n").slice(0,50).map(r=>r.split("\t").slice(0,64));else b.text=e.target.value;db.save();
   }});
   control.style.fontWeight=b.bold?"bold":"";control.style.fontStyle=b.italic?"italic":"";
   const toggle=(k)=>{b[k]=!b[k];db.save();draw();};
   const bold=button("Bold",()=>toggle("bold"));bold.setAttribute("aria-pressed",b.bold);const italic=button("Italic",()=>toggle("italic"));italic.setAttribute("aria-pressed",b.italic);
   blockUI.append(control,el("div",{className:"pro-controls"},kind,bold,italic,button("↑",()=>replace(i,-1)),button("↓",()=>replace(i,1)),button("Remove",()=>{doc.blocks.splice(i,1);if(!doc.blocks.length)doc.blocks.push(block());db.save();draw();})));
   paper.append(blockUI);
  });
  const docList=select(state.files.map((f,i)=>[i,f.title||"Untitled"]),state.current);docList.onchange=()=>{state.current=+docList.value;db.save();draw();};
  const tpl=select(Object.keys(templates));
  const note=input("",{placeholder:"Add a margin note",maxLength:500});
  const hist=el("div",{className:"pro-result"});
  const add=kind=>{if(doc.blocks.length>=120)return say("Document limit reached.",true);doc.blocks.push(block(kind));db.save();draw();};
  const subset=()=>({title:doc.title,blocks:doc.blocks});
  const incoming=el("details",{},el("summary",{},"AI Drafts ("+proposed.length+")"),
    button("Refresh AI Drafts",task(async()=>{proposed=await drafts.list();draw();})),
    ...proposed.slice(0,20).map(item=>el("div",{className:"pro-note"},el("strong",{},item.value.title||"AI draft"),
      button("Import draft",task(()=>importDraft(item))),
      button("Remove draft",task(async()=>{await drafts.del(item.key);proposed=await drafts.list();draw();})))));
  const sidebar=panel(incoming,field("Document",docList),field("New document template",tpl),button("Create document",()=>{state.files.push({...templates[tpl.value](),id:crypto.randomUUID(),notes:[],history:[]});state.current=state.files.length-1;db.save();draw();}),
   heading("Revisions"),button("Save text snapshot",()=>{doc.history.unshift({at:new Date().toISOString(),title:doc.title,blocks:structuredClone(doc.blocks)});doc.history=doc.history.slice(0,5);db.save();draw();}),
   ...doc.history.map(h=>button(new Date(h.at).toLocaleString(),()=>{const prior=plain(h),now=plain(doc);hist.replaceChildren(el("strong",{},prior===now?"Unchanged":"Compared with this snapshot"),el("pre",{},prior),button("Restore revision",()=>{doc.title=h.title;doc.blocks=structuredClone(h.blocks);db.save();draw();}));})),hist,
   heading("Margin notes"),field("Comment",note),button("Add comment",()=>{if(note.value.trim()){doc.notes.push(note.value.trim());db.save();draw();}}),...doc.notes.map((text,i)=>el("div",{className:"pro-note"},text,button("Resolve",()=>{doc.notes.splice(i,1);db.save();draw();}))));
  section.append(bar(button("Add paragraph",()=>add("paragraph"),true),button("Add heading",()=>add("heading")),button("Add table",()=>{doc.blocks.push({...block("table"),rows:[["Item","Value"],["",""]]});db.save();draw();}),button("Download DOCX",task(()=>nativeExport(d,"/writer/docx",subset(),"docx"))),button("Download PDF",task(()=>nativeExport(d,"/writer/pdf",subset(),"pdf"))),button("Markdown",()=>downloadText("# "+plain(doc),doc.title+".md"))),el("div",{className:"pro-columns"},paper,sidebar),
  chooseFile("Insert image · PNG or JPEG","image/png,image/jpeg",task(async e=>{const f=e.target.files[0];if(!f)return;if(!["image/png","image/jpeg"].includes(f.type))throw Error("Choose PNG or JPEG.");doc.blocks.push({...block("image",f.name),image:"data:"+f.type+";base64,"+await fileB64(f,320000)});db.save();draw();})));
 }
 draw();return db.flush;
}

export async function slides(d){
 const {ctx,section,task}=d;
 let model=await ctx.store.get("deck",{title:"Untitled presentation",theme:"tidal",slides:[{title:"Opening slide",body:"",notes:"",layout:"editorial"}]});
 const db=persisted(d,"deck",()=>model);let pos=0;
 function preview(page){const v=el("div",{className:"pro-deck","data-theme":model.theme,"data-layout":page.layout});v.append(el("small",{},model.title),heading(page.title),el("p",{},page.body));return v;}
 function present(){
  const dialog=el("dialog",{"aria-label":"Presentation"});const body=el("div");let n=pos;
  const refresh=()=>body.replaceChildren(preview(model.slides[n]),bar(button("Previous",()=>{n=Math.max(0,n-1);refresh();}),el("span",{},(n+1)+" / "+model.slides.length),button("Next",()=>{n=Math.min(model.slides.length-1,n+1);refresh();}),button("Close presentation",()=>dialog.close())));
  dialog.onkeydown=e=>{if(e.key==="ArrowRight")n=Math.min(model.slides.length-1,n+1);else if(e.key==="ArrowLeft")n=Math.max(0,n-1);else return;e.preventDefault();refresh();};
  dialog.onclose=()=>dialog.remove();dialog.append(body);section.append(dialog);refresh();dialog.showModal();
 }
 function draw(){
  section.replaceChildren();const slide=model.slides[pos];const container=el("div");const redraw=()=>{container.replaceChildren(preview(slide));db.save();};container.append(preview(slide));
  function bound(target,key,label,multi=false){const control=multi?area(target[key],{maxLength:8192}):input(target[key],{maxLength:210});control.oninput=()=>{target[key]=control.value;redraw();};return field(label,control);}
  const theme=select(["tidal","garden","dusk"],model.theme);theme.onchange=()=>{model.theme=theme.value;redraw();};
  const layout=select(["editorial","title","statement"],slide.layout);layout.onchange=()=>{slide.layout=layout.value;redraw();};
  const picker=select(model.slides.map((s,i)=>[i,(i+1)+" · "+s.title]),pos);picker.onchange=()=>{pos=+picker.value;draw();};
  section.append(bar(button("New slide",()=>{model.slides.splice(++pos,0,{title:"New slide",body:"",notes:"",layout:"editorial"});db.save();draw();},true),button("Present",present),button("Download PPTX",task(()=>nativeExport(d,"/slides/pptx",model,"pptx"))),button("Download PDF",task(()=>nativeExport(d,"/slides/pdf",model,"pdf")))),
  el("div",{className:"pro-columns"},panel(container,bound(slide,"title","Slide title"),bound(slide,"body","Slide content",true),bound(slide,"notes","Speaker notes",true)),
  panel(bound(model,"title","Deck name"),field("Slide",picker),field("Layout",layout),field("Theme",theme),bar(button("Move earlier",()=>{if(pos>0){[model.slides[pos-1],model.slides[pos]]=[slide,model.slides[pos-1]];pos--;db.save();draw();}}),button("Remove slide",()=>{if(model.slides.length>1){model.slides.splice(pos,1);pos=Math.min(pos,model.slides.length-1);db.save();draw();}})))));
 }
 draw();return db.flush;
}

export async function pdf(d){
 const {section,say,task,ctx}=d;let files=[];const listing=el("div");const pages=area("",{rows:2,placeholder:"1.1, 1.2, 2.1"}),note=input("",{maxLength:240}),notePage=input("1",{type:"number",min:1});
 const search=input("",{type:"search",placeholder:"Search extracted text"});const hits=el("div",{className:"pro-list"});const fileDetails=el("div");
 function show(){
  listing.replaceChildren(...files.map((f,i)=>el("p",{},(i+1)+". "+f.name+" · "+f.inspect.pages.length+" pages")));
  hits.replaceChildren();let matches=0;const q=search.value.toLowerCase();
  files.forEach((f,i)=>f.inspect.pages.forEach(p=>{const lower=p.text.toLowerCase(),j=lower.indexOf(q);if(j<0)return;matches++;if(matches>80)return;
   const content=el("p");
   if(q){content.append(p.text.slice(Math.max(0,j-65),j),el("mark",{},p.text.slice(j,j+q.length)),p.text.slice(j+q.length,j+q.length+140));}
   else content.textContent=p.text.slice(0,210)||"No extractable text on this page.";
   hits.append(el("details",{className:"pro-note"},el("summary",{},f.name+" · p. "+p.page),content,button("Read full page",()=>{fileDetails.replaceChildren(heading(f.name+" · p. "+p.page),el("pre",{},p.text));})));
  }));
  if(!matches)hits.append(el("p",{},files.length?"No pages match the current search.":"Import a PDF to inspect its pages."));
 }
 search.oninput=show;
 section.append(panel(chooseFile("Import PDFs","application/pdf",task(async e=>{
  const selected=[...e.target.files];if(files.length+selected.length>5)throw Error("Import up to five PDFs per session.");
  const newFiles=[];for(const f of selected){const content=await fileB64(f);const inspect=await endpoint("/pdf/inspect",{content},ctx.signal);newFiles.push({name:f.name,content,inspect});}
  files.push(...newFiles);pages.value=files.flatMap((f,i)=>f.inspect.pages.map(p=>(i+1)+"."+p.page)).join(", ");show();say("PDF import complete.");
 }),true),listing),
 el("div",{className:"pro-columns"},panel(field("Search pages",search),hits,fileDetails),panel(heading("Assemble a PDF"),field("Source.page pairs in export order",pages),field("Annotation",note),field("Output page for annotation",notePage),
 button("Download assembled PDF",task(async()=>{if(!files.length)throw Error("Import a PDF first.");const sequence=pages.value.split(",").map(token=>{const match=token.trim().match(/^(\d+)\.(\d+)$/);if(!match)throw Error("Use source.page pairs, separated by commas.");return [+match[1]-1,+match[2]];});
 const blob=await endpoint("/pdf/assemble",{files:files.map(f=>({content:f.content})),pages:sequence,note:note.value,note_page:+notePage.value},ctx.signal,true);download(blob,"Aerium assembly.pdf");say("Downloaded assembled PDF.");}),true),button("Clear imported files",()=>{files=[];pages.value="";fileDetails.replaceChildren();show();}))));
 show();return ()=>{files=[];};
}
