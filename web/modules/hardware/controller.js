import {el,action,attachStyle,field,p,row,select} from './widgets.js';

export async function mountController(container, ctx, onAction, gameWindow=container) {
  attachStyle();
  container.classList.add('hw-controller');
  const api=(path,options={})=>ctx.api('/api/hardware'+path,{...options,signal:ctx.signal});
  const [devices,pref]=await Promise.all([
    api('/devices'),ctx.store.get('controller_calibration',{center:0,deadzone:.35})
  ]);
  let units=devices,device='',latest=0,previous=null,alive=true,busy=false,selection=0,ready=false;
  let lastFrameTime=0;
  const center=el('input',{type:'number',step:.01,min:-1,max:1,value:pref.center});
  const zone=el('input',{type:'number',step:.05,min:.1,max:.95,value:pref.deadzone});
  const sources=()=>[['','Off'],['sim','Simulated controller'],...units.filter(d=>d.mode==='physical').map(d=>[d.id,d.name+' · '+(d.online?'online':'offline')])];
  const source=select(sources());
  const sim=row(...['cast','reel','left','right'].map(key=>action(key[0].toUpperCase()+key.slice(1),()=>onAction(key),ctx.notify)));
  const status=p('Select a controller to enable input.');
  const allow=el('input',{type:'checkbox'});
  const indicator=el('label',{},allow,' Allow 180 ms catch-indicator pulses on this controller');
  const reload=action('Refresh controllers',async()=>{
    units=await api('/devices');
    const options=select(sources());
    source.replaceChildren(...options.children);
    source.value=device;
    if(source.value!==device){source.value='';await setSource();}
  },ctx.notify);
  const panel=el('div',{},row(field('Controller input',source),reload),sim,status,
    el('details',{},el('summary',{text:'Joystick calibration'}),row(field('Center (−1 to 1)',center),field('Dead zone',zone),action('Save calibration',async()=>{
      if(!center.checkValidity()||!zone.checkValidity()||!center.value||!zone.value)throw Error('Choose a valid center and dead zone.');
      await ctx.store.set('controller_calibration',{center:+center.value,deadzone:+zone.value});ctx.notify('Joystick calibration saved');
    },ctx.notify))),indicator);
  container.replaceChildren(panel);
  sim.style.display='none';indicator.hidden=true;

  function updateStatus(){
    if(!lastFrameTime||Date.now()/1000-lastFrameTime>=2){status.textContent='Waiting for fresh physical input.';return;}
    status.textContent='Last physical input · '+new Date(lastFrameTime*1000).toLocaleTimeString();
  }
  async function setSource(){
    const current=++selection,id=source.value;
    device=id;previous=null;latest=0;lastFrameTime=0;ready=false;allow.checked=false;
    sim.style.display=id==='sim'?'flex':'none';
    indicator.hidden=!units.find(d=>d.id===id)?.indicator_control;
    status.textContent=id==='sim'?'Simulated input is active.':id?'Waiting for fresh physical input.':'Controller off.';
    if(!id||id==='sim')return;
    try{
      const frames=await api('/devices/'+id+'/history?limit=1');
      if(!alive||current!==selection)return;
      if(frames.length){latest=frames[0].id;previous=frames[0].readings;lastFrameTime=frames[0].t;}
      updateStatus();
    }catch(error){if(alive&&current===selection)status.textContent=error.message;}
    finally{if(alive&&current===selection)ready=true;}
  }
  source.onchange=setSource;
  const visible=()=>!document.hidden&&!gameWindow.closest('[hidden]')&&gameWindow.getClientRects().length;
  async function poll(){
    if(!alive||busy||!ready||!visible())return;
    const id=device,current=selection;
    busy=true;
    try{
      const data=await api('/devices/'+id+'/history?limit=24&after='+latest);
      if(!alive||current!==selection||!visible())return;
      for(const frame of data){
        latest=frame.id;lastFrameTime=frame.t;
        const r=frame.readings;
        if(Date.now()/1000-frame.t<2){
          if(r.button===1&&previous?.button!==1)onAction('cast');
          if(Number.isFinite(r.encoder)&&Number.isFinite(previous?.encoder)&&r.encoder!==previous.encoder)onAction('reel');
          if(center.value&&zone.value&&center.checkValidity()&&zone.checkValidity()&&Number.isFinite(r.joystick)&&Math.abs(r.joystick-(+center.value))>+zone.value){
            onAction(r.joystick<+center.value?'left':'right');
          }
        }
        previous=r;
      }
      updateStatus();
    }catch(error){if(alive&&current===selection)status.textContent=error.message;}
    finally{busy=false;}
  }
  const timer=setInterval(poll,230);
  const destroy=()=>{alive=false;allow.checked=false;clearInterval(timer);};
  ctx.signal?.addEventListener('abort',destroy,{once:true});
  if(ctx.signal?.aborted)destroy();
  return {destroy,indicator:async()=>{
    if(!allow.checked||!alive||!ready||!visible())return;
    const current=selection;
    try{await api('/devices/'+device+'/commands',{method:'POST',body:{action:'pulse',duration_ms:180,approved:true}});}
    catch(error){if(alive&&current===selection)status.textContent=error.message;}
  }};
}
