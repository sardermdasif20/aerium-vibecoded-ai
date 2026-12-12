import {setup,h,btn,notice,title,field,uid,date,openFile,documentText,snippets,providerPicker,controller,generate,prose,download} from './common.js';
export async function research(root,ctx){
  const main=setup(root),db=ctx.shared('research-notebooks'),picker=await providerPicker(ctx);
  const books=h('select',{'aria-label':'Research notebook'}),bookName=h('input',{'aria-label':'Notebook title',maxlength:100,placeholder:'Notebook title'});
  const query=h('input',{type:'search',placeholder:'Search publications and reference articles','aria-label':'Search query'}),status=h('p',{role:'status'}),results=h('div',{class:'in-sources'}),saved=h('div',{class:'in-sources'}),report=h('div',{class:'in-prose'});
  let active={id:uid(),title:'Research notebook',sources:[],notes:'',report:''},current=[],ctl=null;
  const notes=h('textarea',{rows:3,'aria-label':'Research notes',placeholder:'Claims, questions and evidence gaps…'});
  const question=h('textarea',{rows:2,'aria-label':'Research question',placeholder:'What question should the selected evidence answer?'});
  const save=async()=>{active.title=bookName.value.trim()||'Research notebook';active.notes=notes.value;await db.set(active.id,active);await listBooks();};
  async function listBooks(){
    books.replaceChildren(h('option',{value:''},'Open notebook…'),...(await db.list()).filter(x=>Array.isArray(x.value?.sources)).map(x=>h('option',{value:x.key},x.value.title)));
    books.value=active.id;
  }
  async function load(){
    bookName.value=active.title;notes.value=active.notes;await prose(report,active.report||'');
    saved.replaceChildren(...active.sources.map((s,i)=>card(s,'[S'+(i+1)+']',btn('Remove',async()=>{active.sources.splice(i,1);active.report='';await save();await load();},'quiet'))));
    if(!active.sources.length)saved.append(h('p',{},'Save search results or import a document to collect evidence.'));
  }
  function card(s,identity,action){return h('article',{class:'in-source'},h('small',{},identity+' · '+s.kind),h('h4',{},s.url?h('a',{href:s.url,target:'_blank',rel:'noopener noreferrer'},s.title):s.title),h('small',{},[s.authors,s.date].filter(Boolean).join(' · ')),h('details',{},h('summary',{},s.excerpt?'Read source excerpt':'Bibliographic record'),h('p',{},s.excerpt||'This index supplied bibliographic metadata only. Consult the original publication for its findings.')),action);}
  async function search(){
    if(query.value.trim().length<2)throw Error('Enter at least two characters.');
    searchButton.disabled=true;status.textContent='Retrieving records from Crossref and Wikipedia…';results.replaceChildren();ctx.setOrb?.('researching');
    try{
      const data=await ctx.api('/api/intelligence/research',{method:'POST',body:{query:query.value.trim()}});
      current=data.sources;status.textContent=current.length+' records returned. '+data.warnings.join(' ');
      results.replaceChildren(...current.map(s=>card(s,s.origin,btn('Save source',async()=>{
        if(active.sources.some(x=>x.url===s.url)){notice(main,'This source is already saved.');return;}
        active.sources.push({...s,added:new Date().toISOString()});await save();await load();
      }))));
    }catch(error){status.textContent=error.message;}finally{searchButton.disabled=false;ctx.setOrb?.('idle');}
  }
  const searchButton=btn('Search indexes',search,'primary');query.onkeydown=e=>{if(e.key==='Enter')searchButton.click();};
  books.onchange=async()=>{if(!books.value)return;active=await db.get(books.value,null);await load();};
  function bibliography(){return active.sources.map((s,i)=>'[S'+(i+1)+'] '+[s.authors,s.title,s.date,s.origin].filter(Boolean).join('. ')+(s.url?' '+s.url:'')+' (saved '+date(s.added)+')').join('\n\n');}
  const synth=btn('Analyze evidence',async()=>{
    if(!active.sources.length||!question.value.trim())throw Error('Collect a source and enter a research question.');
    const target=picker.get();const rows=active.sources.map((s,i)=>({title:s.title,text:'[S'+(i+1)+'] '+s.title+'\n'+(s.excerpt||'Metadata only; no findings available.')}));
    ctl=controller(ctx);synth.disabled=true;ctx.setOrb?.('researching');
    try{
      const r=await generate(target,[{role:'user',content:question.value.trim()}],{mode:'Research',signal:ctl.signal,context:snippets(rows,question.value,8).map(s=>s.text).join('\n\n').slice(0,48000),onText:t=>report.textContent=t});
      active.report=r.content;await save();await prose(report,r.content);
    }finally{ctl.abort();ctl=null;synth.disabled=false;ctx.setOrb?.('idle');}
  },'primary');
  main.append(title('Deep Research','Collect source material and trace each citation back to its record.'),h('div',{class:'in-tools'},books,bookName,btn('New notebook',async()=>{active={id:uid(),title:'Research notebook',sources:[],notes:'',report:''};books.value='';await load();}),btn('Save notebook',save)),h('section',{class:'in-plate'},h('h3',{},'Source discovery'),h('div',{class:'in-search'},query,searchButton),status,results),h('section',{class:'in-plate'},h('h3',{},'Evidence library'),btn('Import PDF or text',()=>openFile('.pdf,.txt,.md,.csv,.json',async f=>{const pages=await documentText(ctx,f);active.sources.push(...pages.map(p=>({title:p.title,excerpt:p.text,origin:f.name,kind:p.page?'PDF page':'Local passage',added:new Date().toISOString()})));await save();await load();},false,main)),saved,field('Research notes',notes),btn('Export bibliography',()=>download('bibliography.md',bibliography()))),h('section',{class:'in-plate'},h('h3',{},'Evidence analysis'),picker.el,question,h('div',{class:'in-tools'},synth,btn('Stop',()=>ctl?.abort()),btn('Export report',()=>download('research-report.md','# '+active.title+'\n\n'+active.report+'\n\n'+notes.value+'\n\n## Sources\n\n'+bibliography()))),report));
  await listBooks();await load();return ()=>ctl?.abort();
}
