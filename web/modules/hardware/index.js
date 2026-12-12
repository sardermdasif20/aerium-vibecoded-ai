import {el,action,attachStyle,boardArt,box,download,field,grid,h,option,p,row,select,traces} from './widgets.js';
import {pinout,circuit,firmware,robotics} from './instruments.js';

const descriptions={
  'electronics-studio':'Connect a bench instrument, inspect its signals and test a current-limited indicator.',
  'firmware-studio':'Configure and export the source for your controller.',
  'iot-centre':'Organize connected instruments by room and examine their latest readings.',
  'smart-home':'Monitor a room, set a threshold and record a change as it happens.',
  'circuit-lab':'Explore voltage, resistance and current at the workbench.',
  'pinout-explorer':'Explore the wiring assignments used by the reference firmware.',
  'serial-monitor':'Inspect decoded telemetry from an authenticated bridge.',
  'serial-plotter':'Follow a timestamped signal across the latest device frames.',
  'robotics-centre':'Experiment with independent wheel speeds in a differential drive model.',
  'hardware-diagnostics':'Inspect device identity, reachability, firmware and recorded events.',
  'physical-digital-twin':'Follow the measured state of an indicator, button and analog input.',
  'automation-studio':'Connect a sensor threshold to a local notification in the device log.'
};
const labOnly={'pinout-explorer':pinout,'circuit-lab':circuit,'firmware-studio':firmware,'robotics-centre':robotics};
const namedMetric = s => s[0].toUpperCase()+s.slice(1);

