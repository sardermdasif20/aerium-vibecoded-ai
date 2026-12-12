import {validExtension} from './extensions.js';
import {api,store,el,icon,button,ib} from './ui.js';
import {themes,defaults,clean,apply,chime} from './themes.js?v=1.4.2';
const release=new URL(import.meta.url).search;
const $=s=>document.querySelector(s), shellStore=store('shell'), systemStore=store('notifications');
const apps=await api('/registry.json'), registry=new Map(apps.map(x=>[x.id,x]));
const categories={Intelligence:['Orbit','Intelligence'],Professional:['BriefcaseBusiness','Office & data'],Creative:['Palette','Creative studio'],Hardware:['CircuitBoard','Electronics'],Education:['GraduationCap','Science & study'],Entertainment:['Gamepad2','Wonderland'],Personal:['BookHeart','Personal life'],System:['SlidersHorizontal','System']};
const colors={Intelligence:'ocean',Professional:'indigo',Creative:'rose',Hardware:'fern',Education:'amber',Entertainment:'coral',Personal:'fern',System:'slate'};
let pref=clean(),layout={desktop:'Personal',desktops:['Personal','Studio'],windows:[],recent:[],pins:['writer','sheets','deep-research','atmosphere-studio','focus-timer','infinite-canvas']},notices=[],online=false,view='Overview',category='',areaQuery='',z=5,saveTimer,toastTimer,active='',opener=null;
const wins=new Map(),situations=new Map();
let prefSave=Promise.resolve();
try{[pref,layout,notices]=await Promise.all([shellStore.get('preferences',defaults).then(clean),shellStore.get('layout',{}).then(s=>({...layout,...s})),systemStore.get('items',[])]);online=true;}catch(e){console.warn('Workspace storage unavailable',e.message);}
if(typeof layout.desktop!=='string'||!Array.isArray(layout.desktops)||!layout.desktops.includes(layout.desktop))layout.desktops=['Personal','Studio'],layout.desktop='Personal';
for(const key of ['recent','pins'])layout[key]=Array.isArray(layout[key])?layout[key].filter(id=>typeof id==='string').slice(0,20):[];
layout.desktops=[...new Set(layout.desktops.filter(x=>typeof x==='string'&&x.length<50).slice(0,8))];
if(!layout.desktops.includes(layout.desktop))layout.desktops=['Personal','Studio'],layout.desktop='Personal';
if(!Array.isArray(notices))notices=[];
notices=notices.filter(n=>n&&typeof n.text==='string'&&typeof n.time==='string').slice(0,80);
apply(pref);
function saveLayout(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>shellStore.set('layout',{...layout,windows:[...wins.values()].map(({id,desktop,mini,max,rect})=>({id,desktop,mini,max,rect}))}).catch(()=>announce('Workspace layout could not be saved')),100);}
function announce(text){clearTimeout(toastTimer);$('#toast').textContent=String(text);$('#toast').classList.add('visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3200);}
function notify(text){announce(text);notices=[{text:String(text).slice(0,350),time:new Date().toISOString()},...notices].slice(0,80);systemStore.set('items',notices).catch(()=>{});header();}
function preferences(update){pref=clean({...pref,...update});apply(pref);const snapshot={...pref};prefSave=prefSave.then(()=>shellStore.set('preferences',snapshot)).catch(e=>announce(e.message));rail();header();if(view==='Overview')home();dock();updateOrb();return {...pref};}
const sound=e=>chime(e,pref);
function orb(state='Idle'){return el('span',{class:'orb','data-state':state,title:state,'aria-hidden':'true'});}
function updateOrb(){const state=situations.get(active)||(online?'Idle':'Offline');document.documentElement.dataset.orbState=state.toLowerCase();document.querySelectorAll('.core-status').forEach(n=>n.replaceChildren(orb(state),el('span',{text:state})));document.querySelectorAll('.companion-button').forEach(n=>{n.title='Open AI Chat · '+state;n.setAttribute('aria-label',n.title);});}
function navBtn(title,glyph,action,selected=false){
 const nav=button(title,glyph,action,'nav-item'+(selected?' selected':''));
 if(selected)nav.setAttribute('aria-current','page');
 return nav;
}
function navigate(next,cat=''){
  view=next;category=cat;areaQuery='';document.body.classList.remove('rail-open');for(const w of wins.values())if(w.desktop===layout.desktop)w.mini=true;
  active='';refreshWins();history.replaceState(null,'',next==='Overview'?'#overview':'#apps'+(cat?'/'+encodeURIComponent(cat):''));render();saveLayout();$('#main').focus({preventScroll:true});window.scrollTo(0,0);
}
function rail(){
  const target=$('#rail');const brand=el('button',{class:'brand','aria-label':'Aerium home',onclick:()=>navigate('Overview')},el('img',{src:'/assets/mark.svg',alt:'',width:39,height:39}),el('span',{text:'AERIUM'}));
  const workspace=el('div',{class:'nav-sect'},el('span',{class:'kicker',text:'Workspace'}),navBtn('Overview','LayoutDashboard',()=>navigate('Overview'),!active&&view==='Overview'),navBtn('App library','LayoutGrid',()=>navigate('Library'),!active&&view==='Library'&&!category),navBtn('Files & projects','FolderOpen',()=>openApp('file-explorer'),active==='file-explorer'));
  const studios=el('div',{class:'nav-sect'},el('span',{class:'kicker',text:'Collections'}),...Object.entries(categories).filter(([g])=>g!=='System').map(([g,[glyph,label]])=>navBtn(label,glyph,()=>navigate('Library',g),!active&&category===g)));
  const bottom=el('div',{class:'rail-foot'},navBtn('Settings','Settings2',()=>openApp('settings'),active==='settings'),el('button',{class:'local-profile',onclick:()=>openApp('personalization-studio')},el('span',{class:'profile-avatar'},icon('UserRound',17)),el('span',{},el('strong',{text:'Local workspace'}),el('small',{text:online?'On this device':'Storage unavailable'})),icon('SlidersHorizontal',15)));
  target.replaceChildren(brand,el('div',{class:'rail-scroll'},workspace,studios),bottom);syncDrawer();
}
function switchDesktop(name){
 if(!layout.desktops.includes(name))return;
 layout.desktop=name;active='';refreshWins();saveLayout();
}
function createDesktop(name){
 const next=String(name).trim().replace(/\s+/g,' ');
 if(!next||next.length>35||/[\u0000-\u001f]/.test(next))throw Error('Use a name between 1 and 35 characters.');
 if(layout.desktops.includes(next))throw Error('A desktop with that name already exists.');
 if(layout.desktops.length>=8)throw Error('This workspace supports up to eight desktops.');
 layout.desktops.push(next);switchDesktop(next);
}
function moveWindow(target){
 const w=wins.get(active);
 if(!w||!layout.desktops.includes(target))return;
 w.desktop=target;saveLayout();refreshWins();
}
function timeLabel(){return new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'}).format(new Date());}
function header(){
 const menu=ib('Toggle navigation','Menu',()=>document.body.classList.toggle('rail-open'));menu.classList.add('mobile-menu');
 const crumb=el('div',{class:'crumb'},icon('Monitor',17),el('button',{onclick:()=>navigate('Overview'),text:'Desktop'}),icon('ChevronRight',13),el('strong',{text:active?registry.get(active)?.name||'Extension':category?categories[category][1]:view==='Library'?'App library':'Overview'}));
 const search=button('Search workspace','Search',()=>palette(),'search-launch');search.append(el('kbd',{text:'Ctrl K'}));
 const bell=ib('Notification centre','Bell',()=>openApp('notification-centre'));if(notices.length)bell.classList.add('unread');
 $('#top').replaceChildren(el('div',{class:'top-left'},menu,crumb),el('div',{class:'top-right'},search,el('span',{class:'top-separator'}),bell,el('time',{class:'clock',text:timeLabel()})));
}
function tile(a,small=false){
 const color=a.id==='writer'?'blue':a.id==='sheets'?'fern':a.id==='deep-research'?'indigo':a.id==='atmosphere-studio'?'aqua':a.id==='focus-timer'?'coral':colors[a.category];
 return el('span',{class:'app-tile '+color+(small?' small':'')},icon(a.icon,small?19:25));
}
function sectionHead(title,glyph,link,act){return el('div',{class:'section-head'},el('h2',{},glyph?icon(glyph,20):null,title),link?el('button',{class:'text-link',onclick:act},link,icon('ArrowRight',15)):null);}
function home(){
 const hero=el('section',{class:'hero','aria-label':'Personal desktop'},el('div',{class:'hero-image'}),el('div',{class:'hero-shade'}),el('div',{class:'hero-copy'},el('div',{class:'hero-label'},el('span',{class:'hero-dot'}),'PERSONAL DESKTOP'),el('h1',{},'One intelligence.',el('br'),'An entire world.'),el('div',{class:'hero-actions'},button('Open AI Chat','Sparkles',()=>openApp('ai-chat'),'light-button'),button('Explore apps','LayoutGrid',()=>navigate('Library'),'glass-button'))),el('button',{class:'environment',onclick:()=>openApp('theme-studio'),title:'Change environment'},icon(themes[pref.theme][3],15),pref.theme));
 const collection=el('section',{class:'studios-block'},sectionHead('Studio collection',null,'Browse library',()=>navigate('Library')),el('div',{class:'studio-grid'},...[
 ['ai-chat','Intelligence Lab','Conversation, research & AI tools','intelligence','Orbit'],
 ['developer-studio','Developer Studio','Code, inspect & build projects','developer','SquareCode'],
 ['electronics-studio','Electronics Studio','Connect devices & explore circuits','electronics','CircuitBoard']
 ].map(([id,title,sub,asset,glyph])=>el('button',{class:'studio-card',onclick:()=>openApp(id)},el('div',{class:'studio-art '+asset},el('img',{src:'/assets/'+asset+'.webp',alt:'',decoding:'async'}),el('span',{class:'studio-symbol'},icon(glyph,16))),el('div',{class:'studio-caption'},el('div',{},el('h3',{text:title}),el('p',{text:sub})),icon('ArrowUpRight',18))))));
 const quick=el('section',{class:'quick-section'},sectionHead('Quick launch',null,'Customize',()=>openApp('personalization-studio')),el('div',{class:'quick-list'},...layout.pins.filter(id=>registry.has(id)).slice(0,12).map(id=>{const a=registry.get(id);return el('button',{class:'quick-app',onclick:()=>openApp(id)},tile(a,true),el('span',{text:a.name}));})));
 const featured=el('button',{class:'game-feature',onclick:()=>openApp('paws-and-tides')},el('img',{src:'/assets/wonderland.webp',alt:''}),el('div',{},el('small',{},icon('Gamepad2',14),'WONDERLAND'),el('h2',{text:'Paws & Tides'}),el('span',{class:'game-play'},icon('Play',12),'Play game')));
 const main=$('#main');main.className='home-main';main.replaceChildren(hero,...(pref.layout==='Quick launch'?[quick,collection,featured]:[collection,el('div',{class:'home-bottom'},quick,featured)]));
}
function showLibrary(){
 const main=$('#main');main.className='library-main';const cat=category?categories[category]:['LayoutGrid','App library'];
 const input=el('input',{type:'search',placeholder:'Find an application','aria-label':'Find an application',value:areaQuery});
 const filters=el('div',{class:'filterbar'},...['',...Object.keys(categories)].map(s=>el('button',{class:s===category?'on':'','aria-pressed':String(s===category),onclick:()=>navigate('Library',s),text:s?categories[s][1]:'All apps'})));
 const list=el('div',{class:'library-list'});function results(){
  const matches=[...registry.values()].filter(a=>(!category||a.category===category)&&[a.name,a.description].join(' ').toLowerCase().includes(areaQuery.toLowerCase()));
  list.replaceChildren(...matches.map(a=>el('button',{class:'lib-card',onclick:()=>openApp(a.id)},tile(a),el('div',{},el('strong',{text:a.name}),el('small',{text:a.description}),el('span',{class:'availability',text:[a.status,...(a.dependencies?.length?a.dependencies:[a.offline?'Local workspace':'Connection required'])].filter(Boolean).join(' · ')})),icon('ChevronRight',14))));
  if(!matches.length)list.append(el('p',{text:'No matching applications.'}));
 }input.oninput=()=>{areaQuery=input.value;results();};results();
 main.replaceChildren(el('div',{class:'library-title'},el('div',{},el('small',{class:'eyebrow',text:'WORKSPACE LIBRARY'}),el('h1',{text:cat[1]})),input),filters,list);
}
function render(){rail();header();if(view==='Overview')home();else showLibrary();dock();updateOrb();}
function dock(){
 const desktops=el('select',{'aria-label':'Virtual desktop',onchange:e=>switchDesktop(e.target.value)},...layout.desktops.map(d=>el('option',{value:d,text:d})));desktops.value=layout.desktop;
 const group=el('div',{class:'dock-apps'});for(const id of [...new Set(['ai-chat','productivity-hub','writer','paws-and-tides','atmosphere-studio',...[...wins.values()].filter(w=>w.desktop===layout.desktop).map(w=>w.id)])]){
  const a=registry.get(id);if(!a)continue;const b=ib(a.name,a.icon,()=>openApp(id));b.classList.toggle('running',wins.has(id)&&wins.get(id).desktop===layout.desktop);group.append(b);
 }
 const soundBtn=ib(pref.sound?'Mute interface sounds':'Enable interface sounds',pref.sound?'Volume2':'VolumeX',()=>{preferences({sound:!pref.sound});sound('startup');announce(pref.sound?'Interface sounds on':'Interface sounds muted');});
 $('#dockbar').replaceChildren(el('div',{class:'desk-picker'},icon('Layers',15),desktops),group,el('div',{class:'dock-status'},el('span',{class:'core-status'}),soundBtn));
 if(pref.companion)$('#dockbar').append(el('button',{class:'companion-button',onclick:()=>openApp('ai-chat')},icon('Cat',23)));updateOrb();
}
function rectangle(w){
 const s=w.node.style;if(w.max){for(const k of ['left','top','width','height'])s[k]='';return;}
 const viewport=window.innerWidth, maxWidth=viewport-16,minWidth=Math.min(340,maxWidth);
 const r=w.rect;
 const width=Math.max(minWidth,Math.min(maxWidth,r.w)),height=Math.max(160,Math.min(window.innerHeight-64,r.h));
 s.width=width+'px';s.height=height+'px';s.left=Math.max(8,Math.min(viewport-width-8,r.x))+'px';s.top=Math.max(8,Math.min(window.innerHeight-height-48,r.y))+'px';
}
function refreshWins(){
 for(const w of wins.values()){w.node.hidden=w.mini||w.desktop!==layout.desktop;w.node.classList.toggle('maximized',w.max);rectangle(w);}
 const visible=[...wins.values()].filter(w=>!w.node.hidden).sort((a,b)=>+b.node.style.zIndex-(+a.node.style.zIndex));active=visible[0]?.id||'';$('#main').inert=visible.some(w=>w.max||innerWidth<651);header();rail();dock();updateOrb();
}
function finishWindow(w){
 w.controller.abort();try{w.cleanup?.();}catch(e){console.warn(e.message);}w.observer.disconnect();w.node.remove();wins.delete(w.id);situations.delete(w.id);
 sound('close');refreshWins();saveLayout();history.replaceState(null,'',active?'#app/'+active:'#overview');if(!active)$('#main').focus({preventScroll:true});
}
function focusW(w){if(w.mini||w.desktop!==layout.desktop)return;w.node.style.zIndex=String(++z);if(active!==w.id){active=w.id;header();rail();updateOrb();}}
function snap(w,side){
 w.max=false;const x=window.innerWidth<900?8:document.querySelector('#rail').offsetWidth+10, width=(window.innerWidth-x-20)/2;
 w.rect={x:side==='left'?x:x+width+6,y:65,w:width,h:window.innerHeight-126};refreshWins();saveLayout();
}
async function openApp(id,restore=null){
 const a=registry.get(id);if(!a){announce('Application unavailable');return;}document.body.classList.remove('rail-open');
 let w=wins.get(id);if(w){layout.desktop=w.desktop;w.mini=false;focusW(w);refreshWins();saveLayout();return;}
 const controller=new AbortController();const bar=el('div',{class:'window-bar'}),body=el('div',{class:'app-body',tabindex:'-1'}),node=el('section',{class:'app-window','data-app':id,'aria-label':a.name},bar,body);
 $('#windows').append(node);
 w={id,desktop:restore?.desktop||layout.desktop,mini:restore?.mini||false,max:restore?.max??true,rect:(restore?.rect&&['x','y','w','h'].every(k=>Number.isFinite(restore.rect[k]))?restore.rect:null)||{x:Math.min(260,innerWidth*.12),y:78,w:Math.min(970,innerWidth*.8),h:Math.min(760,innerHeight*.79)},node,controller,cleanup:null};
 wins.set(id,w);const toggle=()=>{w.max=!w.max;refreshWins();saveLayout();};
 const caption=el('div',{class:'window-caption'},icon(a.icon,17),el('strong',{text:a.name}),el('small',{text:categories[a.category][1]}));
 const move=ib('Move window to next desktop','Layers',()=>moveWindow(layout.desktops[(layout.desktops.indexOf(w.desktop)+1)%layout.desktops.length]));
 bar.append(caption,el('div',{class:'window-ops'},ib('Snap left','PanelLeft',()=>snap(w,'left')),ib('Snap right','PanelRight',()=>snap(w,'right')),move,ib('Minimize window','Minus',()=>{w.mini=true;refreshWins();saveLayout();}),ib('Maximize or restore','Maximize2',toggle),ib('Close window','X',()=>finishWindow(w))));
 caption.ondblclick=toggle;caption.onpointerdown=e=>{
  if(w.max||innerWidth<700)return;const start=node.getBoundingClientRect();const dx=e.clientX-start.x,dy=e.clientY-start.y;caption.setPointerCapture(e.pointerId);
  caption.onpointermove=ev=>{w.rect={x:ev.clientX-dx,y:ev.clientY-dy,w:start.width,h:start.height};rectangle(w);};
  caption.onpointerup=caption.onpointercancel=()=>{caption.onpointermove=null;saveLayout();};
 };
 node.addEventListener('pointerdown',()=>focusW(w));node.addEventListener('focusin',()=>focusW(w));
 w.observer=new ResizeObserver(()=>{if(!w.max&&!node.hidden&&innerWidth>700){w.rect.w=node.offsetWidth;w.rect.h=node.offsetHeight;saveLayout();}});w.observer.observe(node);
 if(!restore){layout.recent=[id,...layout.recent.filter(x=>x!==id)].slice(0,16);sound('open');history.replaceState(null,'','#app/'+id);}
 focusW(w);refreshWins();saveLayout();body.append(el('p',{class:'loading-text',text:'Opening '+a.name+'…'}));
 const ctx={id,name:a.name,api,store:store(id),shared:store,signal:controller.signal,notify,open:openApp,sound,
  setOrb:state=>{if(controller.signal.aborted)return;situations.set(id,state?String(state):'Idle');updateOrb();},
  system:{get prefs(){return {...pref};},preferences,apps:()=>[...registry.values()],get layout(){return {...layout};},notices:()=>[...notices],clearNotices:()=>{notices=[];return systemStore.set('items',[]).then(header);},
    createDesktop,switchDesktop,
    pin:(id)=>{layout.pins=layout.pins.includes(id)?layout.pins.filter(x=>x!==id):[...layout.pins,id].slice(-12);saveLayout();home();},refreshExtensions}};
 try{
  const {mount}=await import('/modules/'+a.module+'/index.js'+release);if(controller.signal.aborted)return;
  body.replaceChildren();const cleanup=await mount(body,ctx);if(controller.signal.aborted){if(typeof cleanup==='function')cleanup();}else {w.cleanup=typeof cleanup==='function'?cleanup:null;if(!restore&&active===id)body.focus({preventScroll:true});}
 }catch(e){if(!controller.signal.aborted){body.replaceChildren(el('div',{class:'app-failure'},el('h2',{text:'Could not open '+a.name}),el('p',{text:e.message}),button('Try again','RotateCcw',()=>{finishWindow(w);openApp(id);},'primary')));}}
}
async function refreshExtensions(){
 for(const [id,a] of registry)if(a.extension)registry.delete(id);
 for(const {value} of await store('extensions').list()){
  if(!validExtension(value))continue;
  registry.set(value.id,{id:value.id,name:String(value.name).slice(0,50),category:'Personal',icon:'ClipboardList',module:'system',description:'Installed workspace checklist',offline:true,dependencies:[],extension:value});
 }if(view==='Library')showLibrary();
}
function palette(){
 const dialog=$('#palette');if(dialog.open)return;opener=document.activeElement;const results=el('div',{class:'palette-results'}),input=el('input',{type:'search',placeholder:'Search apps and saved records…','aria-label':'Search apps and saved records'});
 let inventory=[];function fill(){
 const q=input.value.toLowerCase().trim();const hits=q?[...registry.values()].filter(a=>(a.name+' '+a.description).toLowerCase().includes(q)).slice(0,35):[...new Set([...layout.recent,'ai-chat','paws-and-tides','writer','electronics-studio'])].slice(0,6).map(id=>registry.get(id)).filter(Boolean);
 const records=q?inventory.filter(x=>(x.namespace+' '+x.key).toLowerCase().includes(q)).slice(0,8):[];
 const resultBtn=(label,sub,glyph,act)=>el('button',{onclick:()=>{dialog.close();act();}},icon(glyph,19),el('span',{},el('strong',{text:label}),el('small',{text:sub})),icon('ArrowUpRight',15));
 results.replaceChildren(...hits.map(a=>resultBtn(a.name,categories[a.category][1],a.icon,()=>openApp(a.id))),...records.map(r=>resultBtn(r.key,r.namespace,'File',()=>openApp('file-explorer'))));if(!hits.length&&!records.length)results.append(el('p',{text:'No matching apps or records.'}));
 }fill();input.oninput=fill;input.onkeydown=e=>{if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus();}if(e.key==='Enter')results.querySelector('button')?.click();};
 dialog.replaceChildren(el('div',{class:'palette-search'},icon('Search'),input,ib('Close search','X',()=>dialog.close())),results);dialog.showModal();input.focus();api('/api/inventory').then(r=>{inventory=r.items;fill();}).catch(()=>{});dialog.onclose=()=>opener?.focus?.();dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
}
function syncDrawer(){const mobile=matchMedia('(max-width:920px)').matches;$('#rail').inert=mobile&&!document.body.classList.contains('rail-open');}
new MutationObserver(syncDrawer).observe(document.body,{attributes:true,attributeFilter:['class']});matchMedia('(max-width:920px)').addEventListener('change',syncDrawer);
$('#veil').onclick=()=>document.body.classList.remove('rail-open');
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();palette();}if(e.key==='Escape')document.body.classList.remove('rail-open');});
window.addEventListener('resize',()=>{
 for(const w of wins.values())rectangle(w);
 $('#main').inert=[...wins.values()].some(w=>!w.node.hidden&&(w.max||innerWidth<651));
});
document.addEventListener('visibilitychange',()=>document.documentElement.classList.toggle('paused',document.hidden));
setInterval(()=>{const t=$('.clock');if(t)t.textContent=timeLabel();},15000);
await refreshExtensions().catch(()=>{});render();
const saved=Array.isArray(layout.windows)?layout.windows.slice(-10):[],hash=location.hash;
function hashCategory(hash){
 try{const id=decodeURIComponent(hash.slice(6));return Object.hasOwn(categories,id)?id:'';}
 catch{return '';}
}
if(hash.startsWith('#apps'))navigate('Library',hashCategory(hash));
for(const w of saved)if(w&&registry.has(w.id)&&layout.desktops.includes(w.desktop))await openApp(w.id,w);
if(hash.startsWith('#app/'))await openApp(hash.slice(5));
else if(!saved.length&&pref.mode==='Classic chat')await openApp('ai-chat');
else if(!saved.length&&pref.mode==='Entertainment')navigate('Library','Entertainment');
window.addEventListener('hashchange',()=>{const h=location.hash;if(h.startsWith('#app/'))openApp(h.slice(5));else if(h.startsWith('#apps'))navigate('Library',hashCategory(h));else navigate('Overview');});
document.body.dataset.ready='true';
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(e=>console.warn('Desktop cache unavailable',e.message));
