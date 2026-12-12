import {waters,fish,baits,level,achievements,pickCatch,land,settle,upgrade,rodCost} from './world.js';
import {shore,animate} from './art.js';
import {el,button,select,row,grid,lead,live,badge,tabs,canvas,photo} from './ui.js';
export function wardrobe(panel,state,update){
  const c=state.cat,n=el('input',{type:'text',value:c.name,maxLength:32,'aria-label':'Cat name'});
  const name=el('label',{class:'wl-field'},el('span',{},'Cat name'),n);
  n.addEventListener('change',()=>update('name',n.value.trim().slice(0,32)||'Miso'));
  const opts={breed:['Tabby','Calico','Fold'],color:['Ginger','Snow','Midnight','Honey','Smoke'],hat:['Straw','Beanie','None'],scarf:['Teal','Coral','Saffron','None'],face:['Content','Drowsy']};
  panel.append(grid(name,...Object.entries(opts).map(([k,vs])=>select(k==='color'?'Fur color':k[0].toUpperCase()+k.slice(1),vs,c[k],v=>update(k,v)))));
}
export function fishing(app,g){
  const {ctx,state,change,cue}=g;
  let s=state(),phase=s.pending?'caught':'idle',seconds=0,progress=0,tension=0,fishData=null,pos=0,moved=0,busy=false;
  let hardware,hwDestroy,hwToken=0,panelName='',cancelled=false;
  const title=lead('Paws & Tides','Your fishing journal, from the dock to the deep.');
  const levelTag=badge(''),coinTag=badge('');
  const head=el('header',{class:'wl-header'},title,el('div',{class:'wl-headmeta'},levelTag,coinTag));
  const view=canvas('A cat fishing on a wooden dock at Sunny Green Lake'),hud=el('span',{class:'wl-hud'});
  const scene=el('div',{class:'wl-scene'},view,hud,button('Save photo',()=>photo(view,'paws-and-tides'),'wl-photo'));
  const message=live(''),bar=row(),actions=el('div',{class:'wl-actions'},message,bar);
  const section=el('div');app.append(head,scene,actions,section);
  const say=t=>{message.textContent=t;};
  function stats(){s=state();hud.textContent=waters[s.location][0];view.setAttribute('aria-label',s.cat.name+' fishing at '+waters[s.location][0]);levelTag.textContent='Level '+level(s)+' · '+s.xp+' XP';coinTag.textContent=s.coins+' coins';}
  function hint(){return {idle:'Choose your spot, then cast a line.',cast:'The line arcs out over the water.',waiting:'Watch the float for a bite…',bite:'A bite! Hook the fish.',reel:'Reel in the line.',caught:s.pending?fish[s.pending.id][0]+' · '+s.pending.cm+' cm · +'+s.pending.coins+' coins':''}[phase];}
  function controls(){
    stats();say(hint());bar.replaceChildren();
    if(phase==='caught'){
      for(const [text,keep] of [['Keep in aquarium',true],['Release fish',false]])bar.append(button(text,()=>finish(keep),keep?'wl-main':''));
    }else{
      const names={idle:'Cast line',cast:'Casting…',waiting:'Waiting for bite…',bite:'Hook fish',reel:'Reel in'};
      bar.append(button(names[phase],()=>input('main'),'wl-main',{disabled:busy||['waiting','cast'].includes(phase)}));
      if(phase==='reel'){
        const meter=el('progress',{value:progress,max:100,class:'wl-meter','aria-label':'Reeling progress'});
        bar.prepend(meter);if(!s.relaxed)bar.append(el('small',{class:'wl-tension'},'Tension '+Math.round(tension)+'%'));
      }
      if(['waiting','bite','reel'].includes(phase))bar.append(button('Retract',()=>{phase='idle';controls();}));
    }
  }
  async function finish(keep){if(busy)return;busy=true;try{
    await change(v=>settle(v,keep));phase='idle';controls();redraw();say(keep?'Added to your aquarium.':'Released back into the water.');
  }finally{busy=false;}}
  async function input(type){
    if(ctx.signal.aborted||cancelled||busy)return;
    if(type==='left'||type==='right'){pos=Math.max(-1.3,Math.min(1.05,pos+(type==='left'?-.21:.21)));moved=performance.now();return;}
    if(type==='cast'&&phase==='reel'||type==='reel'&&!['reel','bite'].includes(phase))return;
    if(phase==='idle'){
      s=await g.refresh();if(s.pending){phase='caught';controls();return;}
      phase='cast';seconds=.52;fishData=pickCatch(s);progress=0;tension=0;cue('cast');controls();
    }else if(phase==='bite'){
      phase='reel';seconds=12;progress=0;tension=0;cue('reel');controls();
    }else if(phase==='reel'){
      tension+=s.relaxed?0:26;
      if(tension>=100){phase='idle';controls();say('The line snapped. Give it slack between turns.');return;}
      progress=Math.min(100,progress+22+s.rod*4);cue('reel');
      if(progress>=100){
        busy=true;
        try{await change(v=>land(v,fishData));s=state();phase=s.pending?'caught':'idle';cue('reward');controls();redraw();
          hardware?.indicator?.(fish[s.pending?.id||0][1].toLowerCase());}
        finally{busy=false;}
      }else controls();
    }
  }
  let last=performance.now(),wasPressed=false;
  function tick(){
    const now=performance.now(),dt=Math.min(.2,(now-last)/1000);last=now;
    if(document.hidden||app.closest('[hidden]')||busy)return;
    const active=app.contains(document.activeElement);
    if(active && navigator.getGamepads){
      const pad=[...navigator.getGamepads()].find(Boolean);const hit=!!pad?.buttons?.[0]?.pressed;
      if(hit&&!wasPressed)input('main');wasPressed=hit;
      if(pad&&Math.abs(pad.axes[0])>.3)pos=Math.max(-1.3,Math.min(1.05,pos+pad.axes[0]*dt));
    }
    seconds-=dt;
    if(phase==='cast'&&seconds<=0){phase='waiting';seconds=1.6+Math.random()*1.8;controls();}
    else if(phase==='waiting'&&seconds<=0){phase='bite';seconds=3.8;cue('bite');controls();}
    else if(phase==='bite'&&!s.relaxed&&seconds<=0){phase='idle';controls();say('The fish swam on. Cast again when ready.');}
    else if(phase==='reel'&&!s.relaxed){tension=Math.max(0,tension-dt*43);const info=bar.querySelector('.wl-tension');if(info)info.textContent='Tension '+Math.round(tension)+'%';}
  }
  app.tabIndex=0;
  app.addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea')||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.code==='KeyF'||e.code==='KeyR'||e.code==='ArrowLeft'||e.code==='ArrowRight'){
      e.preventDefault();if(!e.repeat||e.code.startsWith('Arrow'))input(({KeyF:'cast',KeyR:'reel',ArrowLeft:'left',ArrowRight:'right'})[e.code]);
    }});
  const stop=animate(view,(c,t)=>{
    let bx=520+pos*56,by=266;
    if(phase==='cast'){const u=Math.max(0,1-seconds/.52);bx=308+pos*56+212*u;by=180+86*u-Math.sin(u*Math.PI)*80;}
    if(phase==='reel'){bx-=progress*1.6;by+=progress*.15;}
    shore(c,t,s,{phase:phase==='caught'?'idle':phase,pos,bx,by,fish:fishData?.id,mood:phase==='caught'?'happy':performance.now()-moved<300?'walking':'idle'});
  },ctx.signal);
  const timer=setInterval(tick,80);
  const sections={
    Waters:p=>{p.append(grid(select('Fishing location',waters.map(w=>w[0]),waters[s.location][0],async v=>{
      if(phase!=='idle'&&phase!=='caught'){say('Retract the line before moving.');redraw();return;}
      await change(a=>a.location=waters.findIndex(w=>w[0]===v));stats();say('Arrived at '+v+'.');
    }),select('Fishing mode',['Relaxed','Challenge'],s.relaxed?'Relaxed':'Challenge',async v=>{await change(a=>a.relaxed=v==='Relaxed');stats();say(s.relaxed?'The fish will wait for you.':'Hook quickly and pause between reels.');})),
    el('p',{class:'wl-meta'},'Fish from ten waters. Catch, keep or release at your own pace. The fish wait indefinitely in Relaxed mode.'));},
    Tackle:p=>{const rod=button(s.rod>=5?'Rod fully upgraded':'Upgrade rod · '+rodCost(s)+' coins',async()=>{await change(upgrade);stats();redraw();},'',{disabled:s.coins<rodCost(s)||s.rod>=5});
      p.append(grid(select('Bait',baits,baits[s.bait],async v=>{await change(a=>a.bait=baits.indexOf(v));stats();}),el('div',{class:'wl-item'},el('strong',{},'Rod level '+s.rod),el('p',{},'Upgrades increase reel speed and rare catches.'))),row(rod,button(s.boat?'Return to dock':s.ownsBoat?'Board skiff':'Buy skiff · 30 coins',async()=>{await change(a=>{if(a.ownsBoat)a.boat=!a.boat;else if(a.coins>=30){a.coins-=30;a.ownsBoat=true;a.boat=true;}});stats();redraw();},'',{disabled:phase!=='idle'||(!s.ownsBoat&&s.coins<30)})));},
    Wardrobe:p=>wardrobe(p,s,async(k,v)=>{await change(a=>a.cat[k]=v);stats();say('Wardrobe saved.');}),
    Journal:p=>{p.append(el('h3',{},'Field journal'),el('p',{},Object.keys(s.ledger).length+' of '+fish.length+' species discovered · '+s.total+' landed · '+s.released+' released.'),
      row(button('Visit aquarium',()=>ctx.open('aquarium')),button('Meet '+s.cat.name,()=>ctx.open('virtual-companion'))));
      p.append(el('h3',{class:'wl-gallery'},'Milestones'),el('ul',{class:'wl-list'},...achievements(s).map(([name,ok,goal])=>el('li',{},el('strong',{},name), ' · '+(ok?'Earned':goal)))));
    },
    Controls:async p=>{p.append(el('p',{},'F casts or hooks. R reels. Arrow keys move along the dock. A connected gamepad uses its first button and horizontal stick. Touch controls are below.'),
      row(button('Move left',()=>input('left')),button('Move right',()=>input('right'))));
      const slot=el('div',{class:'wl-meta'});p.append(slot);const token=hwToken;
      try{const {mountController}=await import('../hardware/controller.js');if(token!==hwToken||!p.isConnected||ctx.signal.aborted)return;
        hardware=await mountController(slot,ctx,a=>input(a));if(token!==hwToken||ctx.signal.aborted){hardware?.destroy?.();return;}hwDestroy=()=>hardware?.destroy?.();
      }catch{if(token===hwToken)slot.textContent='The optional hardware controller module is unavailable.';}
    }
  };
  const views=Object.fromEntries(Object.entries(sections).map(([key,fn])=>[key,p=>{hwToken++;hwDestroy?.();hwDestroy=null;panelName=key;fn(p);}]));
  const redraw=tabs(section,views);controls();
  return ()=>{cancelled=true;clearInterval(timer);stop();hwToken++;hwDestroy?.();};
}
