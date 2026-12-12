import {frame,el,field,btn,slider,select,file,download,wav,audioCtx,clamp,formatTime,renderPNG,restrictedImage,transcribeRange} from './ui.js';

async function server(path,body,signal,type='application/json'){
  const r=await fetch('/api/creative/'+path,{method:'POST',headers:{'X-Aerium-Request':'workspace','Content-Type':type},body:type==='application/json'?JSON.stringify(body):body,signal});
  const result=await r.json();if(!r.ok)throw Error(typeof result.detail==='string'?result.detail:'The engine rejected this request.');return result
}
function micTrackGuard(stream,live){if(!live()){stream.getTracks().forEach(x=>x.stop());throw Error('Studio closed.')}return stream}
function recorder(ui,onBlob){
  let rec,stream,busy=false,closed=false,limit;
  const control=btn('Record microphone',async()=>{
    if(busy)return;if(rec?.state==='recording'){rec.stop();return}
    if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder){ui.say('Microphone recording requires a supported browser on localhost or HTTPS.');return}
    busy=true;control.disabled=true;
    try{
      stream=micTrackGuard(await navigator.mediaDevices.getUserMedia({audio:true}),()=>!closed);const chunks=[];rec=new MediaRecorder(stream);
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onstop=()=>{clearTimeout(limit);stream.getTracks().forEach(t=>t.stop());control.textContent='Record microphone';if(!closed)onBlob(new Blob(chunks,{type:rec.mimeType}))};
      rec.onerror=()=>{ui.say('Recording failed.');stream.getTracks().forEach(t=>t.stop())};rec.start(500);control.textContent='Stop recording';ui.say('Recording from microphone. Stops after five minutes.');limit=setTimeout(()=>{if(rec.state==='recording')rec.stop()},300000)
    }catch(e){if(!closed)ui.say(e.message)}finally{busy=false;control.disabled=false}
  });
  return {control,close:()=>{closed=true;clearTimeout(limit);if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop())}}
}
function drawWave(canvas,buffer,start=0,end=1){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;c.fillStyle='#153940';c.fillRect(0,0,w,h);
  c.fillStyle='#1f564f';c.fillRect(start*w,0,(end-start)*w,h);c.lineWidth=1;c.strokeStyle='#6b9b92';c.beginPath();c.moveTo(0,h/2);c.lineTo(w,h/2);c.stroke();
  if(!buffer)return;const d=buffer.getChannelData(0),stride=d.length/w;c.strokeStyle='#9ce7cb';c.beginPath();
  for(let x=0;x<w;x++){let min=1,max=-1;const a=Math.floor(x*stride),b=Math.max(a+1,Math.floor((x+1)*stride)),step=Math.max(1,Math.floor((b-a)/80));for(let i=a;i<b&&i<d.length;i+=step){min=Math.min(min,d[i]);max=Math.max(max,d[i])}c.moveTo(x,(1-min)*h/2);c.lineTo(x,(1-max)*h/2)}c.stroke()
}
function openNarration(ctx,script,ui){
  return file('Open narration document','.pdf,.txt,.md,.markdown',async document=>{
    try{
      const {documentText}=await import('../intelligence/common.js');
      const sections=await documentText(ctx,document);
      if(ctx.signal.aborted)return;
      script.value=sections.map(section=>section.text).join('\n\n').slice(0,60000);
      ui.say('Loaded '+document.name+' for narration.');
    }catch(error){if(!ctx.signal.aborted)ui.say(error.message)}
  });
}
async function editor(root,ctx){
  const podcast=ctx.id==='podcast-studio',ui=frame(root,ctx,podcast?'Arrange local recordings, adjust track timing and render your episode.':'Open or record audio, select a range and export a PCM WAV.');
  let ac,tracks=[],idx=-1,closed=false,audioUrl=null,decoding=0;const wave=el('canvas',{width:800,height:210,class:'cr-meter',aria:'Waveform with the selected range'});drawWave(wave);
  const controls=el('div',{class:'cr-main'}),list=el('ol',{class:'cr-list'}),playback=el('audio',{controls:true}),script=el('textarea',{rows:6,value:await ctx.store.get('script',''),placeholder:'Transcript or narration script',aria:'Transcript or narration script'}),note=el('span',{class:'cr-time'});
  function context(){if(!ac)ac=audioCtx();return ac}
  async function add(blob,name){if(closed)return;if(blob.size>48*1024*1024){ui.say('Choose an audio file below 48 MiB.');return}if(podcast&&tracks.length+decoding>=8){ui.say('The timeline holds eight tracks.');return}
    decoding++;try{const buffer=await context().decodeAudioData(await blob.arrayBuffer());if(closed)return;if(buffer.duration>600){ui.say('Choose a clip under ten minutes.');return}
      if(!podcast)tracks=[];tracks.push({name,buffer,from:0,to:buffer.duration,gain:.85,fade:.03,offset:podcast?tracks.reduce((x,t)=>Math.max(x,t.offset+t.to-t.from),0):0});idx=tracks.length-1;show();ui.say('Loaded '+name+'.')
    }catch{if(!closed)ui.say('The browser could not decode this audio format.')}finally{decoding--}
  }
  function report(t){note.textContent=formatTime(t.from)+' – '+formatTime(t.to)+' · '+t.buffer.sampleRate+' Hz · '+t.buffer.numberOfChannels+' ch';drawWave(wave,t.buffer,t.from/t.buffer.duration,t.to/t.buffer.duration)}
  function show(){
    controls.replaceChildren();list.replaceChildren(...tracks.map((t,i)=>{const b=btn(t.name,()=>{idx=i;show()});b.setAttribute('aria-pressed',String(i===idx));return el('li',{},b,el('small',{},formatTime(t.to-t.from)))}));
    const t=tracks[idx];if(!t){drawWave(wave);note.textContent='';return}report(t);
    const minLength=Math.min(.02,t.buffer.duration);
    function numeric(label,key,min,max,step){const val=el('input',{type:'number',min,max,step,value:Number(t[key].toFixed(4)),onchange:e=>{const lo=key==='to'?t.from+minLength:min,hi=key==='from'?t.to-minLength:max;t[key]=clamp(e.target.value,lo,hi);e.target.value=Number(t[key].toFixed(4));report(t)}});controls.append(field(label,val))}
    numeric('Trim start (s)','from',0,t.to-minLength,.01);numeric('Trim end (s)','to',t.from+minLength,t.buffer.duration,.01);numeric('Edge fade (s)','fade',0,10,.01);
    if(podcast)numeric('Timeline start (s)','offset',0,600,.01);
    controls.append(slider('Track gain (%)',0,150,Math.round(t.gain*100),v=>t.gain=v/100),btn('Remove track',()=>{tracks.splice(idx,1);idx=Math.min(idx,tracks.length-1);show()}));
  }
  async function mix(){
    if(!tracks.length)throw Error('Open a recording first.');
    const length=Math.max(...tracks.map(t=>t.offset+t.to-t.from));if(length>620)throw Error('Keep this render under ten minutes plus a short tail.');
    const channels=Math.max(...tracks.map(t=>Math.min(2,t.buffer.numberOfChannels))),off=new OfflineAudioContext(channels,Math.max(1,Math.ceil(length*44100)),44100);
    for(const t of tracks){const s=off.createBufferSource(),g=off.createGain(),d=t.to-t.from;
      const fade=Math.min(t.fade,d/2);s.buffer=t.buffer;s.connect(g).connect(off.destination);g.gain.setValueAtTime(fade?0:t.gain,t.offset);
      if(fade){g.gain.linearRampToValueAtTime(t.gain,t.offset+fade);g.gain.setValueAtTime(t.gain,t.offset+d-fade);g.gain.linearRampToValueAtTime(0,t.offset+d)}
      s.start(t.offset,t.from,d)
    }return off.startRendering()
  }
  const record=recorder(ui,blob=>add(blob,'Microphone take '+(tracks.length+1)));
  function action(label,fn,primary=false){const b=btn(label,async()=>{b.disabled=true;try{await fn()}catch(e){ui.say(e.message)}finally{b.disabled=false}},primary);return b}
  ui.main.append(wave,note,list,playback,field('Transcript / narration',script));
  ui.side.append(file('Open audio','audio/*',f=>add(f,f.name)),record.control,openNarration(ctx,script,ui),controls);
  ui.actions.append(action('Preview mix',async()=>{const out=wav(await mix());if(closed)return;if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(out);playback.src=audioUrl;await playback.play()}),
    action('Export WAV',async()=>{const output=wav(await mix());if(!closed){download(output,podcast?'aerium-episode.wav':'aerium-edit.wav');ui.say('Rendered PCM WAV at 44.1 kHz.')}},true));
  ui.main.append(el('div',{class:'cr-row'},action('Transcribe selection locally',async()=>{const t=tracks[idx];if(!t)throw Error('Open a recording first.');
    ui.say('Waiting for the local whisper.cpp engine…');script.value=await transcribeRange(t.buffer,t.from,t.to,ctx.signal);ui.say('Transcript received.')
  }),action('Save text',async()=>{await ctx.store.set('script',script.value);ui.say('Narration text saved.')}),btn('Export text',()=>download(new Blob([script.value],{type:'text/plain'}),'aerium-script.txt'))));
  return ()=>{closed=true;record.close();ac?.close().catch(()=>{});playback.pause();if(audioUrl)URL.revokeObjectURL(audioUrl)}
}
async function voice(root,ctx){
  const live=ctx.id==='live-multimodal-assistant',ui=frame(root,ctx,live?'Capture a frame and explicitly send it to a configured local vision model.':'Narrate text with a system voice, or dictate with the browser speech service.');
  const synth=globalThis.speechSynthesis;let voices=[],voiceId='',rate=1,pitch=1,stream,rec,closed=false,utter,capture=0;
  const saved=await ctx.store.get('script',''),script=el('textarea',{value:saved,rows:7,aria:'Narration text',placeholder:'Write or paste your script…'}),voicesBox=el('div');
  function voiceList(){if(!synth)return;voices=synth.getVoices();voicesBox.replaceChildren(field('Voice',select([['','System default'],...voices.map((v,i)=>[String(i),v.name+' · '+v.lang+(v.localService?' · local':'')])],voiceId,v=>voiceId=v,'Narration voice')))}
  function stopMic(){try{rec?.stop()}catch{}}
  function stopCamera(){capture++;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null}
  function speakText(text){if(!synth||!text.trim()){ui.say('Enter text and choose a browser with speech synthesis.');return}
    synth.cancel();utter=new SpeechSynthesisUtterance(text);utter.rate=rate;utter.pitch=pitch;if(voiceId!=='')utter.voice=voices[Number(voiceId)];
    utter.onstart=()=>{ctx.setOrb?.('speaking');ui.say('Speaking the script.')};utter.onend=()=>{ctx.setOrb?.('idle');ui.say('Narration ended.')};utter.onerror=e=>{ctx.setOrb?.('idle');ui.say('Speech engine: '+e.error)};synth.speak(utter)
  }
  const speak=btn('Speak text',()=>speakText(script.value),true);
  const dict=btn('Start dictation',()=>{const Speech=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;if(!Speech){ui.say('Browser speech recognition is unavailable. Audio Studio supports local file transcription.');return}
    if(rec){stopMic();return}rec=new Speech();rec.continuous=true;rec.lang=lang.value||'en-US';rec.interimResults=false;rec.onstart=()=>{dict.textContent='Stop dictation';ctx.setOrb?.('listening');ui.say('Listening through browser speech recognition.')};
    rec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)script.value+=(script.value?' ':'')+e.results[i][0].transcript};
    rec.onerror=e=>ui.say('Speech recognition: '+e.error);rec.onend=()=>{rec=null;dict.textContent='Start dictation';ctx.setOrb?.('idle')};try{rec.start()}catch(e){rec=null;ui.say(e.message)}
  });const lang=el('input',{value:'en-US',maxLength:20});
  const video=el('video',{autoplay:true,controls:false,muted:true,playsInline:true}),shot=el('canvas',{width:640,height:360,aria:'Captured frame'}),g=shot.getContext('2d');let captured=false;
  async function source(screen){stopCamera();const request=capture;try{const media=navigator.mediaDevices;if(!media)throw Error('Media capture requires localhost or HTTPS.');
    const raw=screen?await media.getDisplayMedia({video:true,audio:false}):await media.getUserMedia({video:{width:{ideal:640}},audio:false});
    stream=micTrackGuard(raw,()=>!closed&&request===capture);video.srcObject=stream;video.hidden=false;ui.say(screen?'Sharing the selected screen.':'Camera preview active.');
    for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(request!==capture)return;stopCamera();video.hidden=true;ui.say('Capture ended.')},{once:true});
  }catch(e){if(!closed&&request===capture)ui.say(e.message)}}
  const prompt=el('input',{value:'Describe the visible scene.',maxLength:2000,aria:'Frame question'}),answer=el('p',{class:'cr-hint',role:'status'});
  let conversation;
  if(live){
    conversation=el('div',{class:'cr-main'});
    const reply=el('p',{class:'cr-hint',role:'status'}),disclosure=el('p',{class:'cr-hint'},'Asking a model sends the current text and recent conversation to the selected provider.');
    const open=btn('Set up conversation',async()=>{
      open.disabled=true;
      try{
        const {generate,providerPicker}=await import('../intelligence/common.js');
        const picker=await providerPicker(ctx);
        if(ctx.signal.aborted)return;
        let history=[],identity='';
        const ask=btn('Ask model',async()=>{
          ask.disabled=true;
          try{
            const question=script.value.trim();if(!question)throw Error('Dictate or enter a question first.');
            const target=picker.get(),key=target.provider+'/'+target.model;
            if(key!==identity){history=[];identity=key;}
            ctx.setOrb?.('processing');ui.say('Waiting for the selected model…');
            const messages=[...history,{role:'user',content:question.slice(0,4000)}];
            const result=await generate(target,messages,{max_tokens:600,signal:ctx.signal,instructions:'Reply conversationally in plain text for speech playback.'});
            reply.textContent=result.content;
            history=[...messages,{role:'assistant',content:result.content}].slice(-10);
            ui.say('Reply received.');
          }catch(error){if(!ctx.signal.aborted)ui.say(error.message)}finally{ctx.setOrb?.('idle');ask.disabled=false}
        },true);
        conversation.replaceChildren(picker.el,el('div',{class:'cr-row'},ask,btn('Speak reply',()=>speakText(reply.textContent)),btn('Clear conversation',()=>{if(ask.disabled)return;history=[];reply.textContent='';script.value=''})),disclosure,reply);
      }catch(error){if(!ctx.signal.aborted)ui.say(error.message);open.disabled=false}
    });
    conversation.append(open,disclosure);
    function snapshot(source,width,height){shot.width=Math.min(900,width);shot.height=Math.max(1,Math.round(shot.width*height/width));g.drawImage(source,0,0,shot.width,shot.height);captured=true;shot.hidden=false;ui.say('Snapshot captured locally.')}
    video.hidden=true;shot.hidden=true;ui.main.append(video,el('div',{class:'cr-row'},btn('Camera',()=>source(false)),btn('Share screen',()=>source(true)),btn('Stop capture',()=>{stopCamera();video.hidden=true;ui.say('Capture stopped.')}),btn('Take snapshot',()=>{
      if(!video.videoWidth){ui.say('Start camera or screen capture first.');return}snapshot(video,video.videoWidth,video.videoHeight)
    })),file('Open screenshot','image/png,image/jpeg,image/webp,image/gif,image/avif',image=>restrictedImage(image,loaded=>{if(!ctx.signal.aborted)snapshot(loaded,loaded.naturalWidth,loaded.naturalHeight)},ui.say)),shot,field('Frame question',prompt),btn('Analyze snapshot locally',async()=>{if(!captured){ui.say('Capture a frame first.');return}
      try{ctx.setOrb?.('processing');ui.say('Analyzing snapshot with the configured local model…');const result=await server('vision',{prompt:prompt.value,image:shot.toDataURL('image/jpeg',.78).split(',')[1]},ctx.signal);answer.textContent=result.text;ui.say('Local vision response received.')}catch(e){ui.say(e.message)}finally{ctx.setOrb?.('idle')}
    }),btn('Export snapshot',()=>{if(captured)renderPNG(shot,'aerium-snapshot.png')}),answer)
  }
  ui.main.append(field('Narration text',script),el('div',{class:'cr-row'},speak,btn('Stop speech',()=>synth?.cancel()),dict),el('p',{class:'cr-hint'},'Dictation uses your browser’s speech service, which may process speech online. Microphone and screen sharing require browser permission.'));
  if(live)ui.main.append(el('h3',{},'Voice conversation'),conversation);
  ui.side.append(voicesBox,openNarration(ctx,script,ui),slider('Speaking rate',.5,2,rate,v=>rate=v,.1),slider('Voice pitch',.5,2,pitch,v=>pitch=v,.1),field('Dictation language',lang),btn('Save script',async()=>{await ctx.store.set('script',script.value);ui.say('Script saved.')}),btn('Export script',()=>download(new Blob([script.value],{type:'text/plain'}),'aerium-narration.txt')));
  voiceList();synth?.addEventListener('voiceschanged',voiceList);return ()=>{closed=true;stopMic();stopCamera();synth?.removeEventListener('voiceschanged',voiceList);synth?.cancel();ctx.setOrb?.('idle')}
}
export const mount=(root,ctx)=>['voice-studio','live-multimodal-assistant'].includes(ctx.id)?voice(root,ctx):editor(root,ctx);
