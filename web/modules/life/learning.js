import {el,field,select,label,bar,panel,stat,heading,grid,empty,muted,notice,button,saveButton,form,submit,val,uid,toolIntro} from './ui.js';
import {nextReview} from './models.js';
export async function flashcards(root,ctx){
 const body=toolIntro(root,'Recall studio','Create question-and-answer cards and review them when they become due.'),deck=field('text',{name:'deck',value:'General',required:true,maxlength:100}),front=el('textarea',{name:'front',required:true,maxlength:2000,rows:2}),back=el('textarea',{name:'back',required:true,maxlength:5000,rows:3});
 const store=ctx.shared('flashcards'),review=panel(),library=panel(),filter=select(['All decks']);let cards=[],flipped=false,selected=null;
 const make=form(async(n)=>{const f=val(n,'front'),b=val(n,'back');if(!f||!b)throw Error('Provide both sides of the card.');await store.set(uid(),{deck:val(n,'deck')||'General',front:f,back:b,due:0});front.value=back.value='';await load()},label('Deck',deck),label('Question',front),label('Answer',back),submit('Create card'));
 body.append(el('div',{class:'lf-split'},panel(heading('New flashcard'),make),el('div',{class:'lf-stack'},label('Review deck',filter),review,library)));
 function draw(){const now=Date.now(),items=cards.filter(x=>filter.value==='All decks'||x.deck===filter.value),due=items.filter(x=>Number(x.due||0)<=now).sort((a,b)=>(a.due||0)-(b.due||0));const cur=due.find(x=>x.key===selected)||due[0];review.replaceChildren(heading('Review'),muted(due.length+' due · '+items.length+' cards'));
 if(cur){selected=cur.key;review.append(el('div',{class:'lf-card-face'},flipped?cur.back:cur.front));if(!flipped)review.append(button('Reveal answer',()=>{flipped=true;draw()},'lf-primary'));else {const grade=async correct=>{const r=nextReview(cur,correct);const {key,...data}=cur;await store.set(key,{...data,repetitions:r.repetitions,interval:r.interval,due:Date.now()+r.wait});flipped=false;selected=null;await load()};review.append(bar(saveButton('Again · 1 min',()=>grade(false),ctx),saveButton('Remembered',()=>grade(true),ctx,'lf-primary')))}}else review.append(empty('Review complete',items.length?'Next review: '+new Date(Math.min(...items.map(x=>x.due))).toLocaleString():'Create a card to start your first review.'));
 library.replaceChildren(el('details',{},el('summary',{},'Manage cards'),...items.map(c=>el('div',{class:'lf-record'},el('strong',{},c.front),muted(c.deck),saveButton('Remove card',async()=>{await store.del(c.key);flipped=false;await load()},ctx)))));
 }
 async function load(){cards=(await store.list()).filter(x=>x.value?.front&&x.value?.back).map(x=>({...x.value,key:x.key}));const old=filter.value;filter.replaceChildren(...['All decks',...new Set(cards.map(x=>x.deck||'General'))].map(s=>el('option',{},s)));filter.value=[...filter.options].some(o=>o.value===old)?old:'All decks';draw()}
 filter.onchange=()=>{flipped=false;selected=null;draw()};await load();const clock=setInterval(()=>{if(!ctx.signal?.aborted&&root.isConnected&&!flipped)draw()},30000);return ()=>clearInterval(clock);
}
const questions=[
 ['Mathematics',1,'What is the mean of 2, 4 and 9?',['4','5','6','7'],1,'The sum is 15. Dividing by 3 gives 5.'],
 ['Mathematics',2,'Two fair coins are tossed. How likely are two heads?',['1/2','1/3','1/4','3/4'],2,'One of four equally likely ordered outcomes is HH.'],
 ['Mathematics',3,'What is the derivative of x³ at x = 2?',['6','8','12','18'],2,'The derivative is 3x². At x = 2 it equals 12.'],
 ['Mathematics',2,'Which measure resists a single extreme outlier?',['Range','Mean','Median','Maximum'],2,'The median depends on rank order rather than the magnitude of the extreme value.'],
 ['Science',1,'Which particle carries negative charge?',['Proton','Electron','Neutron','Photon'],1,'An electron carries one negative elementary charge.'],
 ['Science',2,'A pendulum string grows four times longer. Its small-angle period becomes…',['Half as long','Twice as long','Four times as long','Unchanged'],1,'Period is proportional to the square root of length.'],
 ['Science',3,'When N equals carrying capacity K, logistic growth predicts…',['Maximum net growth','Zero net growth','Negative capacity','Linear growth'],1,'In rN(1 − N/K), the final factor becomes zero.'],
 ['Science',2,'For two parents Aa and Aa, what fraction is aa?',['0','1/4','1/2','3/4'],1,'AA, Aa, aA and aa are the equally probable allele combinations.'],
 ['Computing',1,'Which structure processes the oldest waiting item first?',['Stack','Queue','Tree','Set'],1,'A queue uses first-in, first-out ordering.'],
 ['Computing',2,'What precondition does standard binary search require?',['Sorted values','Unique values','A hash table','Exactly 10 values'],0,'Sorted order allows each comparison to exclude half the remaining values.'],
 ['Computing',3,'In the worst case, insertion sort has time complexity…',['O(1)','O(log n)','O(n)','O(n²)'],3,'A reverse-ordered sequence requires a triangular number of shifts.'],
 ['Computing',2,'A stable sort preserves…',['All index positions','The order among equal keys','The array length only','The original maximum position'],1,'Equal-key items retain their original relative order.']
];
export async function exams(root,ctx){
 const body=toolIntro(root,'Practice hall','Take an adaptive practice set and inspect the explanation for each answer.'),topic=select(['Mixed','Mathematics','Science','Computing']),out=el('div',{class:'lf-stack'}),history=el('div',{});let state=null,busy=false;
 body.append(bar(label('Subject',topic),button('Start practice',()=>{state={level:1,items:[],q:null,pick:null,topic:topic.value};next()},'lf-primary')),out,history);
 async function results(){const sessions=(await ctx.store.list()).filter(x=>x.value?.answers).sort((a,b)=>b.value.at-a.value.at);history.replaceChildren(panel(heading('Completed practice'),sessions.length?el('ul',{},...sessions.slice(0,12).map(s=>el('li',{},new Date(s.value.at).toLocaleDateString()+' · '+s.value.topic+' · '+s.value.answers.filter(a=>a.correct).length+'/'+s.value.answers.length))):muted('Your completed sets appear here.')))}
 async function next(){if(!state||busy)return;const candidates=questions.map((v,id)=>({v,id})).filter(x=>(state.topic==='Mixed'||x.v[0]===state.topic)&&!state.items.some(a=>a.id===x.id)).sort((a,b)=>Math.abs(a.v[1]-state.level)-Math.abs(b.v[1]-state.level));
 if(!candidates.length||state.items.length>=6){busy=true;try{await ctx.store.set(uid(),{at:Date.now(),topic:state.topic,answers:state.items});out.replaceChildren(panel(heading('Set complete'),muted(state.items.filter(x=>x.correct).length+' correct out of '+state.items.length)));state=null;await results()}catch(e){ctx.notify(e.message)}finally{busy=false}return}
 const q=candidates[0];state.q=q.id;const choices=el('div',{class:'lf-list'}),msg=notice();out.replaceChildren(panel(muted('Question '+(state.items.length+1)+' · '+q.v[0]+' · level '+q.v[1]),heading(q.v[2]),choices,msg));
 q.v[3].forEach((a,i)=>choices.append(button(a,()=>{const correct=i===q.v[4];state.items.push({id:q.id,chosen:i,correct});state.level=Math.max(1,Math.min(3,state.level+(correct?1:-1)));for(const b of choices.querySelectorAll('button'))b.disabled=true;msg.textContent=(correct?'Correct. ':'Answer: '+q.v[3][q.v[4]]+'. ')+q.v[5];choices.after(button('Continue',next,'lf-primary'))})));
 }
 await results();
}
const vocabulary={
 Spanish:['es-ES',[['Good morning','Buenos días'],['Thank you','Gracias'],['The train station','La estación de tren'],['Excuse me','Disculpe'],['See you tomorrow','Hasta mañana'],['How much does it cost?','¿Cuánto cuesta?'],['Water, please','Agua, por favor'],['I am learning','Estoy aprendiendo']]],
 French:['fr-FR',[['Good morning','Bonjour'],['Thank you','Merci'],['The train station','La gare'],['Excuse me','Excusez-moi'],['See you tomorrow','À demain'],['How much does it cost?','Combien ça coûte ?'],['Water, please','De l’eau, s’il vous plaît'],['I am learning','J’apprends']]],
 Romanian:['ro-RO',[['Good morning','Bună dimineața'],['Thank you','Mulțumesc'],['The train station','Gara'],['Excuse me','Scuzați-mă'],['See you tomorrow','Pe mâine'],['How much does it cost?','Cât costă?'],['Water, please','Apă, vă rog'],['I am learning','Învăț']]],
 Japanese:['ja-JP',[['Good morning','おはようございます'],['Thank you','ありがとうございます'],['The train station','駅'],['Excuse me','すみません'],['See you tomorrow','また明日'],['How much does it cost?','いくらですか'],['Water, please','お水をください'],['I am learning','勉強しています']]]
};
const normal=s=>s.toLocaleLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[\p{P}\p{Z}]/gu,'');
export async function language(root,ctx){
 const body=toolIntro(root,'Language academy','Practice everyday phrases with recall, listening and a written answer.'),lang=select(Object.keys(vocabulary)),out=panel(),totals=el('div',{});let state=await ctx.store.get('practice',{});body.append(label('Language',lang),out,totals);let index=0;
 function draw(){const [code,bank]=vocabulary[lang.value],pair=bank[index%bank.length],inp=field('text',{name:'answer',maxlength:150,required:true,autocomplete:'off'}),msg=notice(),saved=state[lang.value]||{correct:0,total:0};
 const answer=form(async(n)=>{const correct=normal(val(n,'answer'))===normal(pair[1]);const current=await ctx.store.get('practice',{}),s=current[lang.value]||{correct:0,total:0};state={...current,[lang.value]:{correct:s.correct+Number(correct),total:s.total+1}};await ctx.store.set('practice',state);msg.textContent=(correct?'Correct. ':'Study the model answer. ')+pair[1];answer.querySelector('button').hidden=true;inp.readOnly=true;totals.textContent=state[lang.value].correct+' correct of '+state[lang.value].total+' attempts.'},label('Your translation',inp),submit('Check answer'));
 function listen(){if(!('speechSynthesis' in window)){msg.textContent='Speech synthesis is unavailable in this browser.';return}const voices=speechSynthesis.getVoices(),voice=voices.find(v=>v.lang.toLowerCase().startsWith(code.slice(0,2)));if(!voice){msg.textContent='Install a '+lang.value+' system voice for listening practice.';return}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(pair[1]);u.lang=code;u.voice=voice;u.rate=.85;speechSynthesis.speak(u)}
 out.replaceChildren(heading('Phrase '+(index%bank.length+1)+' of '+bank.length),el('div',{class:'lf-card-face'},pair[0]),answer,msg,bar(button('Listen and repeat',listen),button('Reveal phrase',()=>{msg.textContent=pair[1]}),button('Next phrase',()=>{index++;draw()})));totals.textContent=saved.correct+' correct of '+saved.total+' attempts.';
 }
 lang.onchange=()=>{index=0;draw()};draw();return ()=>{if('speechSynthesis' in window)speechSynthesis.cancel()};
}
