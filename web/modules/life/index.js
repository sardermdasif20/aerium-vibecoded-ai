import {installCSS,toolIntro,el,field,button,panel,uid,muted,grid} from './ui.js';
import {records,schemas} from './records.js';
import {labs} from './labs.js';
import {flashcards,exams,language} from './learning.js';
import {focus} from './focus.js';
import {vault,safety} from './security.js';

async function canvas(root,ctx) {
 const section=toolIntro(root,ctx.name,'Arrange notes on a scrollable surface. The direction buttons move the selected note.');
 const wrap=el('div',{class:'lf-canvas-scroll'}),board=el('div',{class:'lf-canvas-board'});
 const add=button('Add note',async()=>{await ctx.store.set(uid(),{text:'',x:28,y:28});await update();});
 wrap.append(board);section.append(add,wrap);
 async function update(){
  board.replaceChildren(...(await ctx.store.list()).map(({key,value})=>{
   const note=el('textarea',{rows:3,'aria-label':'Canvas note'});note.value=value.text;
   note.onchange=()=>ctx.store.set(key,{...value,text:note.value}).catch(e=>ctx.notify(e.message));
   const move=async(x,y)=>{await ctx.store.set(key,{text:note.value,x:Math.min(1170,Math.max(0,value.x+x)),y:Math.min(710,Math.max(0,value.y+y))});await update();};
   const item=panel(note,...[['Left',-30,0],['Up',0,-30],['Down',0,30],['Right',30,0]].map(([label,x,y])=>button(label,()=>move(x,y))),button('Delete note',async()=>{if(confirm('Delete this note?')){await ctx.store.del(key);await update();}}));
   item.style.left=(Number(value.x)||0)+'px';item.style.top=(Number(value.y)||0)+'px';return item;
  }));
 }
 await update();
}
async function memory(root,ctx){
 const section=toolIntro(root,ctx.name,'Manage notes that AI Chat can use when memory is explicitly enabled, or review saved conversations.');
 const list=el('div',{class:'lf-list'}),chats=el('div',{class:'lf-list'}),db=ctx.shared('conversations');
 const name=field('text',{placeholder:'Memory title','aria-label':'Memory title',maxlength:100});
 const project=field('text',{placeholder:'Optional project','aria-label':'Memory project',maxlength:80});
 const note=el('textarea',{placeholder:'Write a memory note','aria-label':'Memory note',maxlength:6000,rows:4});
 let active=null;
 const save=button('Save memory',async()=>{
  if(!name.value.trim()||!note.value.trim()){ctx.notify('Enter a title and note.');return;}
  try{
   await ctx.store.set(active||uid(),{title:name.value.trim(),project:project.value.trim(),text:note.value.trim()});
   clear();await draw();
  }catch(e){ctx.notify(e.message);}
 });
 function clear(){active=null;name.value='';project.value='';note.value='';}
 async function draw(){
  const [memories,records]=await Promise.all([ctx.store.list(),db.list()]);
  list.replaceChildren(...memories.map(({key,value})=>panel(el('strong',{},String(value.title||key)),muted(value.project||'Workspace memory'),
   button('Edit note',()=>{active=key;name.value=value.title||'';project.value=value.project||'';note.value=value.text||'';name.focus();}),
   button('Delete note',async()=>{if(confirm('Delete this note and its revisions?')){await ctx.store.del(key);if(active===key)clear();await draw();}}))));
  chats.replaceChildren(...records.map(({key,value})=>panel(el('strong',{},String(value.title||key)),muted((value.messages?.length||0)+' messages'),
   button('Open AI Chat',()=>ctx.open('ai-chat')),
   button('Delete conversation',async()=>{if(confirm('Delete this local conversation and all saved revisions?')){await db.del(key);await draw();}}))));
  if(!memories.length)list.append(muted('No memory notes saved.'));
  if(!records.length)chats.append(muted('No conversations saved.'));
 }
 section.append(panel(el('h3',{},'Memory notes'),name,project,note,save,button('New note',clear)),list,el('h3',{},'Conversations'),chats);await draw();
}

const tools={'flashcards':flashcards,'exam-studio':exams,'language-academy':language,'focus-timer':focus,'document-vault':vault,'digital-safety-centre':safety,'memory-galaxy':memory,'infinite-canvas':canvas};
export async function mount(root,ctx){
 installCSS();
 if(Object.hasOwn(schemas,ctx.id))return records(root,ctx);
 if(tools[ctx.id])return tools[ctx.id](root,ctx);
 return labs(root,ctx);
}
