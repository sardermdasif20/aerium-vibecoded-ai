import {createDesk, el, button, field, area, panel, bar, downloadText, persisted} from './ui.js';
import {writer,slides,pdf} from './writing.js';
import {sheets,analytical} from './tables.js';
import {business,projects,meetings,apiLab} from './work.js';

async function developer(d) {
  const title=el('input',{placeholder:'Filename',value:'project.js'}), code=area('',{rows:24,spellcheck:false});
  title.setAttribute('aria-label','Filename');code.setAttribute('aria-label','Source code');
  const files=el('select',{'aria-label':'Saved source files'});
  const data=await d.ctx.store.get('sources',{'project.js':'// Write your source here.\n'});
  const save=persisted(d,'sources',()=>data);
  const items=()=>{files.replaceChildren(...Object.keys(data).sort().map(key=>el('option',{value:key},key)));};
  let current=Object.keys(data)[0];
  const load=(key)=>{current=key;title.value=key;code.value=data[key];files.value=key;};
  code.oninput=()=>{data[current]=code.value;save.save();};
  files.onchange=()=>load(files.value);
  const add=button('Create file',d.task(async()=>{const name=title.value.trim();if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$/.test(name))throw Error('Use a filename with letters, digits, hyphens, dots or underscores.');if(!Object.hasOwn(data,name))data[name]='';items();load(name);await d.ctx.store.set('sources',data);}));
  const importFile=el('input',{type:'file',multiple:true,'aria-label':'Import source files'});
  importFile.onchange=d.task(async()=>{for(const f of importFile.files){if(f.size>100000||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,80}$/.test(f.name))continue;data[f.name]=await f.text();}items();load(Object.keys(data).at(-1));await d.ctx.store.set('sources',data);});
  items();load(current);
  d.section.append(panel(bar(files,field('New filename',title),add,button('Download source',()=>downloadText(code.value,current)),button('Ask AI Developer',()=>d.ctx.open('ai-chat'))),field('Import local files',importFile),field('Source code',code)));
}
async function hub(d){
 const {ctx,section}=d;
 const tools=bar(...[['AI Chat','ai-chat'],['Writer','writer'],['Sheets','sheets'],['Tasks','tasks'],['Project Manager','project-manager'],['Focus Timer','focus-timer']].map(([label,id])=>button(label,()=>ctx.open(id))));
 const data=el('div',{className:'pro-hub-columns'}),status=el('p',{role:'status'});
 const title=t=>el('h3',{},t);
 const today=new Date();today.setMinutes(today.getMinutes()-today.getTimezoneOffset());const day=today.toISOString().slice(0,10);
 async function draw(){
  const [tasks,writer,drafts]=await Promise.all([ctx.shared('tasks').list(),ctx.shared('writer').get('desk',{}),ctx.shared('writer-drafts').list()]);
  const open=tasks.filter(x=>x.value?.title&&!x.value.done).sort((a,b)=>(a.value.date||'9999').localeCompare(b.value.date||'9999'));
  const part=(name,rows,empty)=>panel(title(name),...(rows.length?rows:[el('p',{},empty)]));
  data.replaceChildren(
    part('Open tasks',open.slice(0,14).map(({key,value})=>el('div',{className:'pro-note'},el('strong',{},value.title),el('small',{},value.date?((value.date<day?'Overdue · ':'')+value.date):'No due date'),button('Complete task',d.task(async()=>{const current=await ctx.shared('tasks').get(key);if(!current)throw Error('Task was removed.');await ctx.shared('tasks').set(key,{...current,done:true});await draw();status.textContent='Task completed.';})))),'No open tasks.'),
    part('Writer documents',(writer?.files||[]).slice(-10).reverse().map(file=>button(file.title||'Untitled document',()=>ctx.open('writer'))),'No saved documents.'),
    part('AI drafts',drafts.slice(0,10).map(item=>button(item.value.title||'AI draft',()=>ctx.open('writer'))),'Use Send to Writer in chat to collect drafts here.')
  );
 }
 section.append(tools,bar(button('Refresh',d.task(draw))),status,data);
 await draw();
}
const routes={
 'productivity-hub':[hub,'See upcoming work and pick up where you left off.','✦','data'],
 'developer-studio':[developer,'File editor','DEV','code'],
 'writer':[writer,'Prepare editable documents','W','ink'],
 'sheets':[sheets,'Edit and calculate tabular data','S','data'],
 'slides':[slides,'Compose a deck and speaker notes','S','ink'],
 'pdf-studio':[pdf,'Inspect and assemble PDF pages','PDF','ink'],
 'data-lab':[d=>analytical(d,false),'Inspect datasets and compute statistics','∑','data'],
 'database-studio':[d=>analytical(d,true),'Query an imported dataset with read-only SQL','SQL','data'],
 'business-studio':[business,'Prepare business records and reports','B','ink'],
 'project-manager':[projects,'Organize and track a project','P','data'],
 'meeting-assistant':[meetings,'Capture and organize meeting records','M','ink'],
 'api-laboratory':[apiLab,'Compose and inspect structured API requests','API','code']
};
export async function mount(root,ctx){
 if(!document.querySelector('[data-pro-style]'))document.head.append(el('link',{rel:'stylesheet',href:'/modules/professional/pro.css','data-pro-style':''}));
 const [fn,...args]=routes[ctx.id];return fn(createDesk(root,ctx,...args));
}
