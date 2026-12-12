/* Short, original procedural game cues. Follow the desktop audio opt-in. */
export function audio(ctx){
  let ac;
  ctx.signal.addEventListener('abort',()=>{ac?.close().catch(()=>{});},{once:true});
  return name=>{
    const prefs=ctx.system?.prefs;
    if(!prefs?.sound || !window.AudioContext||ctx.signal.aborted)return;
    const gain=Math.min(.12,Math.max(0,Number(prefs.volume)||0)*.12);if(!gain)return;
    try{
      ac ||= new AudioContext();if(ac.state==='suspended')ac.resume().catch(()=>{});
      const t=ac.currentTime;
      const note=(f,to,offset,len,type='sine',v=1)=>{
        const o=ac.createOscillator(),g=ac.createGain(),start=t+offset;
        o.type=type;o.frequency.setValueAtTime(f,start);o.frequency.exponentialRampToValueAtTime(Math.max(19,to),start+len);
        g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(Math.max(.00011,gain*v),start+.014);
        g.gain.exponentialRampToValueAtTime(.0001,start+len);o.connect(g);g.connect(ac.destination);o.start(start);o.stop(start+len+.01);
      };
      if(name==='purr'){for(let i=0;i<15;i++)note(84,46,i*.046,.055,'triangle',.43);}
      if(name==='meow'){note(370,660,0,.15,'triangle',.55);note(660,310,.14,.29,'triangle',.45);}
      if(name==='cast'){note(430,128,0,.21,'sine');note(198,74,.1,.18,'triangle',.4);}
      if(name==='bite'){note(584,610,0,.13);note(821,785,.13,.17);}
      if(name==='reel'){for(let i=0;i<3;i++)note(230+i*20,111,i*.035,.045,'triangle',.48);}
      if(name==='reward'){[440,554.36,659.25,880].forEach((f,i)=>note(f,f,i*.08,.32,'sine',.68));}
      if(name==='leaf'){note(550,720,0,.12);note(720,825,.09,.16);}
    }catch{ /* Browsers without output devices retain visual feedback. */ }
  };
}
