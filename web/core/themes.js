export const themes={
  'Aero Paradise':['#007467','#133449','#0a6179','CloudSun','none'],
  'Aqua World':['#007586','#083948','#127b7a','Waves','hue-rotate(15deg) saturate(1.25)'],
  'Midnight Aero':['#465cb2','#182038','#434c92','Moon','hue-rotate(19deg) brightness(.53)'],
  'Rain Sanctuary':['#226b64','#183930','#315e59','CloudRain','saturate(.6) brightness(.81)'],
  'Aurora Dreams':['#5544a6','#252c58','#6b5b97','Sparkles','hue-rotate(42deg) saturate(1.3)'],
  'Eco Future':['#386c35','#183329','#3e734b','Leaf','hue-rotate(-48deg) saturate(.95)'],
  'Winter Crystal':['#296a88','#213a51','#4a7c92','Snowflake','saturate(.45) brightness(1.13)'],
  'Frutiger Metro':['#1762a1','#153a5b','#386a98','Grid2X2','saturate(1.55) contrast(1.1)'],
  'Cyber 2000':['#365f9e','#242e4b','#445386','Orbit','saturate(.55) contrast(1.2)'],
  'Professional':['#3a5e73','#283640','#486371','BriefcaseBusiness','saturate(.2)'],
  'Monochrome Lime':['#405b07','#10110f','#20221d','Zap','none'],
  'Dark Fantasy':['#f0cd8b','#1d1626','#31223d','Moon','none'],
  'Solar Dunes':['#8a401f','#472721','#885b42','Sun','none']
};
export const editions={'Monochrome Lime':'lime','Dark Fantasy':'fantasy','Solar Dunes':'solar'};
export const defaults={theme:'Aero Paradise',appearance:'System',sound:false,volume:0.28,motion:'System',density:'Comfortable',scale:100,glass:84,companion:false,mode:'Desktop',season:'Automatic',layout:'Studio',accent:'',wallpaper:true};
export function clean(raw={}){
  const p={...defaults};if(!raw||typeof raw!=='object')return p;
  if(Object.hasOwn(themes,raw.theme))p.theme=raw.theme;
  if(['Light','Dark','System'].includes(raw.appearance))p.appearance=raw.appearance;
  else if(Object.hasOwn(themes,raw.theme))p.appearance=p.theme==='Dark Fantasy'?'Dark':'Light';
  for(const k of ['sound','companion','wallpaper'])if(typeof raw[k]==='boolean')p[k]=raw[k];
  for(const [k,min,max] of [['volume',0,1],['scale',85,125],['glass',55,100]])if(Number.isFinite(raw[k]))p[k]=Math.max(min,Math.min(max,raw[k]));
  for(const [k,allowed] of Object.entries({motion:['System','Full','Reduced','Low power'],density:['Comfortable','Compact'],mode:['Desktop','Professional','Classic chat','Minimal','Entertainment','Full screen'],season:['Automatic','Spring','Summer','Autumn','Winter'],layout:['Studio','Quick launch']}))if(allowed.includes(raw[k]))p[k]=raw[k];
  if(/^#[a-f0-9]{6}$/i.test(raw.accent))p.accent=raw.accent;if(typeof raw.contrast==='boolean')p.contrast=raw.contrast;
  return p;
}
const systemDark=matchMedia('(prefers-color-scheme: dark)');
let activePalette;
systemDark.addEventListener('change',()=>{if(activePalette?.appearance==='System')apply(activePalette);});
export function apply(p){
  activePalette=p;
  const dark=p.appearance==='Dark'||(p.appearance==='System'&&systemDark.matches);
  const r=document.documentElement,t=themes[p.theme];r.style.setProperty('--accent',p.accent||(dark?(p.theme==='Monochrome Lime'?'#c9fc50':p.theme==='Solar Dunes'?'#ffbf90':p.theme==='Dark Fantasy'?'#f0cd8b':'#9edbea'):p.theme==='Dark Fantasy'?'#75445d':t[0]));r.style.setProperty('--rail',t[1]);r.style.setProperty('--hero-ink',t[2]);r.style.setProperty('--scenery',t[4]);r.style.setProperty('--base-size',p.scale/100*16+'px');r.style.setProperty('--glass',p.glass+'%');
  const edition=editions[p.theme]||(dark?'aero-dark':null);
  r.dataset.tone=dark?'dark':'light';
  if(edition)r.dataset.edition=edition;else delete r.dataset.edition;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',t[1]);
  Object.assign(r.dataset,{theme:p.theme,motion:p.motion,density:p.density,mode:p.mode,season:p.season,wallpaper:p.wallpaper?'on':'off',contrast:p.contrast?'high':'normal'});
}
let ac;
export function chime(event,p){
  if(!p.sound||p.volume===0||!navigator.userActivation?.hasBeenActive)return;
  try{
    ac ||= new AudioContext();if(ac.state==='suspended')ac.resume().catch(()=>{});
    const tones=({error:[311,233],warning:[330,294],close:[698,523],startup:[523,659,784],complete:[659,784,1046],catch:[659,880,1175],theme:[523,784],send:[523,698],receive:[784,880],open:[588,784],switch:[660],notification:[880,698],hardware:[392,588]})[event]||[784,988];
    tones.forEach((f,i)=>{const osc=ac.createOscillator(),gain=ac.createGain(),t=ac.currentTime+i*.065;osc.type='sine';osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(f*.987,t+.18);gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,.095*p.volume),t+.009);gain.gain.exponentialRampToValueAtTime(.0001,t+.25);osc.connect(gain);gain.connect(ac.destination);osc.start(t);osc.stop(t+.26);});
  }catch{}
}
