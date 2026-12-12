import {setup,h,btn,notice,title,field,pick,uid,date,providerPicker,controller,generate,prose} from './common.js';

export async function models(root,ctx){
  const main=setup(root),picker=await providerPicker(ctx);
  main.append(title('Model Manager','Choose the model used by new AI tools.'),h('section',{class:'in-plate'},picker.el,h('p',{},'Discover queries the selected provider. Type an identifier to use a model omitted from its listing.')),h('section',{class:'in-plate'},h('h3',{},'Local inference'),h('p',{},'Start Ollama and pull an instruction model, or start llama-server with a GGUF model on port 8089. Discovery reports what your server actually hosts.'),h('pre',{},'ollama pull qwen2.5:0.5b\nollama serve'),h('p',{},'Remote providers use credentials from the server environment. Requests may incur charges on your account.')));
}
export async function arena(root,ctx,council){
  const main=setup(root),left=await providerPicker(ctx),right=await providerPicker(ctx,{secondary:true}),db=ctx.store;
  const question=h('textarea',{rows:3,placeholder:'Give both models the same question','aria-label':'Comparison prompt'}),out=[0,1].map(()=>h('div',{class:'in-prose'})),stats=[0,1].map(()=>h('small',{})),review=h('div',{class:'in-prose'}),history=h('div',{class:'in-list'});
  let ctl=null,active=null;
  const votes=h('div',{class:'in-tools'});
  async function showHistory(){const rows=(await db.list()).filter(x=>Array.isArray(x.value?.answers));history.replaceChildren(...rows.map(x=>btn(date(x.updated_at)+' · '+x.value.question.slice(0,55),async()=>{if(ctl)return;active=structuredClone(x.value);await show();})));}
  async function show(){if(!active)return;question.value=active.question;await Promise.all(active.answers.map(async(a,i)=>{await prose(out[i],a.content);stats[i].textContent=a.provider+' / '+a.model+' · '+a.seconds+' s · '+JSON.stringify(a.usage);}));await prose(review,active.review||'');votes.replaceChildren(...['A','B','Tie'].map(v=>btn((active.vote===v?'✓ ':'')+v,async()=>{active.vote=v;await db.set(active.id,active);await show();})));votes.prepend(h('small',{},'Your vote'));}
  const run=btn(council?'Convene council':'Compare answers',async()=>{
    const targets=[left.get(),right.get()];if(JSON.stringify(targets[0])===JSON.stringify(targets[1]))throw Error('Choose two different provider/model pairs.');
    const q=question.value.trim();if(!q)throw Error('Enter a comparison prompt.');
    ctl=controller(ctx);run.disabled=true;question.disabled=true;votes.replaceChildren();review.textContent='';out.forEach(x=>x.textContent='');stats.forEach(x=>x.textContent='');active=null;ctx.setOrb?.('generating');
    try{
      const replies=await Promise.all(targets.map((target,i)=>generate(target,[{role:'user',content:q}],{signal:ctl.signal,onText:t=>out[i].textContent=t})));
      let summary='';
      if(council){
        const reference=replies.map((a,i)=>'Answer '+(i+1)+' ('+a.model+'):\n'+a.content).join('\n\n').slice(0,32000);
        const critiques=await Promise.all(targets.map((target,i)=>generate(target,[{role:'user',content:'Review the answers to this question: '+q+'\nIdentify uncertainties, specific disagreements and any available supporting evidence.'}],{signal:ctl.signal,context:reference})));
        const combined=await generate(targets[0],[{role:'user',content:'Synthesize the compared answers and reviews. Distinguish unresolved disagreements and unsupported claims. Original question: '+q}],{signal:ctl.signal,context:(reference+'\n\n'+critiques.map((r,i)=>'Review '+(i+1)+': '+r.content).join('\n')).slice(0,48000),onText:t=>review.textContent=t});
        summary=critiques.map((r,i)=>'### Review '+(i+1)+' · '+r.model+'\n\n'+r.content).join('\n\n')+'\n\n### Consolidated answer · '+combined.model+'\n\n'+combined.content;
      }
      active={id:uid(),question:q,answers:replies,review:summary,vote:null};await db.set(active.id,active);await show();await showHistory();
    }finally{ctl.abort();ctl=null;run.disabled=false;question.disabled=false;ctx.setOrb?.('idle');}
  },'primary');
  main.append(title(council?'AI Council':'Model Arena',council?'Two independent answers, two critiques and a synthesis from model A.':'Compare public answers, elapsed time and provider-reported usage.'),question,h('div',{class:'in-pair'},[left,right].map((p,i)=>h('section',{class:'in-plate'},h('h3',{},'Model '+('AB'[i])),p.el,stats[i],out[i]))),h('div',{class:'in-tools'},run,btn('Stop',()=>ctl?.abort())),votes,review,h('details',{},h('summary',{},'Saved sessions'),history));
  await showHistory();return ()=>ctl?.abort();
}
const roles={
  'Research agent':'Identify a research question, summarize supplied references and flag missing evidence.',
  'Developer agent':'Explain and review submitted source. Suggest user-reviewable code edits.',
  'Hardware engineer':'Review low-voltage device documentation. Describe measurements a person can verify.',
  'Design agent':'Review a design brief and develop concrete alternatives.',
  'Data analyst':'Check supplied data and show assumptions and calculations.',
  'Technical writer':'Organize supplied facts into clear and accurate documentation.',
  'Business agent':'Review business assumptions and identify measurable trade-offs.',
  'Educational tutor':'Use short explanations, examples and comprehension checks.',
  'Security reviewer':'Identify defensive hardening and remediation in supplied code.',
  'Personal assistant':'Organize the supplied tasks and identify deadlines.',
  'Game master':'Lead a collaborative, imaginative game.',
  'Project coordinator':'Organize dependencies and prioritize achievable milestones.'
};
export async function lab(root,ctx,kind){
  const main=setup(root),db=ctx.shared(kind==='agents'?'agent-runs':kind),picker=await providerPicker(ctx);
  const name=h('input',{placeholder:'Name',maxlength:80,'aria-label':'Preset name'}),instructions=h('textarea',{rows:3,'aria-label':'Instructions',placeholder:'Instructions'}),prompt=h('textarea',{rows:3,'aria-label':'Task or prompt',placeholder:'Type a task or prompt…'});
  const sel=pick(Object.keys(roles).map(x=>[x,x])),list=h('div',{class:'in-list'}),output=h('div',{class:'in-prose'}),action=h('div',{class:'in-tools'});let ctl=null,selected=null;
  if(kind==='agents'){instructions.value=roles[sel.value];sel.onchange=()=>instructions.value=roles[sel.value];}
  async function refresh(){
    list.replaceChildren(...(await db.list()).map(x=>btn((x.value.name||'Saved run')+' · '+date(x.updated_at),async()=>{selected=x.key;name.value=x.value.name||'';instructions.value=x.value.instructions||'';prompt.value=x.value.prompt||'';await prose(output,x.value.result||'');})));
  }
  const save=async result=>{const label=name.value.trim()||prompt.value.trim().slice(0,60)||sel.value;if(!instructions.value.trim()&&!prompt.value.trim())throw Error('Enter instructions or a prompt.');selected=selected||uid();await db.set(selected,{name:label,instructions:instructions.value,prompt:prompt.value,result});await refresh();};
  const run=btn(kind==='agents'?'Plan task':'Test prompt',async()=>{
    const target=picker.get();if(!prompt.value.trim())throw Error('Enter a task or prompt to test.');
    ctl=controller(ctx);run.disabled=true;action.replaceChildren();ctx.setOrb?.('generating');
    try{
      const result=await generate(target,[{role:'user',content:prompt.value}],{signal:ctl.signal,instructions:(instructions.value+(kind==='agents'?'\nCreate a concise task plan with verifiable steps. Work only with supplied text.':'')).slice(0,6000),onText:t=>output.textContent=t});
      await prose(output,result.content);
      if(kind==='agents'){action.append(btn('Approve & write plan to notebook',async()=>{await ctx.shared('agent-notebook').set(uid(),{title:prompt.value.trim().slice(0,70),text:result.content,model:target,createdAt:new Date().toISOString()});await save(result.content);action.replaceChildren(h('small',{},'Plan saved to the agent notebook.'));},'primary'));}
      else await save(result.content);
    }finally{ctl.abort();ctl=null;run.disabled=false;ctx.setOrb?.('idle');}
  },'primary');
  main.append(title(({agents:'Agents','custom-assistants':'Custom Assistants','prompt-lab':'Prompt Lab'})[kind],kind==='agents'?'Create a plan and approve its write to your local notebook.':'Save instructions and try them against a selected model.'),h('div',{class:'in-pair'},h('section',{class:'in-plate'},kind==='agents'?field('Agent role',sel):null,field('Name',name),field('Instructions',instructions),field('Prompt',prompt),picker.el,h('div',{class:'in-tools'},run,btn('Stop',()=>ctl?.abort()),btn('Save preset',()=>save(output.textContent)),btn('New',()=>{selected=null;instructions.value='';prompt.value='';name.value='';output.replaceChildren();action.replaceChildren();}),btn('Delete',async()=>{if(selected&&confirm('Delete this saved item?')){await db.del(selected);selected=null;await refresh();}}))),h('section',{class:'in-plate'},h('h3',{},'Saved library'),list)),output,action);
  await refresh();return ()=>ctl?.abort();
}
export async function timeline(root,ctx){
  const main=setup(root),list=h('div',{class:'in-list'}),diff=h('pre',{class:'in-diff'}),search=h('input',{type:'search',placeholder:'Filter by app or record','aria-label':'Filter revisions'}),actions=h('div',{class:'in-tools'});let rows=[];
  function render(){list.replaceChildren(...rows.filter(r=>(r.namespace+' '+r.key).toLowerCase().includes(search.value.toLowerCase())).map(r=>btn(r.namespace+' / '+r.key+' · r'+r.revision+' · '+date(r.updated_at),async()=>{
    const v=await ctx.api('/api/history/'+r.id);const curr=await ctx.shared(r.namespace).get(r.key,null);
    const prev=JSON.stringify(v.value,null,2).split('\n'),now=JSON.stringify(curr,null,2).split('\n');
    const changed=[];for(let i=0;i<Math.max(prev.length,now.length);i++){if(prev[i]!==now[i]){if(now[i]!=null)changed.push('− '+now[i]);if(prev[i]!=null)changed.push('+ '+prev[i]);}}
    diff.textContent=changed.length?changed.slice(0,1000).join('\n'):'Matches the current version.';
    actions.replaceChildren(btn('Restore revision '+r.revision,async()=>{if(!confirm('Restore this record to revision '+r.revision+'?'))return;await ctx.api('/api/history/'+r.id+'/restore',{method:'POST',body:{}});await refresh();diff.textContent='Revision restored.';actions.replaceChildren();},'primary'));
  })));if(!list.children.length)list.append(h('p',{},'No saved revisions match.'));}
  async function refresh(){rows=(await ctx.api('/api/history')).items;render();}
  search.oninput=render;main.append(title('Project Time Machine','Compare a saved revision with its current record and restore it.'),search,h('div',{class:'in-pair'},list,h('section',{class:'in-plate'},h('h3',{},'Changes on restore'),diff,actions)));await refresh();
}
