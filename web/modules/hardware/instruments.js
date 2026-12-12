import {el,action,box,download,field,grid,h,p,row,select} from './widgets.js';

export function pinout(target,ctx,catalog) {
  const boards=Object.entries(catalog.boards);
  const model=select(boards.map(([id,b])=>[id,b.name])),map=el('div',{class:'hw-board'}),parts=el('ul',{class:'hw-list'});
  const search=el('input',{type:'search',placeholder:'Search components'});
  function showParts(){
    parts.replaceChildren(...catalog.components.filter(arr=>arr.join(' ').toLowerCase().includes(search.value.toLowerCase())).map(([name,type,note])=>el('li',{},el('strong',{text:name}),el('span',{class:'hw-chip',text:type}),p(note))));
  }
  function show(){
    const b=catalog.boards[model.value],detail=el('div',{class:'hw-output',role:'status'});
    const pins=row(...Object.entries(b.pins).map(([pin,info])=>{
      const btn=action(pin,()=>{pins.querySelectorAll('button').forEach(n=>n.setAttribute('aria-pressed',String(n===btn)));detail.textContent=info;},ctx.notify);
      btn.classList.add('hw-pin');btn.setAttribute('aria-pressed','false');return btn;
    }));
    detail.textContent=Object.keys(b.pins).length?'Select a pin to inspect its assignment.':'This board is managed by its adapter.';
    map.replaceChildren(h(3,b.name),p(b.caution),pins,detail,b.reference?el('a',{href:b.reference,target:'_blank',rel:'noreferrer',text:'Manufacturer documentation'}):p(b.runtime));
  }
  model.onchange=show;search.oninput=showParts;show();showParts();
  target.append(box(field('Board profile',model),map),box(h(3,'Component library'),field('Find a component',search),parts));
}

export function circuit(target,ctx){
  const circuit=select([['divider','Voltage divider'],['led','Indicator LED']]);
  const supply=el('input',{type:'number',min:0,max:12,step:.1,value:3.3});
  const first=el('input',{type:'number',min:1,max:10000000,value:1000});
  const second=el('input',{type:'number',min:1,max:10000000,value:1000});
  const drop=el('input',{type:'number',min:.5,max:5,step:.1,value:2});
  const out=el('output',{class:'hw-output'}),diagram=el('pre',{'aria-label':'Circuit topology'});
  const details=el('div',{}),inputs=row(field('Supply (V)',supply),field('Series R1 (Ω)',first),details);
  function calculate(){
    const isLed=circuit.value==='led',input=isLed?drop:second;
    if([supply, first, input].some(n=>n.value===''||!n.checkValidity())){out.textContent='Enter values within the displayed input ranges.';return;}
    const v=+supply.value,r1=+first.value,r2=+second.value,vf=+drop.value;
    if(isLed){
      const current=Math.max(0,(v-vf)/r1);
      diagram.textContent='+Vs ─── R1 ─── ▷| LED ─── GND';
      out.textContent='LED current   '+(1000*current).toFixed(2)+' mA\nResistor power   '+(1000*current*current*r1).toFixed(2)+' mW';
    }else{
      const current=v/(r1+r2);
      diagram.textContent='+Vs ─── R1 ───┬─── R2 ─── GND\n              └─── Vout';
      out.textContent='Output voltage   '+(current*r2).toFixed(3)+' V\nDivider current   '+(1000*current).toFixed(3)+' mA';
    }
  }
  function update(){details.replaceChildren(circuit.value==='led'?field('LED forward voltage (V)',drop):field('Lower R2 (Ω)',second));calculate();}
  circuit.onchange=update;inputs.oninput=calculate;update();
  target.append(box(h(3,'Low-voltage bench'),p('Calculate ideal steady-state values for a passive circuit. The model assumes an unloaded output and nominal components.'),field('Circuit',circuit),diagram,inputs,out));
}

