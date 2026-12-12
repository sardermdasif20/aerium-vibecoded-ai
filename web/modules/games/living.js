import {fish,seedKinds,cropStage,tend} from './world.js';
import {tankScene,drawFish,animate,cat,ellipse,line,poly} from './art.js';
import {wardrobe} from './fishing.js';
import {el,button,select,row,grid,lead,live,badge,tabs,canvas,photo} from './ui.js';
export function aquarium(app,g){
  let s=g.state();const view=canvas('Aquarium scene with the fish you have kept'),count=badge('');
  const head=el('header',{class:'wl-header'},lead('Aquarium','A living collection from your waterside journal.'),count);
  const scene=el('div',{class:'wl-scene'},view,button('Save photo',()=>photo(view,'my-aquarium'),'wl-photo'));
  const info=live(''),section=el('div');app.append(head,scene,el('div',{class:'wl-actions'},info,button('Go fishing',()=>g.ctx.open('paws-and-tides'),'wl-main')),section);
  const status=()=>{const n=Object.values(s.aquarium).reduce((a,b)=>a+b,0);count.textContent=n+' fish in tank';
    info.textContent=n?'Swimming in your tank · '+Object.keys(s.aquarium).length+' species':'Your tank is ready. Keep a catch in Paws & Tides to add its fish.';};
  status();const stop=animate(view,(c,t)=>tankScene(c,t,s),g.ctx.signal);
  const refresh=tabs(section,{
    Habitat:p=>{const props={light:['Lagoon','Midnight','Amber'],decor:['Kelp','Coral','Rocks'],gravel:['Pearl','Basalt','Coral']};
      p.append(grid(...Object.entries(props).map(([k,vs])=>select(({light:'Lighting',decor:'Decorations',gravel:'Substrate'})[k],vs,s.tank[k],async v=>{s=await g.change(a=>a.tank[k]=v);}))));},
    Encyclopedia:p=>{p.append(el('h3',{},'Species index'),el('p',{},Object.keys(s.ledger).length+' of '+fish.length+' discovered. Select a species to read its field notes.'));
      fish.forEach(([name,rarity,where,,bio],id)=>{const fictional=bio.includes('imagined');p.append(el('details',{},el('summary',{},name+' · '+rarity),el('p',{},(fictional?'Fictional species':'Real species')+' · '+where+'. '+bio),
        el('p',{},s.ledger[id]?s.ledger[id]+' landed · best '+s.trophy[id]+' cm · '+(s.aquarium[id]||0)+' in tank':'Undiscovered.')));});}
  });
  const sync=async()=>{if(!app.isConnected||g.ctx.signal.aborted)return;s=await g.refresh();status();};
  app.addEventListener('focusin',sync);window.addEventListener('aerium-wonderland-change',sync,{signal:g.ctx.signal});
  return stop;
}
function room(c,t,s,mood,cafe=false){
  const colors=s.cat.home==='Terracotta'?['#d7a996','#e8c8a9','#875e51']:s.cat.home==='Seaside'?['#96b9bf','#b2ccca','#537c81']:['#acb8a0','#d3c9a1','#718465'];
  const wall=c.createLinearGradient(0,0,0,380);wall.addColorStop(0,colors[0]);wall.addColorStop(1,colors[1]);c.fillStyle=wall;c.fillRect(0,0,900,420);
  for(let i=0;i<30;i++)line(c,i*34,0,i*34,320,'#fff9dd20',2);
  c.fillStyle='#ab8e6e';c.fillRect(0,308,900,112);c.fillStyle=colors[2];c.fillRect(0,305,900,8);
  for(let i=0;i<7;i++)line(c,0,322+i*19,900,322+i*19,'#755c4536',1.2);
  // A finite arch frames the outdoor view; the room is entirely vector-drawn.
  c.save();c.beginPath();c.arc(278,136,84,Math.PI,0);c.lineTo(362,235);c.lineTo(194,235);c.closePath();c.strokeStyle='#e6dcc0';c.lineWidth=15;c.stroke();c.clip();c.fillStyle='#9dc8cc';c.fillRect(190,36,180,205);ellipse(c,324,103,18,18,'#fff0bd');ellipse(c,318,225,122,61,'#81a88f');ellipse(c,240,244,106,65,'#648c72');line(c,278,50,278,239,'#e1d8b8',6);line(c,189,153,368,153,'#e1d8b8',6);c.restore();
  poly(c,[[194,234],[358,234],[550,365],[382,369]],'#fbefbc3b');
  line(c,640,0,640,66,'#706c56',2);poly(c,[[610,93],[629,66],[652,66],[670,93]],'#b99856');ellipse(c,640,94,30,4,'#eacd82');
  c.fillStyle='#89765c';c.fillRect(544,168,190,7);
  for(let i=0;i<4;i++){c.fillStyle=['#7b9079','#c8ae7b','#819b9c','#ad806c'][i];c.fillRect(568+i*12,140-(i%2)*6,9,28+(i%2)*6);}
  ellipse(c,683,155,13,14,'#efe0b6');for(let i=0;i<6;i++)ellipse(c,672+i*4,136-i%3*3,4,11,'#648b71',(i-3)*.28);
  ellipse(c,442,353,152,30,'#8e7c5f55');ellipse(c,440,341,145,32,'#d7b678');ellipse(c,440,339,121,25,'#b99e72');
  cat(c,445,319,1.67,s.cat,t,mood);
  if(cafe){c.fillStyle='#aa8563';c.fillRect(619,290,137,9);line(c,632,299,626,357,'#86694f',6);line(c,742,299,750,357,'#86694f',6);
    ellipse(c,674,286,29,5,'#e9dfc2');ellipse(c,674,277,19,12,'#d5a967');line(c,665,269,670,277,'#f8d69c',3);line(c,675,267,682,275,'#f8d69c',3);}
}
export function companion(app,g){
  let s=g.state(),mood='idle',until=0;
  const title=lead(s.cat.name,'Your lakeside companion.'),label=badge(''),view=canvas('Customizable cat resting by an arched window'),message=live('Ready for a little company.');
  app.append(el('header',{class:'wl-header'},title,label),el('div',{class:'wl-scene'},view),el('div',{class:'wl-actions'},message,row(
    button('Pet cat',()=>care('pet'),'wl-main'),button('Serve meal',()=>care('meal')),button('Nap',()=>care('nap'))
  )));
  function status(){title.querySelector('h2').textContent=s.cat.name;label.textContent=s.cat.pets+' pets · '+s.cat.meals+' meals';}
  async function care(which){s=await g.change(v=>{if(which==='pet')v.cat.pets++;if(which==='meal')v.cat.meals++;});status();until=Date.now()+(which==='nap'?15000:2600);
    mood=which==='nap'?'sleeping':'happy';g.cue(which==='meal'?'meow':'purr');
    message.textContent=s.cat.name+({pet:' leans into your hand.',meal:' enjoys a bowl of food.',nap:' curls up for a nap.'})[which];}
  const section=el('div');app.append(section);tabs(section,{
    Wardrobe:p=>wardrobe(p,s,async(k,v)=>{s=await g.change(a=>a.cat[k]=v);status();message.textContent='Wardrobe saved.';}),
    Cottage:p=>p.append(grid(select('Room palette',['Willow','Terracotta','Seaside'],s.cat.home,async v=>{s=await g.change(a=>a.cat.home=v);message.textContent='Cottage updated.';})),
      row(button('Visit Cat Café',()=>g.ctx.open('cat-cafe')),button('Go fishing',()=>g.ctx.open('paws-and-tides'))))
  });status();
  return animate(view,(c,t)=>room(c,t,s,Date.now()<until?mood:'idle'),g.ctx.signal);
}
const menu=['Sage tea','Oat biscuit','Warm milk','Honey toast','Berry tart'];
const guests=['Piper','Clover','Mochi','Juniper','Olive'];
export function cafe(app,g){
  let s=g.state(),basket=[],busy=false;
  const view=canvas('The cottage café, with your cat and a table of pastries'),msg=live(''),served=badge('');
  const order=el('div',{class:'wl-item'}),tray=el('div',{class:'wl-meta'}),actions=row();
  app.append(el('header',{class:'wl-header'},lead('Cat Café','Prepare each guest’s order at the lakeside counter.'),served),
    el('div',{class:'wl-scene'},view),el('div',{class:'wl-actions'},msg),order,tray,actions);
  const recipe=()=>[menu[(s.cafe*3+1)%5],menu[(s.cafe*3+3)%5]];
  function render(){served.textContent=s.cafe+' orders served';order.textContent=guests[s.cafe%5]+' would like '+recipe().join(' and ')+'.';tray.textContent='Your tray · '+(basket.join(' + ')||'Empty');actions.replaceChildren(...menu.map(v=>button(v,()=>{if(basket.length<2){basket.push(v);render();}})),button('Clear tray',()=>{basket=[];render();}),button('Serve order',serve,'wl-main',{disabled:basket.length!==2||busy}));}
  async function serve(){if(busy)return;if([...basket].sort().join()!==recipe().sort().join()){msg.textContent='The order needs a different pair. Try another tray.';basket=[];render();return;}
    busy=true;const old=s.cafe;try{s=await g.change(a=>{if(a.cafe===old){a.cafe++;a.coins+=3;}});basket=[];msg.textContent='Order served · 3 coins earned.';g.cue('reward');}finally{busy=false;render();}}
  render();return animate(view,(c,t)=>room(c,t,s,'idle',true),g.ctx.signal);
}
function plant(c,x,y,size,kind,stage=3){
  c.save();c.translate(x,y);c.scale(size,size);
  const stem=-8-stage*8;line(c,0,0,0,stem,'#4e7451',2.4);
  for(let i=0;i<2+stage;i++){let k=i%2===0?-1:1,yy=stem*i/(2+stage);ellipse(c,k*3.5,yy-3,6,2.4,'#6d955b',k*-.6);}
  if(kind==='Marigold'||kind==='Lavender'){const col=kind==='Marigold'?'#d79e45':'#968bb1';for(let i=0;i<(kind==='Marigold'?6:4);i++){
    if(kind==='Marigold')ellipse(c,Math.sin(i)*4,stem+Math.cos(i)*4,3.8,3,col);else ellipse(c,(i%2?2:-2),stem+i*2,2.5,3.7,col);
  }}c.restore();
}
export function garden(app,g){
  const terr=g.ctx.id==='terrarium';let s=g.state(),brush=terr?'Fern':'Marigold';
  const msg=live(terr?'Select an object, then place it on a tile.':'Plant seeds in empty plots. Growth advances every 30 seconds. Watering can speed it up.');
  const board=el('div',{class:'wl-gameboard wl-gplots'}),stat=badge('');
  app.append(el('header',{class:'wl-header'},lead(terr?'Terrarium':'Digital Garden',terr?'Build a miniature planted world.':'A growing patch of the waterfront.'),stat),grid(select(terr?'Building material':'Seed variety',terr?['Fern','Mint','Marigold','Lavender','Stone','Pool','Mushroom','Clear']:seedKinds,brush,v=>brush=v)),board,msg);
  function paint(){
    board.replaceChildren();let n=0;
    for(let i=0;i<12;i++){
      const p=terr?s.terrarium[i]:s.garden[i],kind=terr?p:p?.kind,stage=terr?3:cropStage(p);if(kind)n++;
      const cv=el('canvas',{width:94,height:62,'aria-hidden':'true'}),c=cv.getContext('2d');
      ellipse(c,47,51,34,7,terr?'#a1b99a':'#b69d79');ellipse(c,47,49,32,5.5,terr?'#bbcaad':'#c8af88');
      if(kind==='Stone'){ellipse(c,45,43,13,8,'#87988e');ellipse(c,54,46,8,4,'#a8b2a1');}
      else if(kind==='Pool'){ellipse(c,45,48,21,4,'#68acab');}
      else if(kind==='Mushroom'){line(c,47,49,47,32,'#e4d7ae',4);ellipse(c,47,33,12,6,'#b17561');}
      else if(kind)plant(c,47,47,1.15,kind,stage);
      const label=kind?kind:'Empty',action=terr?'Tile '+(i+1):'Plot '+(i+1),sub=terr?'Tile '+(i+1):!kind?'Plant seed':stage===3?'Harvest':'Water · stage '+(stage+1);
      const b=button('',()=>click(i),'',{'aria-label':action+', '+label+', '+sub});b.append(cv,el('strong',{},label),el('small',{},sub));board.append(b);
    }stat.textContent=terr?n+' / 12 tiles planted':Object.values(s.garden).reduce((a,p)=>a+(p.harvests||0),0)+' harvests';
  }
  async function click(i){
    let result='';s=await g.change(a=>{
      if(terr){if(brush==='Clear')delete a.terrarium[i];else a.terrarium[i]=brush;result=brush==='Clear'?'Tile cleared.':brush+' placed.';return;}
      const before=a.garden[i],after=tend(before,brush);a.garden[i]=after;
      if(before?.kind&&!after.kind){a.coins+=3;result='Harvested '+before.kind+' · earned 3 coins.';}
      else if(!before?.kind)result='Planted '+brush+'.';else result=before===after?'The soil is still moist.':'Watered '+after.kind+'.';
    });g.cue('leaf');msg.textContent=result;paint();
  }
  paint();const timer=setInterval(()=>{if(!document.hidden&&!terr&&!app.contains(document.activeElement)&&!app.closest('[hidden]'))paint();},8000);return ()=>clearInterval(timer);
}
