import {fishing} from './fishing.js';
import {aquarium,companion,cafe,garden} from './living.js';
import {puzzles} from './puzzles.js';
import {session} from './world.js';
import {audio} from './sound.js';
import {el,button,sheet,canvas,row,lead,live} from './ui.js';

function arcade(app,g) {
 const surface=canvas(g.ctx.name+' canvas'),context=surface.getContext('2d'),status=live('Press Start to play.'),scoreKey='score-'+g.ctx.id;
 let points=0,seconds=25,running=false,handle=0,x=450,y=220,pointsX=620,pointsY=120,started=0,last=0;
 const race=g.ctx.id==='racing',space=g.ctx.id==='space-explorer';
 const move=(dx,dy)=>{if(!running)return;x=Math.min(865,Math.max(30,x+dx));y=Math.min(388,Math.max(35,y+dy));};
 function target(){pointsX=75+Math.random()*750;pointsY=55+Math.random()*310;}
 function scene(now){
  const c=context;
  const gradient=c.createLinearGradient(0,0,0,420);gradient.addColorStop(0,space?'#142b63':'#0b5b79');gradient.addColorStop(1,race?'#45935a':'#123654');c.fillStyle=gradient;c.fillRect(0,0,900,420);
  for(let i=0;i<34;i++){c.fillStyle=i%3?'#a1ebec88':'#ffffffae';c.beginPath();c.arc((i*137+(running?now*.022:0))%900,33+i*73%375,i%3+1,0,6.3);c.fill();}
  if(race){c.fillStyle='#426069';c.fillRect(28,85,844,270);c.strokeStyle='#d5fff3';c.setLineDash([14,12]);c.beginPath();c.moveTo(28,220);c.lineTo(872,220);c.stroke();c.setLineDash([]);}
  c.fillStyle='#f8eab0';c.beginPath();c.arc(pointsX,pointsY,14,0,6.3);c.fill();
  c.fillStyle='#78ffdf';c.beginPath();c.roundRect(x-19,y-12,38,24,7);c.fill();
  c.fillStyle='#ffffff';c.font='19px sans-serif';c.fillText(points+' collected   ·   '+Math.max(0,seconds)+' s',24,30);
 }
 async function tick(now){
  if(!running)return;
  seconds=25-Math.floor((now-started)/1000);
  if(seconds<=0){running=false;scene(now);status.textContent='Finished: '+points+' collected.';const best=await g.ctx.store.get(scoreKey,0);if(points>best)await g.ctx.store.set(scoreKey,points);return;}
  if(Math.hypot(x-pointsX,y-pointsY)<34&&now-last>180){last=now;points++;target();g.cue('leaf');}
  scene(now);handle=requestAnimationFrame(tick);
 }
 const start=()=>{if(running)return;points=0;x=450;y=220;started=performance.now();target();status.textContent='Move with arrow keys or direction controls to collect the lights.';running=true;surface.focus();handle=requestAnimationFrame(tick);};
 surface.tabIndex=0;
 surface.addEventListener('keydown',e=>{const direction={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];if(direction){e.preventDefault();move(...direction);}});
 surface.addEventListener('pointerdown',e=>{if(!running)return;const r=surface.getBoundingClientRect();x=(e.clientX-r.left)*900/r.width;y=(e.clientY-r.top)*420/r.height;});
 app.append(lead(g.ctx.name,'Collect as many lights as you can before time runs out.'),el('div',{class:'wl-scene'},surface),row(button('Start',start,'wl-main'),...Object.entries({Left:[-35,0],Up:[0,-35],Down:[0,35],Right:[35,0]}).map(([k,v])=>button(k,()=>move(...v)))),status);
 scene(0);g.ctx.store.get(scoreKey,0).then(n=>{if(!running&&n)status.textContent='Best score: '+n;});
 return ()=>{running=false;cancelAnimationFrame(handle);};
}

async function adventure(app,g){
 const chapters=[
  ['The tidal gate','A bronze compass rests beside the boathouse. The trail splits at a lantern.',[['Pick up the compass',1],['Follow the lantern',2]]],
  ['The crystal shore','The compass points across the shallows to a garden of glass.',[['Cross the shallows',3],['Follow the lantern trail',2]]],
  ['The lantern keeper','A cat offers you a key in exchange for an evening story.',[['Tell a story',3],['Return to the gate',0]]],
  ['The glass garden','The garden opens and blue lights scatter along the horizon.',[['Begin again',0]]]
 ];
 const panel=el('section',{class:'wl-panel'});app.append(lead('Adventure World','A story from the tidal coast.'),panel);
 async function draw(index){
  const [name,story,choices]=chapters[index]||chapters[0];
  panel.replaceChildren(el('h3',{},name),el('p',{},story),row(...choices.map(([label,where])=>button(label,async()=>{await g.ctx.store.set('chapter',where);await draw(where);},'wl-main'))));
 }
 await draw(await g.ctx.store.get('chapter',0));
}

const games={'paws-and-tides':fishing,aquarium,'virtual-companion':companion,'cat-cafe':cafe,'digital-garden':garden,terrarium:garden,'puzzle-world':puzzles,arcade,racing:arcade,'space-explorer':arcade,'adventure-world':adventure};

export async function mount(root,ctx){
 await sheet();
 if(ctx.signal.aborted)return;
 const app=el('div',{class:'wl'});root.replaceChildren(app);
 const saves=session(ctx);let value=await saves.get();
 const g={ctx,state:()=>value,refresh:async()=>value=await saves.get(),cue:audio(ctx),change:async fn=>{
  value=await saves.change(fn);window.dispatchEvent(new Event('aerium-wonderland-change'));return value;
 }};
 return games[ctx.id](app,g);
}