export async function firmware(target,ctx,catalog){
  const targets=[['esp32-s3',catalog.boards['esp32-s3'].name],['uno','Arduino Uno Rev3'],['nano','Arduino classic Nano'],['pico',catalog.boards.pico.name]];
  const board=select(targets),source=el('pre',{}),instructions=el('pre',{}),configure=el('input',{type:'checkbox'}),version=el('div',{});
  let current,request=0;
  const exportSource=action('Download configured source',()=>{if(current)download(current.name,current.code,'text/plain');},ctx.notify,true);
  async function load(){
    const target=board.value,id=target==='nano'?'uno':target,tag=++request;
    current=null;source.textContent='';instructions.textContent='';version.textContent='Loading reference source';exportSource.disabled=true;
    const answer=await ctx.api('/api/hardware/firmware/'+id,{signal:ctx.signal});if(tag!==request)return;
    const enabled=configure.checked;
    let code=answer.source;
    if(enabled&&id==='uno')code=code.replace('const bool readAnalog = false','const bool readAnalog = true');
    if(enabled&&id==='pico')code=code.replace('pot = None  #','pot = ADC(26)  #');
    if(enabled&&id==='esp32-s3')code='#undef AERIUM_USE_ADC\n#define AERIUM_USE_ADC 1\n'+code;
    current={name:answer.filename,code};
    const environment=id==='uno'?target:'esp32-s3-devkitc-1';
    instructions.textContent=id==='pico'?'Install the board-specific MicroPython UF2, then save main.py with Thonny.':
      'cd firmware/'+(id==='uno'?'arduino':'esp32-s3')+'\npio run -e '+environment+'\n# After checking the board and USB port\npio run -e '+environment+' -t upload --upload-port PORT';
    version.textContent='Reference source · '+answer.filename;source.textContent=code;exportSource.disabled=false;
  }
  board.onchange=()=>load().catch(e=>{if(e.name!=='AbortError')ctx.notify(e.message);});configure.onchange=board.onchange;
  target.append(box(field('Target board',board),el('label',{},configure,' Enable the wired analog input'),version,
    exportSource,
    el('details',{},el('summary',{text:'Inspect firmware source'}),source)),
    box(h(3,'Build and install'),p('Replace the matching source file in the release tree. Compile locally before flashing. Connect a single identified target and keep its indicator circuit disconnected during flashing.'),instructions));
  await load();
}

export function robotics(target,ctx){
  let x=0,y=0,theta=0,path=[[0,0]];
  const lt=el('input',{type:'range',min:-50,max:50,value:15}),rt=el('input',{type:'range',min:-50,max:50,value:22});
  const readout=el('output',{class:'hw-output'}),canvas=el('canvas',{'aria-label':'Simulated differential drive travel path',role:'img'}),values=el('div',{});
  function draw(){
    const w=620,h=220,s=22;canvas.width=w;canvas.height=h;
    const c=canvas.getContext('2d');c.fillStyle='#153238';c.fillRect(0,0,w,h);
    c.strokeStyle='#29494d';for(let i=0;i<w;i+=s){c.beginPath();c.moveTo(i,0);c.lineTo(i,h);c.stroke();}
    for(let i=0;i<h;i+=s){c.beginPath();c.moveTo(0,i);c.lineTo(w,i);c.stroke();}
    const extent=Math.max(100,...path.map(([px,py])=>Math.max(Math.abs(px)*h/w,Math.abs(py))));
    const zoom=(h/2-14)/extent;
    const xx=u=>w/2+u*zoom, yy=v=>h/2-v*zoom;
    c.strokeStyle='#9df4bf';c.lineWidth=2;c.beginPath();path.forEach(([a,b],i)=>i?c.lineTo(xx(a),yy(b)):c.moveTo(xx(a),yy(b)));c.stroke();
    c.save();c.translate(xx(x),yy(y));c.rotate(-theta);c.fillStyle='#ecdd86';c.beginPath();c.moveTo(10,0);c.lineTo(-7,-6);c.lineTo(-7,6);c.closePath();c.fill();c.restore();
    readout.textContent='Position ('+x.toFixed(1)+', '+y.toFixed(1)+') cm   ·   Heading '+((theta*180/Math.PI)%360).toFixed(1)+'°';
    values.textContent='Left '+lt.value+' cm/s  ·  Right '+rt.value+' cm/s';
  }
  function step(){
    const v=(+lt.value+ +rt.value)/2,omega=(+rt.value- +lt.value)/16;
    for(let i=0;i<20;i++){const mid=theta+omega*.025;x+=v*Math.cos(mid)*.05;y+=v*Math.sin(mid)*.05;theta+=omega*.05;path.push([x,y]);}
    if(path.length>3000)path=path.slice(-3000);draw();
  }
  lt.oninput=rt.oninput=draw;draw();
  target.append(box(h(3,'Differential drive simulator'),p('Two ideal wheels, 16 cm apart. Step the model one second at a time to see how independent wheel speeds change the trajectory.'),canvas,values,row(field('Left wheel',lt),field('Right wheel',rt)),row(action('Advance 1 second',step,ctx.notify,true),action('Reset position',()=>{x=y=theta=0;path=[[0,0]];draw();},ctx.notify)),readout));
}
