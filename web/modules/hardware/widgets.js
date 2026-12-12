import {el, download} from '../../core/ui.js';
export {el, download};
export const h = (level, text) => el('h'+level,{text});
export const p = text => el('p',{text});
export const box = (...children) => el('section',{class:'hw-card'},...children);
export const row = (...children) => el('div',{class:'hw-row'},...children);
export const grid = (...children) => el('div',{class:'hw-grid'},...children);
export const field = (label, input) => el('label',{class:'hw-field'},el('span',{text:label}),input);
export const option = (value,text) => el('option',{value,text});
export const select = entries => el('select',{},...entries.map(([value,text])=>option(value,text)));
export function action(label,fn,notice,primary=false) {
  const b = el('button',{type:'button',class:primary?'hw-primary':'',text:label});
  b.addEventListener('click',async ()=>{
    b.disabled=true;
    try{await fn();}catch(e){if(e.name!=='AbortError')notice(e.message||String(e));}
    finally{b.disabled=false;}
  });
  return b;
}
export function attachStyle() {
  if(!document.getElementById('hardware-style')) document.head.append(el('link',{id:'hardware-style',rel:'stylesheet',href:'/modules/hardware/workbench.css'}));
}
export function traces(canvas,history,metric) {
  const width=Math.max(280,canvas.clientWidth||620),height=164;
  const scale=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  const c=canvas.getContext('2d');c.scale(scale,scale);
  c.fillStyle='#102b33';c.fillRect(0,0,width,height);
  c.strokeStyle='#224249';c.lineWidth=1;
  for(let x=0;x<width;x+=24){c.beginPath();c.moveTo(x,0);c.lineTo(x,height);c.stroke();}
  for(let y=0;y<height;y+=22){c.beginPath();c.moveTo(0,y);c.lineTo(width,y);c.stroke();}
  const points=history.filter(f=>Number.isFinite(f.readings[metric]));
  c.fillStyle='#d5f5e9';c.font='12px monospace';
  if(!points.length){c.fillText('Awaiting '+metric+' frames',16,32);return;}
  const values=points.map(f=>f.readings[metric]),lo=Math.min(...values),hi=Math.max(...values);
  const span=hi-lo||Math.max(Math.abs(hi)*.02,1);
  const x = t=>16+(width-32)*(t-points[0].t)/(points.at(-1).t-points[0].t||1);
  const y = v=>hi===lo?height/2:height-27-(height-55)*(v-lo)/span;
  c.strokeStyle='#88fac3';c.lineWidth=2;c.beginPath();
  points.forEach((f,i)=>i?c.lineTo(x(f.t),y(f.readings[metric])):c.moveTo(x(f.t),y(f.readings[metric])));
  c.stroke();const end=points.at(-1);c.beginPath();c.arc(x(end.t),y(end.readings[metric]),3,0,Math.PI*2);c.fill();
  c.fillText(hi.toLocaleString()+' max',12,16);c.fillText(lo.toLocaleString()+' min',12,height-8);
}
export function boardArt(label='S3') {
  const contacts = el('span',{class:'hw-contacts'});
  return el('div',{class:'hw-pcb','aria-hidden':'true'},contacts,el('span',{class:'hw-antenna'}),el('b',{text:label}),el('span',{class:'hw-cpu'}),el('i'),el('em'));
}
