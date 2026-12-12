import {el,field,select,label,button,saveButton,heading,panel,stat,bar,muted,notice,empty,form,submit,val,inputDef,uid,day,dayShift,download,csv,toolIntro} from './ui.js';
import {streak,extractActions} from './models.js';
const part=(key,label,type='text',extra={})=>({key,label,type,...extra});
const option=(key,label,options)=>part(key,label,'text',{options});
const date=()=>part('date','Date','date');
const notes=(label='Notes')=>part('notes',label,'textarea',{required:false});
const amount=(key,label,min=0)=>part(key,label,'number',{min,max:100000000,step:'0.01'});
export const schemas={
 calendar:['Calendar','Schedule local events and inspect one day at a time.',[part('title','Event'),date(),part('time','Time','time',{required:false}),part('location','Location','text',{required:false}),notes()]],
 tasks:['Task planner','Organize work by deadline and priority. Extract proposed tasks from a source and approve them individually.',[part('title','Task'),part('date','Due date','date',{required:false,default:''}),option('priority','Priority',['Normal','High','Low']),notes('Details')]],
 finance:['Finance ledger','Track income, spending, recurring subscriptions and the balance for each currency.',[part('title','Description'),date(),option('kind','Type',['Expense','Income','Subscription']),amount('amount','Amount',.01),option('currency','Currency',['USD','EUR','GBP','RON','CAD','AUD','JPY']),part('category','Category','text',{required:false})]],
 journal:['Personal journal','Keep dated entries and find reflections by title, mood or text.',[part('title','Entry title'),date(),option('mood','Mood',['Steady','Energized','Calm','Mixed','Low']),part('notes','Reflection','textarea',{maxlength:32000})]],
 'meal-planner':['Meal planner','Schedule meals and assemble a shopping list from the ingredients.',[part('title','Dish'),date(),option('meal','Meal',['Breakfast','Lunch','Dinner','Snack']),part('servings','Servings','number',{min:1,max:100,step:1,default:2}),part('ingredients','Shopping items, one per line','textarea',{maxlength:6000}),notes('Preparation notes')]],
 'fitness-journal':['Activity journal','Log workouts, duration and distance. Inspect your totals over the visible entries.',[part('title','Activity'),date(),amount('minutes','Duration (min)',.01),part('distance','Distance (km)','number',{min:0,max:5000,step:'.01',required:false}),option('effort','Perceived effort',['Easy','Moderate','Hard']),notes()]],
 'career-centre':['Career planner','Track applications, interview dates and the next step for each opportunity.',[part('title','Role'),part('company','Organization'),option('stage','Application stage',['Considering','Applied','Interview','Offer','Closed']),part('date','Next follow-up','date',{required:false,default:''}),notes('Preparation and next steps')]],
 'travel-planner':['Travel journal','Build a dated itinerary with destinations, bookings and local times.',[part('title','Stop or booking'),date(),part('time','Local time','time',{required:false}),part('place','Destination'),part('reference','Booking reference','text',{required:false}),notes('Itinerary notes')]],
 'habit-tracker':['Habit garden','Check in once per local day and follow your streak over time.',[part('title','Daily habit'),part('anchor','When or where','text',{required:false}),notes('Why it matters')]],
 'study-notebook':['Study notebook','Write a cue, lecture notes and a summary. Turn a cue into a review card.',[part('title','Topic'),date(),part('cue','Recall question'),part('notes','Lecture notes','textarea',{maxlength:32000}),part('summary','Summary / answer','textarea')]]
};
function calendar(host,rows,state,update){
  const [year,month]=state.month.split('-').map(Number),days=new Date(year,month,0).getDate(),offset=(new Date(year,month-1,1).getDay()+6)%7;
  const cells=el('div',{class:'lf-calendar'},...['M','T','W','T','F','S','S'].map(s=>el('small',{},s)),...Array.from({length:offset},()=>el('span',{})));
  const dates=new Set(rows.map(r=>r.date));for(let i=1;i<=days;i++){const d=state.month+'-'+String(i).padStart(2,'0'),b=button(String(i),()=>{state.date=state.date===d?'':d;update()});b.setAttribute('aria-label',d+(dates.has(d)?', scheduled events':''));b.setAttribute('aria-pressed',String(state.date===d));b.classList.toggle('has-event',dates.has(d));cells.append(b)}
  function move(delta){const d=new Date(year,month-1+delta,1,12);state.month=day(d).slice(0,7);state.date='';update()}
  host.append(panel(bar(button('‹',()=>move(-1)),heading(new Date(year,month-1,1).toLocaleDateString(undefined,{month:'long',year:'numeric'})),button('›',()=>move(1)),button('Today',()=>{state.month=day().slice(0,7);state.date=day();update()})),cells));
}
function summary(id,rows){
 const total=k=>rows.reduce((s,r)=>s+(Number(r[k])||0),0),stats=(...s)=>el('div',{class:'lf-metrics'},...s);
 if(id==='finance'){const m=new Map();for(const r of rows){const t=m.get(r.currency)||{cents:0,recurring:0},n=Math.round(Number(r.amount)*100);t.cents+=(r.kind==='Income'?1:-1)*n;if(r.kind==='Subscription')t.recurring+=n;m.set(r.currency,t)}
 return stats(...[...m].flatMap(([k,t])=>[stat(k+' balance',(t.cents/100).toFixed(2)),...(t.recurring?[stat(k+' subscriptions',(t.recurring/100).toFixed(2))]:[])]));}
 if(id==='fitness-journal')return stats(stat('Total minutes',total('minutes').toFixed(1)),stat('Distance (km)',total('distance').toFixed(2)),stat('Activities',rows.length));
 if(id==='tasks')return stats(stat('Open',rows.filter(r=>!r.done).length),stat('Overdue',rows.filter(r=>!r.done&&r.date&&r.date<day()).length),stat('Completed',rows.filter(r=>r.done).length));
 if(id==='career-centre')return stats(stat('Open roles',rows.filter(r=>r.stage!=='Closed').length),stat('Interviews',rows.filter(r=>r.stage==='Interview').length),stat('Offers',rows.filter(r=>r.stage==='Offer').length));
 if(id==='travel-planner')return stats(stat('Itinerary stops',rows.length),stat('Destinations',new Set(rows.map(r=>r.place.toLowerCase())).size));
 return null;
}
function toICS(rows){
 const esc=s=>String(s||'').replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
 const dt=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Aerium//Calendar//EN',...rows.flatMap(r=>['BEGIN:VEVENT','UID:'+r.key+'@aerium.local','DTSTAMP:'+dt,r.time?'DTSTART:'+r.date.replaceAll('-','')+'T'+r.time.replace(':','')+'00':'DTSTART;VALUE=DATE:'+r.date.replaceAll('-',''),'SUMMARY:'+esc(r.title),'LOCATION:'+esc(r.location),'DESCRIPTION:'+esc(r.notes),'END:VEVENT']),'END:VCALENDAR',''].join('\r\n');
}
function actionTool(ctx,refresh){
 const input=el('textarea',{rows:3,maxlength:24000}),out=el('div',{class:'lf-list'}),msg=notice();
 const review=()=>{const found=extractActions(input.value);out.replaceChildren();msg.textContent=found.length+' candidate lines found. Review the evidence and supply any missing deadline.';
 for(const a of found){const title=field('text',{value:a.title,maxlength:200,required:true}),d=field('date',{value:a.date}),box=panel(muted('Source line'),el('blockquote',{},a.evidence),label('Proposed task',title),label('Confirmed date (optional)',d));
 box.append(saveButton('Approve task',async()=>{if(!title.value.trim())throw Error('Enter a task before approving.');await ctx.store.set(uid(),{title:title.value.trim(),date:d.value,priority:'Normal',notes:'Source: '+a.evidence,done:false});box.remove();await refresh();},ctx));out.append(box)}
 };
 return el('details',{},el('summary',{},'Information to Action'),panel(muted('Local extraction identifies action words and explicit ISO dates in pasted text. Each approved line becomes a task.'),label('Source text',input),button('Find candidate actions',review),msg,out));
}
export async function records(root,ctx){
 const [title,desc,defs]=schemas[ctx.id],body=toolIntro(root,title,desc);const state={rows:[],edit:null,month:day().slice(0,7),date:'',filter:'',query:''};
 const editor=el('div',{}),view=el('div',{class:'lf-stack'}),special=el('div',{class:'lf-stack'}),result=el('div',{class:'lf-list'}),totals=el('div',{}),query=field('search',{placeholder:'Search entries'}),filter=ctx.id==='tasks'?select(['All tasks','Open','Completed']):null;
 if(ctx.id==='tasks')body.append(actionTool(ctx,load));
 body.append(el('div',{class:'lf-split'},editor,view));view.append(special,bar(label('Search',query),filter?label('Show',filter):null),totals,result);
 function drawEditor(){
  const target=state.edit,f=form(async(node,msg)=>{const entry={...(target||{})};delete entry.key;for(const def of defs){entry[def.key]=val(node,def.key);if(def.required!==false&&!entry[def.key])throw Error('Enter '+def.label.toLowerCase()+'.')}await ctx.store.set(target?.key||uid(),entry);state.edit=null;drawEditor();await load();ctx.notify(target?'Changes saved':'Entry saved')},...defs.map(d=>inputDef(d,target?.[d.key]??(ctx.id==='calendar'&&d.key==='date'&&state.date?state.date:undefined))),bar(submit(target?'Save changes':'Add entry'),target?button('Cancel',()=>{state.edit=null;drawEditor()}):null));
  editor.replaceChildren(panel(heading(target?'Edit entry':'New entry'),f));
 }
 function toggle(key,props){return async()=>{const old=await ctx.store.get(key,null);if(!old)throw Error('Entry is no longer available.');await ctx.store.set(key,{...old,...props(old)});await load()}}
 function draw(){
  special.replaceChildren();if(ctx.id==='calendar')calendar(special,state.rows,state,()=>{draw();if(!state.edit)drawEditor()});
  const q=query.value.toLowerCase(),rows=state.rows.filter(r=>defs.some(d=>String(r[d.key]||'').toLowerCase().includes(q))&&(!filter||filter.value==='All tasks'||(filter.value==='Completed')===!!r.done)&&(ctx.id!=='calendar'||(state.date?r.date===state.date:r.date?.startsWith(state.month))));
  rows.sort((a,b)=>{if(ctx.id==='tasks')return Number(!!a.done)-Number(!!b.done)||((a.date||'9999').localeCompare(b.date||'9999'))||Number(b.priority==='High')-Number(a.priority==='High');const diff=(a.date||a.title||'').localeCompare(b.date||b.title||'');return ['journal','study-notebook','fitness-journal','finance'].includes(ctx.id)?-diff:diff});
  totals.replaceChildren();const sums=summary(ctx.id,rows);if(sums)totals.append(sums);
  if(rows.length){const actions=bar(button('Export CSV',()=>download(ctx.id+'.csv',csv([defs.map(d=>d.label),...rows.map(r=>defs.map(d=>r[d.key]))]),'text/csv')));
   if(ctx.id==='calendar')actions.append(button('Export calendar',()=>download('events.ics',toICS(rows),'text/calendar')));
   if(ctx.id==='meal-planner'){const items=[...new Set(rows.flatMap(r=>String(r.ingredients||'').split('\n').map(s=>s.trim()).filter(Boolean)))];actions.append(el('details',{},el('summary',{},'Shopping list ('+items.length+')'),el('ul',{},...items.map(t=>el('li',{},t))),button('Download list',()=>download('shopping-list.txt',items.join('\n')))))}
   totals.append(actions);
  }
  result.replaceChildren();if(!rows.length){result.append(empty('No matching entries','Add an entry or adjust the current filters.'));return}
  rows.forEach(r=>{const box=el('article',{class:'lf-record'},el('h4',{},(r.done?'✓ ':'')+r.title));for(const d of defs.slice(1))if(r[d.key])box.append(d.type==='textarea'?el('p',{},r[d.key]):el('div',{},el('small',{},d.label+' · '),String(r[d.key])));
   const actions=bar();if(ctx.id==='tasks')actions.append(saveButton(r.done?'Reopen':'Mark complete',toggle(r.key,old=>({done:!old.done})),ctx));
   if(ctx.id==='habit-tracker'){const checks=Array.isArray(r.days)?r.days:[],today=day();box.append(muted('Current streak · '+streak(checks,today,d=>dayShift(d,-1))+' days · '+checks.length+' check-ins'));actions.append(saveButton(checks.includes(today)?'Undo today':'Check in today',toggle(r.key,old=>{const s=new Set(old.days||[]);if(s.has(today))s.delete(today);else s.add(today);return {days:[...s].sort()}}),ctx));}
   if(ctx.id==='study-notebook')actions.append(saveButton('Make flashcard',async()=>{await ctx.shared('flashcards').set('note-'+r.key,{front:r.cue,back:r.summary,deck:r.title,due:0});ctx.notify('Flashcard saved')},ctx),button('Read aloud',()=>{if(!('speechSynthesis' in window)){ctx.notify('Speech synthesis unavailable');return}speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance([r.title,r.notes,r.summary].join('. ')))}));
   actions.append(button('Edit',()=>{state.edit=r;drawEditor();editor.querySelector('input')?.focus()}),button('Delete',()=>{actions.replaceChildren(muted('Delete this entry?'),saveButton('Confirm delete',async()=>{await ctx.store.del(r.key);if(state.edit?.key===r.key){state.edit=null;drawEditor()}await load()},ctx),button('Keep',draw))}));box.append(actions);result.append(box);
  });
 }
 async function load(){state.rows=(await ctx.store.list()).filter(x=>x.value?.title).map(x=>({...x.value,key:x.key}));draw()}
 query.oninput=draw;if(filter)filter.onchange=draw;drawEditor();await load();
 return ()=>{if(ctx.id==='study-notebook'&&'speechSynthesis'in window)speechSynthesis.cancel()};
}
