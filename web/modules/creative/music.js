import {frame,el,field,btn,slider,select,file,download,wav,audioCtx,clamp} from './ui.js';
import {rand} from './art.js';

export function tone(ac,out,freq,when,duration=.5,wave='sine',amp=.17,endFreq=null){
  const osc=ac.createOscillator(),gain=ac.createGain();osc.type=wave;osc.frequency.setValueAtTime(freq,when);
  if(endFreq)osc.frequency.exponentialRampToValueAtTime(Math.max(10,endFreq),when+duration);
  gain.gain.setValueAtTime(.0001,when);gain.gain.exponentialRampToValueAtTime(Math.max(.001,amp),when+.012);gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
  osc.connect(gain);gain.connect(out);osc.start(when);osc.stop(when+duration+.01);osc.onended=()=>{osc.disconnect();gain.disconnect()};return osc;
}
function noise(ac,seconds,seed,kind='white'){
  const b=ac.createBuffer(1,Math.ceil(ac.sampleRate*seconds),ac.sampleRate),d=b.getChannelData(0),r=rand(seed);let last=0;
  for(let i=0;i<d.length;i++){const w=r()*2-1;last=(last+.025*w)/1.025;d[i]=kind==='brown'?last*6:w}
  return b
}
function hit(ac,out,track,t,noiseBuffer,root,step){
  if(track===0){tone(ac,out,150,t,.2,'sine',.64,43);return}
  if(track<3){
    const src=ac.createBufferSource(),bp=ac.createBiquadFilter(),env=ac.createGain(),d=track===1?.13:.045;
    src.buffer=noiseBuffer;bp.type=track===1?'bandpass':'highpass';bp.frequency.value=track===1?1500:6800;
    env.gain.setValueAtTime(track===1?.34:.12,t);env.gain.exponentialRampToValueAtTime(.0001,t+d);src.connect(bp).connect(env).connect(out);src.start(t);src.stop(t+d);src.onended=()=>{src.disconnect();bp.disconnect();env.disconnect()};return;
  }
  const freq=root*Math.pow(2,([0,3,7,10][Math.floor(step/4)]||0)/12);tone(ac,out,track===3?freq:freq*4,t,track===3?.24:.42,track===3?'triangle':'sine',track===3?.36:.19)
}
export const tracks=['Kick','Snare','Hat','Bass','Bell'];
export const defaultPattern=()=>['1000000010000000','0000100000001000','1010101010101010','1000001010000000','0001000000100100'].map(s=>[...s].map(x=>x==='1'));
function keyboard(onNote){
  const box=el('div',{class:'cr-keys',role:'group',aria:'Piano keyboard'});
  const semitones=[0,2,4,5,7,9,11,12],keys=['A','S','D','F','G','H','J','K'];let buttons=new Map();
  function key(n,t,isBlack,left){
    const b=el('button',{type:'button',class:isBlack?'cr-black':'cr-white',aria:t+' key'},t);if(isBlack)b.style.left=left+'%';
    const play=()=>{onNote(n);b.classList.add('cr-active-key');setTimeout(()=>b.classList.remove('cr-active-key'),170)};
    b.onclick=play;buttons.set(t.toLowerCase(),play);box.append(b)
  }
  keys.forEach((s,i)=>key(semitones[i],s,false));[[1,'W',1],[3,'E',2],[6,'T',4],[8,'Y',5],[10,'U',6]].forEach(([n,k,p])=>key(n,k,true,p*12.5));
  box.tabIndex=0;box.onkeydown=e=>{if(!e.repeat&&buttons.has(e.key.toLowerCase())){e.preventDefault();buttons.get(e.key.toLowerCase())()}};return box
}
async function instrument(root,ctx){
  const seq=ctx.id==='music-laboratory',ui=frame(root,ctx,seq?'Compose a two-bar phrase on the 16-step sequencer.':'Play the keys or focus the keyboard and use A–K and W E T Y U.');
  const saved=await ctx.store.get('song',{});let pattern=(Array.isArray(saved.pattern)&&saved.pattern.length===5&&saved.pattern.every(r=>Array.isArray(r)&&r.length===16))?saved.pattern:defaultPattern();
  let bpm=clamp(saved.bpm||96,45,200),wave=['sine','triangle','sawtooth','square'].includes(saved.wave)?saved.wave:'triangle',oct=clamp(saved.oct||4,2,6),volume=clamp(saved.volume??32,0,100);
  let ac,out,nb,timer=null,next=0,step=0,running=false,disposed=false,events=[],recording=false,origin=0,cycle=0,looping=false;
  const keys=()=>261.6256*2**(oct-4);
  function engine(){if(!ac){ac=audioCtx();out=ac.createGain();out.gain.value=volume/100*.65;out.connect(ac.destination);nb=noise(ac,.4,82)}return ac.resume()}
  async function note(n){try{await engine();if(disposed)return;tone(ac,out,keys()*2**(n/12),ac.currentTime,.65,wave,.3);if(recording){events.push({n,t:performance.now()/1000-origin,wave,base:keys()});ui.say(events.length+' notes recorded.')}}catch(e){ui.say(e.message)}}
  const board=el('div',{class:'cr-seq'}),cells=[];
  function render(){board.replaceChildren();cells.length=0;tracks.forEach((t,r)=>{const row=el('div',{class:'cr-seqrow'},el('span',{},t));cells.push([]);pattern[r].forEach((enabled,i)=>{const b=btn('',()=>{pattern[r][i]=!pattern[r][i];b.setAttribute('aria-pressed',String(pattern[r][i]))});b.setAttribute('aria-label',t+' step '+(i+1));b.setAttribute('aria-pressed',String(enabled));row.append(b);cells[r].push(b)});board.append(row)})}
  const play=btn('Play pattern',async()=>{if(running){stop();return}try{await engine();if(disposed)return;running=true;step=0;next=ac.currentTime+.04;play.textContent='Stop pattern';scheduler();timer=setInterval(scheduler,25)}catch(e){ui.say(e.message)}},true);
  function scheduler(){while(next<ac.currentTime+.1){const thisStep=step;pattern.forEach((r,k)=>{if(r[step])hit(ac,out,k,next,nb,keys()/2,step)});
    const id=cycle;setTimeout(()=>{if(!running||disposed||id!==cycle)return;for(const row of cells)row.forEach((b,i)=>b.classList.toggle('cr-beat',i===thisStep))},Math.max(0,(next-ac.currentTime)*1000));step=(step+1)%16;next+=60/bpm/4}}
  function stop(){running=false;cycle++;clearInterval(timer);play.textContent='Play pattern';cells.flat().forEach(b=>b.classList.remove('cr-beat'))}
  const rec=btn('Record phrase',()=>{if(!recording){events=[];origin=performance.now()/1000;recording=true;rec.textContent='Finish phrase';ui.say('Recording keyboard notes.')}else{recording=false;rec.textContent='Record phrase';ui.say(events.length+' notes ready to export.')}});
  const exportSong=btn(seq?'Export pattern WAV':'Export phrase WAV',async()=>{
    if(!seq&&!events.length){ui.say('Record a keyboard phrase first.');return}
    const duration=seq?16*60/bpm/4+.55:events[events.length-1].t+.75;if(duration>300){ui.say('Record a phrase shorter than five minutes.');return}
    try{const off=new OfflineAudioContext(1,Math.ceil(duration*44100),44100),mix=off.createGain();mix.gain.value=volume/100*.65;mix.connect(off.destination);
      if(seq){const buf=noise(off,.4,82);for(let i=0;i<16;i++)pattern.forEach((r,k)=>{if(r[i])hit(off,mix,k,i*60/bpm/4,buf,keys()/2,i)})}
      else events.forEach(e=>tone(off,mix,e.base*2**(e.n/12),e.t,.65,e.wave,.3));
      download(wav(await off.startRendering()),seq?'aerium-pattern.wav':'aerium-phrase.wav');ui.say('Rendered PCM WAV at 44.1 kHz.')
    }catch(e){ui.say(e.message)}
  });
  if(seq){render();ui.main.append(board);ui.actions.append(play)}else ui.actions.append(rec);
  const piano=keyboard(note);ui.main.append(piano);ui.side.append(slider('Volume',0,100,volume,v=>{volume=v;if(out)out.gain.setTargetAtTime(v/100*.65,ac.currentTime,.03)}),
    field('Oscillator',select(['sine','triangle','sawtooth','square'],wave,v=>wave=v,'Oscillator')),slider('Octave',2,6,oct,v=>oct=v));
  if(seq)ui.side.append(slider('Tempo (BPM)',45,200,bpm,v=>bpm=v),btn('Clear steps',()=>{pattern=pattern.map(r=>r.map(()=>false));render()}),btn('Restore groove',()=>{pattern=defaultPattern();render()}));
  ui.actions.append(exportSong,btn('Save instrument',async()=>{await ctx.store.set('song',{bpm,wave,oct,volume,pattern});ui.say('Instrument settings saved.')}));
  return ()=>{disposed=true;stop();ac?.close().catch(()=>{})}
}
export const layerNames=['Rain','Ocean','Wind','Forest','Birds','River','Waterfall','Underwater','Fireplace','Synth','Melody'];
const presets={
 'Coastal morning':[0,53,24,0,17,0,0,0,0,8,0],
 'Forest rain':[48,0,15,32,12,17,0,0,0,0,0],
 'Deep focus':[0,0,10,0,0,0,0,28,0,28,8],
 'Fireside':[15,0,0,0,0,0,0,0,55,12,15],
 'Water garden':[0,0,9,8,12,40,28,0,0,6,0]
};
async function atmosphere(root,ctx){
  const ui=frame(root,ctx,'Choose a mix, then press Play soundscape. Audio starts muted until you play.');
  const saved=await ctx.store.get('mix',{});let levels=Array.isArray(saved.levels)&&saved.levels.length===11?saved.levels.map(v=>clamp(v,0,100)):presets['Coastal morning'].slice();
  let master=clamp(saved.master??32,0,100),bass=clamp(saved.bass??0,-12,12),spread=clamp(saved.spread??35,0,100),sleep=0,remaining=0,ac,mainGain,eq,analyser,nodes=[],pans=[],sources=[],timer,raf,ended=false,playing=false,customUrl=null,tickIndex=0;
  const mixer=el('div',{class:'cr-mixer'}),scope=el('canvas',{width:720,height:80,class:'cr-meter',aria:'Live audio waveform'}),g=scope.getContext('2d'),count=el('span',{class:'cr-time'});
  function meter(){const w=scope.width,h=scope.height;g.fillStyle='#15353c';g.fillRect(0,0,w,h);g.strokeStyle='#8de4c8';g.lineWidth=2;g.beginPath();const d=new Uint8Array(512);if(analyser)analyser.getByteTimeDomainData(d);else d.fill(128);
    d.forEach((v,i)=>{const x=i/(d.length-1)*w,y=h*.5+(v-128)/128*h*1.5;i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke();if(playing)raf=requestAnimationFrame(meter)}
  function setGain(i){if(ac&&nodes[i])nodes[i].gain.setTargetAtTime(levels[i]/100*.25,ac.currentTime,.16)}
  function draw(){mixer.replaceChildren(...layerNames.map((name,i)=>slider(name,0,100,levels[i],v=>{levels[i]=v;setGain(i)})))}
  function setup(){
    ac=audioCtx();mainGain=ac.createGain();mainGain.gain.value=0;eq=ac.createBiquadFilter();eq.type='lowshelf';eq.frequency.value=450;eq.gain.value=bass;
    analyser=ac.createAnalyser();analyser.fftSize=1024;eq.connect(mainGain).connect(analyser).connect(ac.destination);
    const filters=['highpass','lowpass','bandpass','bandpass','highpass','bandpass','highpass','lowpass','lowpass','lowpass','lowpass'],freq=[3100,440,700,1100,2400,1600,790,135,800,550,1200];
    layerNames.forEach((name,i)=>{const gain=ac.createGain(),pan=ac.createStereoPanner(),fil=ac.createBiquadFilter();
      gain.gain.value=levels[i]/100*.25;pan.pan.value=(i%2?.6:-.6)*spread/100;fil.type=filters[i];fil.frequency.value=freq[i];fil.Q.value=.55;
      fil.connect(gain).connect(pan).connect(eq);nodes[i]=gain;pans[i]=pan;
      if([4,8,10].includes(i))return;
      if(i===9){[130.81,196,246.94].forEach(f=>{const o=ac.createOscillator(),v=ac.createGain();o.frequency.value=f;v.gain.value=.18;o.connect(v).connect(fil);o.start();sources.push(o)});return}
      const src=ac.createBufferSource();src.buffer=noise(ac,3.8,100+i,[1,2,3,7].includes(i)?'brown':'white');src.loop=true;
      const amp=ac.createGain();amp.gain.value=.62;src.connect(amp).connect(fil);src.start();sources.push(src);
      const lfo=ac.createOscillator(),depth=ac.createGain();lfo.frequency.value=[.21,.085,.15,.043,0,.4,.32,.11][i];depth.gain.value=i===1?.57:.25;lfo.connect(depth).connect(amp.gain);lfo.start();sources.push(lfo)
    });
  }
  function tick(){if(!ac||!playing)return;const t=ac.currentTime+.02;tickIndex++;
    if(levels[4]&&tickIndex%4===0){tone(ac,nodes[4],2100,t,.14,'sine',.33,3000);tone(ac,nodes[4],2450,t+.21,.13,'sine',.24,1990)}
    if(levels[8]){tone(ac,nodes[8],85+Math.random()*65,t,.09,'triangle',.3,36);if(Math.random()<.6)tone(ac,nodes[8],1300,t+.2,.025,'triangle',.2,300)}
    if(levels[10]&&tickIndex%3===0){const notes=[261.63,329.63,392,293.66,349.23,440,392,329.63];tone(ac,nodes[10],notes[Math.floor(tickIndex/3)%8],t,1.3,'sine',.42)}
    if(remaining){const sec=Math.ceil((remaining-Date.now())/1000);count.textContent=sec>0?'Sleep in '+Math.ceil(sec/60)+' min':'';if(sec<=0)stop()}
  }
  function stop(){if(!playing)return;playing=false;remaining=0;count.textContent='';play.textContent='Play soundscape';clearInterval(timer);cancelAnimationFrame(raf);mainGain.gain.setTargetAtTime(0,ac.currentTime,.08);const current=ac;setTimeout(()=>{if(!playing&&!ended&&current===ac)ac.suspend().catch(()=>{})},350);ui.say('Soundscape paused.');meter()}
  const play=btn('Play soundscape',async()=>{if(playing){stop();return}try{if(!ac)setup();await ac.resume();if(ended)return;playing=true;mainGain.gain.setTargetAtTime(master/100,ac.currentTime,.2);remaining=sleep?Date.now()+sleep*60000:0;play.textContent='Pause soundscape';timer=setInterval(tick,420);tick();meter();ui.say('Mix playing through Web Audio.')}catch(e){ui.say(e.message)}},true);
  let custom=el('audio',{controls:true,preload:'none'});custom.volume=master/100;
  const preset=select(Object.keys(presets),'Coastal morning',v=>{levels=presets[v].slice();draw();levels.forEach((_,i)=>setGain(i))},'Atmosphere preset');
  ui.main.append(scope,mixer,count);ui.side.append(field('Preset',preset),slider('Master volume',0,100,master,v=>{master=v;custom.volume=v/100;if(playing)mainGain.gain.setTargetAtTime(v/100,ac.currentTime,.12)}),
    slider('Low shelf (dB)',-12,12,bass,v=>{bass=v;if(eq)eq.gain.setTargetAtTime(v,ac.currentTime,.1)}),slider('Stereo spread',0,100,spread,v=>{spread=v;pans.forEach((p,i)=>p.pan.setTargetAtTime((i%2?.6:-.6)*v/100,ac.currentTime,.1))}),
    slider('Sleep timer (minutes)',0,90,0,v=>{sleep=v;if(playing)remaining=v?Date.now()+v*60000:0;if(!v)count.textContent=''}),
    file('Local music layer','audio/*',f=>{if(customUrl)URL.revokeObjectURL(customUrl);customUrl=URL.createObjectURL(f);custom.src=customUrl;ui.say('Local track loaded. Use its player to start playback.')}),custom);
  ui.actions.append(play,btn('Save mix',async()=>{await ctx.store.set('mix',{levels,master,bass,spread});ui.say('Sound profile saved.')}),btn('Quiet',()=>{stop();custom.pause()}));draw();meter();
  return ()=>{ended=true;playing=false;clearInterval(timer);cancelAnimationFrame(raf);custom.pause();if(customUrl)URL.revokeObjectURL(customUrl);for(const n of sources)try{n.stop()}catch{}ac?.close().catch(()=>{})}
}
export async function mount(root,ctx){return ctx.id==='atmosphere-studio'?atmosphere(root,ctx):instrument(root,ctx)}
