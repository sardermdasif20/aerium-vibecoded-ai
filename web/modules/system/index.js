import {validExtension} from '../../core/extensions.js';
import {el,icon,button,ib,download} from '../../core/ui.js';
import {themes,editions,defaults,clean} from '../../core/themes.js?v=1.4.2';
const css=el('link',{rel:'stylesheet',href:'/modules/system/system.css'});document.head.append(css);
const paths=['paradise','theme-aqua','theme-midnight','theme-rain','theme-aurora','theme-eco','theme-winter','theme-metro','theme-cyber','theme-professional','theme-monochrome-lime','theme-dark-fantasy','theme-solar-dunes'];
const size=n=>new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(n<1024?n:n<1048576?n/1024:n/1048576)+(n<1024?' B':n<1048576?' KiB':' MiB');
function field(label,control,help=''){return el('label',{class:'sys-field'},el('span',{},el('strong',{text:label}),help?el('small',{text:help}):null),control);}
const box=(title,...nodes)=>el('section',{class:'sys-box'},el('h2',{text:title}),...nodes);
function pick(label,items,val,change){const s=el('select',{'aria-label':label},...items.map(v=>el('option',{value:Array.isArray(v)?v[0]:v,text:Array.isArray(v)?v[1]:v})));s.value=val;s.onchange=()=>change(s.value);return s;}
function tick(label,val,change){const c=el('input',{type:'checkbox','aria-label':label});c.checked=val;c.onchange=()=>change(c.checked);return c;}
function range(label,val,min,max,step,onchange){const c=el('input',{type:'range','aria-label':label,min,max,step,value:val});c.oninput=()=>{out.value=c.value;};c.onchange=()=>onchange(+c.value);const out=el('output',{text:String(val)});return el('span',{class:'slider'},c,out);}
function choose(accept,handle,ctx){const f=el('input',{type:'file',accept});f.onchange=()=>{if(f.files.length)Promise.resolve(handle(f.files[0])).catch(e=>ctx.notify(e.message));};f.click();}
function jsonFile(f,limit){if(f.size>limit)throw Error('File exceeds the import limit.');return f.text().then(JSON.parse);}
function act(ctx,fn){return (...args)=>Promise.resolve().then(()=>fn(...args)).catch(e=>ctx.notify(e.message));}
function question(title,description,ok,ctx){
 const d=el('dialog',{class:'sys-dialog'});const cancel=button('Cancel',null,()=>d.close()),go=button(ok,null,act(ctx,async()=>{if(go.disabled)return;go.disabled=true;try{await description.action();d.close();}finally{go.disabled=false;}}),'primary');
 d.append(el('h2',{text:title}),el('p',{text:description.text}),el('div',{class:'sys-actions'},cancel,go));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});ctx.signal.addEventListener('abort',()=>d.remove(),{once:true});d.showModal();cancel.focus();
}
export async function mount(root,ctx){
 const {id,system}=ctx;
 const main=el('div',{class:'sys-main'});root.append(main);
 function frame(glyph,sub,...children){main.replaceChildren(el('div',{class:'sys-title'},el('div',{class:'sys-icon'},icon(glyph,27)),el('div',{},el('h1',{text:ctx.name}),sub?el('p',{text:sub}):null)),...children);}
 const p=()=>system.prefs;
 function settings(){
  const prefs=p();const update=(key,v)=>system.preferences({[key]:v});
  const samples=Object.entries(themes).map(([name,[,bg,,glyph]],i)=>{
   const sample=editions[name]?el('span',{class:'theme-ui-preview','data-edition':editions[name],'aria-hidden':'true'},
     el('span',{class:'mini-rail'},el('i'),el('i'),el('i')),el('span',{class:'mini-main'},el('strong',{text:'Aa'}),el('i'),el('i'),el('b'))):
     el('span',{class:'theme-art',style:'background-color:'+bg+';background-image:url(/assets/'+paths[i]+'.webp)'});
   const b=el('button',{class:'theme-sample'+(prefs.theme===name?' chosen':''),'aria-label':name,'aria-pressed':String(prefs.theme===name),
     onclick:()=>{update('theme',name);ctx.sound('theme');settings();main.querySelector('.theme-sample.chosen')?.focus();}},
     sample,el('span',{},icon(glyph,15),name,prefs.theme===name?icon('Check',14):null));
   return {b,edition:!!editions[name]};
  });
  const appearance=box('Interface themes',el('div',{class:'theme-grid theme-grid-editions'},...samples.filter(x=>x.edition).map(x=>x.b)));
  const environments=box('Aero environments',el('div',{class:'theme-grid'},...samples.filter(x=>!x.edition).map(x=>x.b)));
  const appearanceMode=()=>field('Appearance mode',pick('Appearance mode',[['Light','Light'],['Dark','Dark'],['System','Follow system']],prefs.appearance,v=>update('appearance',v)),'Applies across the desktop and apps.');
  const display=box('Display',appearanceMode(),field('Workspace mode',pick('Workspace mode',['Desktop','Professional','Classic chat','Minimal','Entertainment','Full screen'],prefs.mode,v=>{update('mode',v);if(v==='Classic chat')ctx.open('ai-chat');if(v==='Entertainment')ctx.open('paws-and-tides');if(v==='Full screen')document.documentElement.requestFullscreen?.().catch(()=>ctx.notify('Browser full screen is unavailable'));})),
    field('Motion',pick('Motion',['System','Full','Reduced','Low power'],prefs.motion,v=>update('motion',v))),
    field('Text size',range('Text size',prefs.scale,85,125,5,v=>update('scale',v))),
    field('Navigation density',pick('Navigation density',['Comfortable','Compact'],prefs.density,v=>update('density',v))),
    field('Higher contrast',tick('Higher contrast',prefs.contrast||false,v=>update('contrast',v))),
    field('Show environment artwork',tick('Show environment artwork',prefs.wallpaper,v=>update('wallpaper',v))),
    field('Desktop companion',tick('Desktop companion',prefs.companion,v=>update('companion',v)),'Adds a cat shortcut for AI Chat.'));
  const audio=box('Audio',field('Interface sounds',tick('Interface sounds',prefs.sound,v=>{update('sound',v);ctx.sound('startup');}),'Original synthesized chimes, enabled per workspace.'),
   field('Chime volume',range('Chime volume',Math.round(prefs.volume*100),0,100,1,v=>{update('volume',v/100);ctx.sound('complete');})),button('Open Atmosphere Studio','Headphones',()=>ctx.open('atmosphere-studio')));
  const deskName=el('input',{placeholder:'Name a virtual desktop','aria-label':'New desktop name',maxlength:'35'});
  const deskSelect=pick('Current desktop',system.layout.desktops,system.layout.desktop,system.switchDesktop);
  const desktops=box('Virtual desktops',field('Current desktop',deskSelect),el('div',{class:'sys-actions'},deskName,button('Create desktop','Plus',act(ctx,()=>{system.createDesktop(deskName.value);ctx.notify('Virtual desktop created');settings();}))));
  const palette=box('Personalization',...(id==='theme-studio'?[appearanceMode()]:[]),field('Show wallpaper',tick('Show wallpaper',prefs.wallpaper,v=>update('wallpaper',v)),'Your interface theme remains active with the wallpaper off.'),field('Glass opacity',range('Glass opacity',prefs.glass,55,100,1,v=>update('glass',v))),field('Accent color',el('input',{type:'color',value:prefs.accent||themes[prefs.theme][0],'aria-label':'Accent color',onchange:e=>update('accent',e.target.value)})),field('Season',pick('Season',['Automatic','Spring','Summer','Autumn','Winter'],prefs.season,v=>update('season',v))),field('Home layout',pick('Home layout',['Studio','Quick launch'],prefs.layout,v=>update('layout',v))));
  const profile=box('Appearance profile',el('div',{class:'sys-actions'},button('Export profile','Download',()=>download('aerium-profile.json',JSON.stringify({format:'aerium.profile.v1',prefs:p()},null,2))),button('Import profile','Upload',()=>choose('.json',async f=>{const data=await jsonFile(f,30000);if(data.format!=='aerium.profile.v1')throw Error('Unsupported profile');system.preferences(clean(data.prefs));settings();ctx.notify('Appearance profile imported');},ctx)),button('Restore defaults','RotateCcw',()=>question('Restore appearance defaults?',{text:'Your theme, sounds, motion and display preferences will be reset.',action:()=>{system.preferences({...defaults,contrast:false});settings();}},'Restore defaults',ctx))));
  const pins=box('Quick launch',el('p',{text:'Choose up to twelve applications for the desktop.'}),el('div',{class:'pin-grid'},...system.apps().filter(a=>!a.extension).map(a=>{const c=tick(a.name,system.layout.pins.includes(a.id),()=>{system.pin(a.id);settings();});return el('label',{},c,a.name);})));
  frame(id==='theme-studio'?'Palette':'SlidersHorizontal','Appearance, sound and workspace preferences.',...(id==='theme-studio'?[appearance,environments,palette,profile]:id==='personalization-studio'?[palette,pins,profile]:[display,desktops,audio,appearance,environments,profile]));
 }
 if(['settings','theme-studio','personalization-studio'].includes(id)){settings();return;}
 if(id==='file-explorer'||id==='privacy-centre'){
  const privacy=id==='privacy-centre',list=el('div',{class:'record-list'}),details=el('section',{class:'sys-box record-detail'}),input=el('input',{type:'search',placeholder:'Filter records…','aria-label':'Filter records'});
  let rows=[];async function reload(){rows=(await ctx.api('/api/inventory')).items;items();}
  function items(){const q=input.value.toLowerCase(),sel=rows.filter(r=>(r.namespace+'/'+r.key).toLowerCase().includes(q));
   list.replaceChildren(...sel.slice(0,200).map(r=>el('button',{class:'record',onclick:act(ctx,()=>inspect(r))},icon('File',17),el('span',{},el('strong',{text:r.key}),el('small',{text:r.namespace})),el('small',{text:size(r.bytes)}))));if(!sel.length)list.append(el('p',{text:'No matching records.'}));if(sel.length>200)list.append(el('p',{text:'Showing 200 records. Filter to narrow the results.'}));
  }
  async function inspect(r){const value=await ctx.shared(r.namespace).get(r.key),out=JSON.stringify(value,null,2);details.replaceChildren(el('h2',{text:r.key}),el('p',{text:r.namespace+' · Revision '+r.revision+' · '+new Date(r.updated_at).toLocaleString()}),el('pre',{text:out.slice(0,12000)}),el('div',{class:'sys-actions'},button('Download JSON','Download',()=>download('record.json',out)),button('Delete record','Trash2',()=>question('Delete this record?',{text:'This permanently removes the record and its saved revisions. Existing exported backups may contain copies.',action:async()=>{await ctx.shared(r.namespace).del(r.key);details.replaceChildren(el('p',{text:'Record deleted.'}));await reload();}},'Delete record',ctx))));}
  input.oninput=items;details.append(el('p',{text:'Select a record to inspect its contents.'}));
  const importFile=button('Import file','Upload',()=>choose('.txt,.md,.csv,.json',async f=>{if(f.size>3*1024*1024)throw Error('Text files must fit within 3 MiB.');await ctx.shared('files').set(crypto.randomUUID(),{name:f.name,text:await f.text(),type:f.type});await reload();ctx.notify('File imported');},ctx));
  frame(privacy?'Fingerprint':'FolderOpen',privacy?'Review locally saved app records and remove their revision history.':'Browse records saved by your applications.',el('div',{class:'sys-actions'},input,privacy?button('Backup Centre','Archive',()=>ctx.open('backup-centre')):importFile,button('Refresh','RotateCcw',act(ctx,reload))),el('div',{class:'record-split'},list,details));await reload();return;
 }
 if(id==='resource-monitor'){
  const pane=box('Local service');frame('Gauge','Live measurements from the workspace process and storage device.',pane);
  async function update(){const r=await ctx.api('/api/resources');pane.replaceChildren(el('h2',{text:'Local service'}),...Object.entries({'System':r.platform+' · Python '+r.python,'Logical processors':r.cpu_count,'Workspace records':r.records,'SQLite storage':size(r.storage_bytes),'Free disk space':(r.disk_free_bytes/1073741824).toFixed(2)+' GiB','Process CPU time':r.process_cpu_seconds+' s','Service uptime':Math.floor(r.uptime_seconds)+' s'}).map(([k,v])=>el('div',{class:'sys-field'},el('strong',{text:k}),el('span',{text:String(v)}))));}await update();const t=setInterval(()=>{if(!document.hidden&&!root.closest('[hidden]'))update().catch(()=>{});},4000);return ()=>clearInterval(t);
 }
 if(id==='notification-centre'){
  const list=box('Workspace events');const draw=()=>{list.replaceChildren(el('h2',{text:'Workspace events'}),...system.notices().map(r=>el('div',{class:'sys-field'},el('span',{text:r.text}),el('small',{text:new Date(r.time).toLocaleString()}))));if(!system.notices().length)list.append(el('p',{text:'No notifications yet.'}));};frame('Bell','System and application messages from this workspace.',list,button('Clear notifications','Trash2',act(ctx,async()=>{await system.clearNotices();draw();})));draw();return;
 }
 if(id==='backup-centre'){
  const details=el('p',{text:'The portable JSON file includes workspace records, game saves, preferences and document content. Hardware-gateway databases, server configuration and revision history use the full offline backup script.'});
  frame('Archive','Export local records or merge a previously saved workspace.',box('Portable workspace',details,el('div',{class:'sys-actions'},button('Export backup','Download',act(ctx,async()=>download('aerium-workspace.json',JSON.stringify(await ctx.api('/api/backup')))),'primary'),button('Import backup','Upload',()=>choose('.json',async f=>{const data=await jsonFile(f,75*1024*1024);if(data.format!=='aerium.workspace.v1'||!Array.isArray(data.records))throw Error('Unsupported workspace backup');question('Merge '+data.records.length+' records?',{text:'Matching keys will be replaced. Reload the desktop after importing settings or game saves.',action:async()=>{const r=await ctx.api('/api/backup',{method:'POST',body:data});ctx.notify('Imported '+r.imported+' records.');}},'Merge backup',ctx);},ctx)))),box('Full offline backup',el('p',{text:'Stop the server, then run this command from the project directory. Keep the resulting archive private.'}),el('code',{text:'python scripts/backup.py create /path/to/private-backup.zip'})));return;
 }
 if(id==='extension-manager'){
  const installed=box('Installed extensions'),example={format:'aerium.checklist.v1',id:'ext-field-notes',name:'Field notes',permissions:['own-storage'],items:['Choose a location','Record an observation','Write a field summary']};
  function approve(e){if(!validExtension(e))throw Error("Invalid checklist manifest or unsupported permission");question('Install '+e.name+'?',{text:'Permission requested: save checkmarks in this extension’s local workspace record. Installing the same ID updates the existing manifest.',action:async()=>{await ctx.shared('extensions').set(e.id,e);await system.refreshExtensions();await draw();ctx.notify('Extension installed');}},'Approve & install',ctx);}
  async function draw(){installed.replaceChildren(el('h2',{text:'Installed extensions'}));for(const a of system.apps().filter(a=>a.extension)){installed.append(el('div',{class:'sys-field'},button(a.name,'ClipboardList',()=>ctx.open(a.id)),button('Remove','Trash2',()=>question('Remove '+a.name+'?',{text:'Remove the manifest and saved checkmarks.',action:async()=>{await ctx.shared('extensions').del(a.id);await ctx.shared(a.id).del('checked');await system.refreshExtensions();await draw();}},'Remove',ctx))));}if(installed.children.length===1)installed.append(el('p',{text:'No extensions installed.'}));}
  frame('Blocks','Install declarative checklist apps with access to their own saved checkmarks.',installed,box('Add a checklist',el('div',{class:'sys-actions'},button('Install Field notes','Plus',()=>approve(example),'primary'),button('Import manifest','Upload',()=>choose('.json',async f=>approve(await jsonFile(f,40000)),ctx)),button('Download example','Download',()=>download('field-notes.json',JSON.stringify(example,null,2))))));await draw();return;
 }
 const extension=system.apps().find(a=>a.id===id)?.extension;
 if(extension){let checked=new Set(await ctx.store.get('checked',[]));const list=box('Checklist');extension.items.forEach((value,i)=>list.append(field(value,tick(value,checked.has(i),act(ctx,async yes=>{yes?checked.add(i):checked.delete(i);await ctx.store.set('checked',[...checked]);})))));frame('ClipboardList','Installed local extension.',list);return;}
 throw Error('Unsupported system application');
}
