import {el,field,select,label,bar,panel,heading,muted,button,saveButton,stat,uid,toolIntro} from './ui.js';
export async function focus(root,ctx){
 const body=toolIntro(root,'Focus room','Set a focus interval or a restorative break. Your timer follows the clock when the window is closed.'),mode=select(['Focus','Break']),minutes=field('number',{min:1,max:180,value:25}),display=el('div',{class:'lf-timer',role:'timer','aria-label':'Time remaining'}),progress=el('progress',{max:1,value:0,'aria-label':'Interval progress'}),actions=bar(),message=muted(''),history=panel();let state=await ctx.store.get('timer',null),busy=false;
 const defaults=()=>({mode:'Focus',duration:1500000,remaining:1500000,end:null,complete:false,id:uid()});state=state||defaults();mode.value=state.mode;minutes.value=state.duration/60000;
 body.append(panel(bar(label('Interval',mode),label('Minutes',minutes)),display,progress,message,actions),history);
 async function persist(s){await ctx.store.set('timer',s);state=s}
 async function sessions(){const completed=(await ctx.store.list()).filter(x=>x.key.startsWith('session-')&&x.value.mode==='Focus');history.replaceChildren(heading('Focus history'),stat('Completed intervals',completed.length),muted((completed.reduce((sum,x)=>sum+x.value.duration,0)/60000).toFixed(0)+' focused minutes in total.'))}
 async function tick(){
  const remain=state.end?Math.max(0,state.end-Date.now()):state.remaining,s=Math.ceil(remain/1000);
  display.textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');progress.value=1-Math.min(1,remain/state.duration);
  if(remain===0&&state.end&&!busy){busy=true;try{const end=state.end;await ctx.store.set('session-'+state.id,{duration:state.duration,mode:state.mode,ended:end});await persist({...state,remaining:0,end:null,complete:true});message.textContent=state.mode+' interval complete.';ctx.notify(state.mode+' interval complete');ctx.sound('complete');controls();await sessions()}catch(e){message.textContent=e.message}finally{busy=false}}
 }
 function controls(){mode.disabled=minutes.disabled=!!state.end||(state.remaining!==state.duration&&!state.complete);actions.replaceChildren();
 if(state.end)actions.append(saveButton('Pause',async()=>{await persist({...state,remaining:Math.max(1,state.end-Date.now()),end:null});controls();tick()},ctx));
 else actions.append(saveButton(state.complete?'Start new interval':state.remaining<state.duration?'Resume':'Start focus',async()=>{const duration=minutes.valueAsNumber*60000;if(!Number.isFinite(duration)||duration<60000||duration>10800000)throw Error('Choose 1–180 minutes.');const restart=state.complete||state.remaining===state.duration,r=restart?duration:state.remaining;await persist({...state,id:restart?uid():state.id,mode:mode.value,duration,remaining:r,end:Date.now()+r,complete:false});message.textContent='';controls();tick()},ctx,'lf-primary'));
 actions.append(saveButton('Reset timer',async()=>{const duration=(Number(minutes.value)||25)*60000;await persist({...defaults(),mode:mode.value,duration,remaining:duration});message.textContent='';controls();tick()},ctx));}
 function preview(){if(state.end)return;const m=minutes.valueAsNumber;if(!Number.isFinite(m)||m<1||m>180)return;state={...state,duration:m*60000,remaining:m*60000,complete:false};tick()}
 mode.onchange=()=>{minutes.value=mode.value==='Focus'?25:5;preview()};minutes.oninput=preview;controls();await tick();await sessions();const timer=setInterval(tick,400);return ()=>clearInterval(timer);
}