export async function mount(root,ctx) {
  attachStyle();const main=el('div',{class:'hw'}),content=el('div',{});
  main.append(el('div',{class:'hw-hero'},el('div',{},h(2,ctx.name),p(descriptions[ctx.id])),boardArt()),content);root.replaceChildren(main);
  const api=(path,method='GET',body)=>ctx.api('/api/hardware'+path,{method,body,signal:ctx.signal});
  const catalog=await api('/catalog');
  if(labOnly[ctx.id]){await labOnly[ctx.id](content,ctx,catalog);return;}
  const which=ctx.id;
  const shared=ctx.shared('hardware-bench');
  let chosen=await shared.get('device',''),all=[],dev=null,history=[],events=[],rules=[],lastEvent=null,busy=false,epoch=0,refreshId=0;
  let stopped=false;const cleanup=()=>{stopped=true;clearInterval(timer);};
  const source=el('select',{}),summary=el('span',{class:'hw-chip'}),deviceBody=el('div',{}),list=el('div',{}),setup=el('details',{}),tokenBox=el('div',{});
  const deviceName=el('input',{type:'text',required:true,maxlength:60,value:'Desk controller'});
  const roomName=el('input',{type:'text',required:true,maxlength:60,value:'Workbench'});
  const model=select(Object.entries(catalog.boards).map(([k,b])=>[k,b.name]));
  const mode=select([['simulation','Simulator · manual inputs'],['physical','Physical device · authenticated bridge']]);
  const btn=(title,fn,primary=false)=>action(title,fn,ctx.notify,primary);
  const ref = ()=>'/devices/'+encodeURIComponent(chosen);
  const nowText=t=>t?new Date(t*1000).toLocaleTimeString():'No frames received';
  const displayReadings=el('div',{class:'hw-sensors'}),canvas=el('canvas',{'aria-label':'Device sensor history',role:'img'}),plotSummary=el('div',{}),metric=select(Object.keys(catalog.metrics).map(k=>[k,namedMetric(k)]));
  const decoded=el('pre',{}),logList=el('ul',{class:'hw-list'}),details=el('dl',{}),twin=el('div',{}),ruleList=el('ul',{class:'hw-list'});
  const plotCard=box(h(3,'Signal history'),row(field('Channel',metric),btn('Export CSV',()=>{
    if(!history.length)throw Error('Collect a frame first.');
    const keys=Object.keys(catalog.metrics).filter(k=>history.some(f=>k in f.readings));
    const data=[['timestamp',...keys],...history.map(f=>[new Date(f.t*1000).toISOString(),...keys.map(k=>f.readings[k]??'')])].map(r=>r.join(',')).join('\r\n');
    download('aerium-telemetry.csv',data,'text/csv');
  })),canvas,plotSummary);
  const streamCard=box(h(3,'Decoded frames'),decoded);
  const diagnoses=box(h(3,'Connection details'),details),logCard=box(h(3,'Device log'),logList),live=box(h(3,'Latest readings'),displayReadings);
  metric.onchange=drawPlot;
  function drawPlot(){
    if(!canvas.isConnected)return;
    traces(canvas,history,metric.value);const pts=history.filter(f=>Number.isFinite(f.readings[metric.value]));
    const unit=catalog.metrics[metric.value][0];
    plotSummary.textContent=pts.length?(pts.length+' samples · '+nowText(pts[0].t)+' – '+nowText(pts.at(-1).t)+' · Latest '+pts.at(-1).readings[metric.value]+' '+unit):'No samples for this channel.';
  }
  function updateReadings(){
    if(!dev)return;
    const readings=history.at(-1)?.readings||{};
    summary.textContent=(dev.mode==='simulation'?'Simulator':'Physical')+' · '+(dev.online?'Recent frame':'Waiting for data');
    displayReadings.replaceChildren(...Object.entries(readings).map(([k,v])=>el('div',{class:'hw-reading'},el('span',{text:k}),el('b',{text:v.toLocaleString(undefined,{maximumFractionDigits:2})+' '+catalog.metrics[k][0]}))));
    if(!Object.keys(readings).length)displayReadings.append(p('Waiting for the first frame.'));
    decoded.textContent=history.length?history.slice(-15).reverse().map(f=>nowText(f.t)+'  '+JSON.stringify(f.readings)).join('\n'):'No readings have arrived.';
    const output=readings.output_interlock?'Hardware interlock active':dev.locked?'Stopped':dev.indicator_control?'Ready for approved test':'Telemetry only';
    details.replaceChildren(...Object.entries({'Device ID':dev.id,'Origin':dev.mode,'Board':catalog.boards[dev.board].name,'Firmware':dev.firmware||(dev.mode==='simulation'?'Software simulation':'Awaiting identification'),'Latest frame':nowText(dev.last_seen),'Output':output,'Room':dev.room}).flatMap(([k,v])=>[el('dt',{text:k}),el('dd',{text:v})]));
    logList.replaceChildren(...events.slice(0,20).map(e=>el('li',{},el('small',{text:nowText(e.t)+' · '}),e.note)));
    twin.replaceChildren(el('div',{class:'hw-sensors'},...['button','indicator','analog','joystick','encoder'].map(k=>el('div',{class:'hw-reading'},el('span',{text:k}),el('b',{text:k in readings?(k==='button'?(readings[k]?'Pressed':'Released'):k==='indicator'?(readings[k]?'Lit':'Off'):String(readings[k])):'No signal'})))),p('State at '+nowText(dev.last_seen)));
    drawPlot();
  }
  function showRules(){
    ruleList.replaceChildren(...rules.map(r=>el('li',{},el('strong',{text:r.label}),p(namedMetric(r.metric)+' '+r.direction+' '+r.threshold+' · '+(r.enabled?'Enabled':'Paused')),
      row(btn(r.enabled?'Pause':'Enable',async()=>{await api(ref()+'/rules/'+r.id,'PATCH',{enabled:!r.enabled});await refresh();}),
        btn('Remove',async()=>{if(confirm('Remove this threshold rule?')){await api(ref()+'/rules/'+r.id,'DELETE');await refresh();}})))));
    if(!rules.length)ruleList.append(el('li',{text:'No rules configured.'}));
  }
  function simCard(){
    const prior=history.at(-1)?.readings||{};
    const controls={};const defaults={temperature:22,humidity:55,light:450,soil:35,power:8,analog:50,encoder:0,joystick:0};
    const fields=Object.entries(defaults).map(([k,value])=>{
      const [unit,min,max]=catalog.metrics[k];
      const inp=el('input',{type:'number',step:k==='encoder'?1:'any',min,max,value:prior[k]??value,required:true});controls[k]=inp;return field(namedMetric(k)+(unit?' ('+unit+')':''),inp);
    });
    const cast=el('input',{type:'checkbox'});cast.checked=Boolean(prior.button);
    return box(h(3,'Simulated inputs'),p('Set the values for one timestamped simulation frame.'),row(...fields),row(el('label',{},cast,' Button pressed'),btn('Send simulated frame',async()=>{
      if(Object.values(controls).some(i=>!i.checkValidity()))throw Error('Check the input ranges before recording.');
      await api(ref()+'/simulate','POST',{...Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,+v.value])),button:cast.checked?1:0});
      await refresh();ctx.sound('success');
    },true)));
  }
  function actuator(){
    if(!dev.indicator_control)return box(h(3,'Indicator control'),p('This protocol adapter reports telemetry only.'));
    const send=(title,action)=>btn(title,async()=>{
      const reply=await api(ref()+'/commands','POST',{action,duration_ms:250,approved:true});
      ctx.notify((action==='pulse'?'250 ms indicator test':action==='stop'?'Stop output':'Resume output')+' · '+reply.status);
      await refresh();
    });
    return box(h(3,'Indicator control'),p('Test the reference LED for 250 ms. A stop latches until you resume. Physical commands travel on the next authenticated frame.'),
      row(send('Pulse LED','pulse'),send('Stop output','stop'),send('Resume output','unlock')));
  }
  function ruleEditor(){
    const metricIn=select(Object.keys(catalog.metrics).map(k=>[k,namedMetric(k)])),direction=select([['above','above'],['below','below']]);
    const threshold=el('input',{type:'number',step:'any',required:true,value:25}),label=el('input',{maxlength:90,required:true,value:'Bench threshold crossed'});
    return box(h(3,'Threshold workflow'),el('div',{class:'hw-flow'},
      el('div',{class:'hw-step'},el('strong',{text:'Trigger'}),field('New sample',metricIn)),
      el('div',{class:'hw-step'},el('strong',{text:'Condition'}),field('Relation',direction),field('Threshold',threshold)),
      el('div',{class:'hw-step'},el('strong',{text:'Action · log notification'}),field('Message',label))),
      p('A rule fires once when a reading crosses its threshold. A reading on the other side arms it again.'),
      btn('Enable workflow',async()=>{
        if(!label.value.trim()||!threshold.checkValidity())throw Error('Supply a threshold and a message.');
        await api(ref()+'/rules','POST',{metric:metricIn.value,direction:direction.value,threshold:+threshold.value,label:label.value});await refresh();
      },true),ruleList);
  }
  function roomPanel(){
    const name=el('input',{type:'text',maxlength:60,required:true,value:dev.room});
    return box(h(3,'Room assignment'),row(field('Room',name),btn('Move device',async()=>{if(!name.value.trim())throw Error('Enter a room name.');await api(ref(),'PATCH',{room:name.value});await refresh();})));
  }
  function fleet(){
    const rooms=[...new Set(all.map(d=>d.room))];
    list.replaceChildren(...rooms.map(room=>box(h(3,room),el('div',{class:'hw-row'},...all.filter(d=>d.room===room).map(d=>btn(d.name+' · '+(d.mode==='simulation'?'Simulator':d.online?'Online':'Offline'),()=>choose(d.id)))))));
  }
  function populate(){
    if(!dev){summary.textContent='No device selected';deviceBody.replaceChildren();return;}
    const sim=dev.mode==='simulation';
    const chooseCards={
      'serial-monitor':()=>[streamCard,sim?simCard():diagnoses],
      'serial-plotter':()=>[plotCard,sim?simCard():live],
      'hardware-diagnostics':()=>[diagnoses,logCard,actuator()],
      'automation-studio':()=>[ruleEditor(),logCard,sim?simCard():live],
      'smart-home':()=>[live,ruleEditor(),roomPanel(),sim?simCard():logCard],
      'physical-digital-twin':()=>[box(h(3,'Digital twin'),twin),actuator(),sim?simCard():diagnoses],
      'iot-centre':()=>[live,roomPanel(),diagnoses,sim?simCard():logCard],
      'electronics-studio':()=>[live,plotCard,grid(actuator(),diagnoses),sim?simCard():streamCard]
    };
    const cards=chooseCards[which];
    deviceBody.replaceChildren(...(cards?cards():[live,diagnoses]));
    const series=Object.keys(history.at(-1)?.readings||{});if(series.length&&!series.includes(metric.value))metric.value=series[0];
    updateReadings();showRules();
  }
  function sources(){
    source.replaceChildren(...(all.length?all.map(d=>option(d.id,d.name+' · '+d.room)):[option('','No devices registered')]));source.value=chosen;source.disabled=!all.length;
  }
  async function refresh(initial=false){
    const tag=epoch,id=chosen,request=++refreshId;
    const d=await api('/devices');
    if(stopped||tag!==epoch||request!==refreshId)return;
    const selected=d.find(x=>x.id===id)||null;
    if(!selected&&d.length){await choose(d[0].id);return;}
    if(!selected){all=d;dev=null;chosen='';sources();populate();if(which==='iot-centre')fleet();return;}
    const base='/devices/'+id;
    const [frames,logs,workflow]=await Promise.all([api(base+'/history?limit=160'),api(base+'/logs'),api(base+'/rules')]);
    if(stopped||tag!==epoch||request!==refreshId)return;
    const rebuildRules=JSON.stringify(workflow)!==JSON.stringify(rules);
    const rebuildSources=JSON.stringify(d.map(x=>[x.id,x.name,x.room]))!==JSON.stringify(all.map(x=>[x.id,x.name,x.room]));
    const firstFrame=!history.length&&frames.length;
    all=d;dev=selected;
    history=frames;events=logs;rules=workflow;
    if(lastEvent!==null){const fresh=logs.filter(l=>l.id>lastEvent&&l.note.startsWith('Rule ·'));if(fresh.length)ctx.notify(fresh[0].note);}
    lastEvent=logs[0]?.id||0;
    if(initial||rebuildSources)sources();
    if(initial||!deviceBody.childElementCount)populate();
    else{
      if(firstFrame&&!(metric.value in frames.at(-1).readings))metric.value=Object.keys(frames.at(-1).readings)[0];
      updateReadings();if(rebuildRules)showRules();
    }
    if(which==='iot-centre')fleet();
  }
  async function choose(id){
    epoch++;chosen=id;lastEvent=null;history=[];deviceBody.replaceChildren();summary.textContent='Loading device';
    await shared.set('device',id);await refresh(true);
  }
  async function add(type,quick=false){
    if(!quick&&(!deviceName.checkValidity()||!roomName.checkValidity()))throw Error('Enter a device and room name.');
    const result=await api('/devices','POST',{name:quick?'Bench simulator':deviceName.value,room:quick?'Workbench':roomName.value,board:quick?'esp32-s3':model.value,mode:type});
    setup.open=false;tokenBox.replaceChildren();
    if(result.token){
      const token=el('textarea',{readonly:true,rows:2,'aria-label':'Device token'});token.value=result.token;
      const commands='python firmware/host/bridge.py list\npython firmware/host/bridge.py --device '+result.device.id+' usb PORT';
      tokenBox.append(box(h(3,'Pair this device'),p('Run the bridge on the computer connected to the board and paste this token at its prompt. Save the token securely before closing this panel.'),field('Device token',token),
        el('pre',{text:commands}),btn('Hide token',()=>tokenBox.replaceChildren())));
    }
    if(quick)await api('/devices/'+result.device.id+'/simulate','POST',{});
    await choose(result.device.id);
  }
  setup.append(el('summary',{text:'Register or manage a device'}),row(field('Device name',deviceName),field('Room',roomName),field('Board',model),field('Connection',mode)),row(btn('Register device',()=>add(mode.value),true),btn('Remove selected device',async()=>{
    if(!chosen)throw Error('Select a device first.');if(!confirm('Remove this device, revoke its token and erase its telemetry and rules?'))return;
    await api(ref(),'DELETE');tokenBox.replaceChildren();await choose('');
  })));
  const toolbar=el('div',{class:'hw-toolbar'},field('Active device',source),summary,btn('Create simulator',()=>add('simulation',true)));
  source.onchange=()=>choose(source.value).catch(e=>ctx.notify(e.message));
  content.append(toolbar,setup,tokenBox);if(which==='iot-centre')content.append(list);content.append(deviceBody);
  const timer=setInterval(async()=>{if(stopped||busy||document.hidden||!root.getClientRects().length)return;busy=true;try{await refresh();}catch(e){if(!stopped)summary.textContent='Gateway unavailable';}finally{busy=false;}},2500);
  ctx.signal.addEventListener('abort',cleanup,{once:true});
  await refresh(true);return cleanup;
}
