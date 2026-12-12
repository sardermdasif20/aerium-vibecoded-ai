import {icon} from '../../core/ui.js';
import {setup,h,btn,field,pick,uid,openFile,toBase64,documentText,snippets,providerPicker,controller,generate,prose,jsonFile,download} from './common.js';

const chatStyle=new URL('./chat.css?v=1.4.2',import.meta.url).href;
function addChatStyle(){
  if(!document.querySelector('link[data-chat-style]'))document.head.append(h('link',{rel:'stylesheet',href:chatStyle,'data-chat-style':''}));
}
function tool(label,glyph,action,kind='',iconOnly=false){
  const button=btn(label,action,kind);
  button.replaceChildren(icon(glyph,16));
  if(!iconOnly)button.append(h('span',{},label));
  button.setAttribute('aria-label',label);
  if(iconOnly)button.title=label;
  return button;
}
const starters=[
  {icon:'FilePenLine', title:'Write a first draft', text:'Start an email, proposal, or outline', prompt:'Help me write a first draft for '},
  {icon:'ListChecks', title:'Make a plan', text:'Turn an idea into concrete steps', prompt:'Break this goal into practical steps: '},
  {icon:'BookOpen', title:'Learn something', text:'Get a clear explanation', prompt:'Explain this topic in plain language: '}
];

const modes=['Quick','Deep Thinking','Research','Creative','Developer','Study','Translate'];
const fresh=()=>({id:uid(),title:'New conversation',folder:'',messages:[],pinned:false});
function importChat(raw){
  const o=JSON.parse(raw);
  if(!Array.isArray(o.messages)||o.messages.length>200 || o.messages.some(m=>!['user','assistant'].includes(m.role)||typeof m.content!=='string'||m.content.length>80000))throw Error('Choose a valid exported conversation with up to 200 messages.');
  return {...fresh(),title:String(o.title||'Imported chat').slice(0,100),folder:String(o.folder||'').slice(0,80),messages:o.messages.map(m=>({role:m.role,content:m.content,bookmarked:!!m.bookmarked}))};
}
async function workspaceProblem(ctx,error){
  try{
    await ctx.api('/api/health',{signal:AbortSignal.any([ctx.signal,AbortSignal.timeout(3500)])});
    return {
      title:'Chat data couldn’t load',
      detail:'The workspace is reachable, but a chat request failed'+(error.status?' (HTTP '+error.status+')':'')+'. Retry here, or restart AERIUM if the problem persists.'
    };
  }catch{
    return {
      title:'AERIUM’s local service is unavailable',
      detail:'On Windows Portable, open AERIUM.exe and use the browser tab it opens. If the launcher says it is already running, return to its window and select Yes to reopen the current address.'
    };
  }
}

export async function mountChat(root,ctx,defaultMode='Quick'){
  addChatStyle();
  let cleanup;
  async function connect(){
    let initial;
    try{
      const db=ctx.shared('conversations');
      const [picker,items,assistants]=await Promise.all([
        providerPicker(ctx),db.list(),ctx.shared('custom-assistants').list()
      ]);
      initial={db,picker,items,assistants};
    }catch(error){
      if(ctx.signal.aborted)return;
      const {title,detail}=await workspaceProblem(ctx,error);
      if(ctx.signal.aborted)return;
      const main=setup(root);main.classList.add('chat-workspace','chat-unavailable');
      const feedback=h('p',{class:'chat-recovery-feedback',role:'status'});
      const retry=tool('Retry connection','RefreshCw',async event=>{
        const trigger=event.currentTarget;
        trigger.disabled=true;feedback.textContent='Checking the workspace connection…';
        try{await connect();}finally{trigger.disabled=false;}
      },'primary');
      main.append(h('section',{class:'chat-recovery',role:'status'},
        h('div',{class:'chat-emblem','aria-hidden':'true'},icon('WifiOff',24)),
        h('h2',{},title),h('p',{},detail),h('div',{class:'chat-settings-buttons'},retry),feedback));
      return;
    }
    if(!ctx.signal.aborted)cleanup=await connectedChat(root,ctx,defaultMode,initial);
  }
  await connect();
  return ()=>cleanup?.();
}

async function connectedChat(root,ctx,defaultMode,{db,picker,items,assistants}){
  const main=setup(root);main.classList.add('chat-workspace');
  let active=fresh(),privateMode=false,busy=false,ctl=null,pages=[],media=null,editing=null;
  const stage=h('section',{class:'in-chat-body','aria-label':'Conversation messages'}), threadView=h('div',{class:'chat-thread'});
  stage.append(threadView);
  const list=h('div',{class:'in-list'}),sidebar=h('aside',{class:'in-sidebar',id:'chat-history-'+uid(),'aria-label':'Chat history'}),filter=h('input',{type:'search',placeholder:'Search chats','aria-label':'Search conversations'});
  const draft=h('textarea',{placeholder:'Message Aerium…',rows:2,'aria-label':'Message'});
  const choice=pick(modes.map(v=>[v,v]),defaultMode), instructions=h('textarea',{rows:2,placeholder:'Tone, language or response format','aria-label':'Custom instructions'});
  const assistant=pick([['','Personal instructions'],...assistants.filter(a=>a.value?.instructions).map(a=>[a.key,a.value.name||a.key])]);
  assistant.onchange=()=>{instructions.value=assistants.find(x=>x.key===assistant.value)?.value.instructions||'';};
  const mem=h('input',{type:'checkbox'}),project=h('input',{placeholder:'Optional project','aria-label':'Memory project filter'}),temp=h('input',{type:'number',min:0,max:2,step:.1,value:.6}),max=h('input',{type:'number',min:1,max:8192,value:1024});
  const priv=h('input',{type:'checkbox'}),attached=h('small',{class:'in-status'}),folder=h('input',{placeholder:'Folder','aria-label':'Conversation folder',maxlength:80});
  const connection=h('p',{class:'in-connection',role:'status'});
  const retry=tool('Retry','RefreshCw',()=>send(true));retry.hidden=true;
  const submit=tool('Send message','ArrowUp',send,'primary chat-send',true);
  const stop=tool('Stop generating','Square',()=>ctl?.abort(),'chat-stop',true);stop.hidden=true;
  const starting=tool('New chat','Plus',async()=>{if(busy)return;await switchTo(fresh());setHistory(false);draft.focus();},'chat-new');
  const currentTitle=h('h2',{class:'chat-current'},'New chat'),privateTag=h('span',{class:'chat-private',hidden:true},icon('LockKeyhole',13),'Private');
  let portableStatus,modelTimer;
  const modelText=h('span',{class:'chat-model-name'},'Connect model');
  const modelState=h('i',{class:'chat-status-dot','aria-hidden':'true'});
  const modelButton=btn('Model settings',()=>showSettings('model'),'chat-model');
  modelButton.replaceChildren(modelState,modelText,icon('ChevronDown',14));
  modelButton.setAttribute('aria-label','Model settings');
  const historyMenu=tool('Chat history','PanelLeft',()=>setHistory(historyMenu.getAttribute('aria-expanded')!=='true'),'chat-history-toggle',true);
  historyMenu.setAttribute('aria-expanded','false');
  historyMenu.setAttribute('aria-controls',sidebar.id);
  function setHistory(open){
    main.classList.toggle('chat-history-open',open);
    historyMenu.setAttribute('aria-expanded',String(open));
  }
  function updateHeader(){
    currentTitle.textContent=active.messages.length?active.title:'New chat';
    privateTag.hidden=!privateMode;
    const model=picker.model.value.trim();
    const bundled=picker.provider.value==='llamacpp'&&model==='aerium-local'&&portableStatus?.active;
    modelText.textContent=bundled?(portableStatus.active==='quality'?portableStatus.name:'Starter model'):model||'Connect model';
  }
  const scrollEnd=()=>{stage.scrollTop=stage.scrollHeight;};
  const followStream=()=>stage.scrollHeight-stage.scrollTop-stage.clientHeight<110;
  const load=(key)=>items.find(x=>x.key===key)?.value;
  function showList(){
    const q=filter.value.toLowerCase();
    const matches=items.filter(x=>x.value?.messages && [x.value.title,x.value.folder,...x.value.messages.map(m=>m.content)].join(' ').toLowerCase().includes(q)).sort((a,b)=>Number(!!b.value.pinned)-Number(!!a.value.pinned)||String(b.updated_at).localeCompare(String(a.updated_at)));
    list.replaceChildren(...matches.map(x=>{
      const item=btn(x.value.title,async()=>{if(busy)return;await switchTo(structuredClone(load(x.key)));setHistory(false);},'chat-history-item');
      item.setAttribute('aria-current',x.key===active.id?'true':'false');
      item.replaceChildren(icon(x.value.pinned?'Pin':'MessageSquare',15),
        h('span',{},h('strong',{},x.value.title||'Untitled chat'),x.value.folder?h('small',{},x.value.folder):null));
      return item;
    }));
    if(!matches.length)list.append(h('p',{class:'chat-history-empty'},q?'No matching chats.':'Your saved chats will appear here.'));
    updateHeader();
  }
  async function save(){
    if(privateMode)return;
    const now=new Date().toISOString();
    await db.set(active.id,active);
    const i=items.findIndex(x=>x.key===active.id);
    const row={key:active.id,value:structuredClone(active),updated_at:now};if(i<0)items.unshift(row);else items[i]=row;
    showList();
  }
  async function switchTo(value){
    if(busy)return;
    retry.hidden=true;active=value;folder.value=value.folder||'';clearAttachment();editing=null;draft.value='';
    if(items.some(x=>x.key===value.id)){privateMode=false;priv.checked=false;}
    showList();await paint();
  }
  function metrics(m){
    if(!m.model)return '';
    const count=m.usage?.completion_tokens??m.usage?.eval_count??m.usage?.output_tokens??m.usage?.candidatesTokenCount;
    return ' · '+m.model+(m.seconds!=null?' · '+m.seconds+' s':'')+(count!=null?' · '+count+' output tokens':'');
  }
  async function paint(){
    threadView.replaceChildren();
    main.classList.toggle('chat-is-empty',!active.messages.length);
    updateHeader();
    if(!active.messages.length){
      const orbit=h('div',{class:'chat-emblem','aria-hidden':'true'},icon('Sparkles',31));
      const cards=starters.map(({icon:glyph,title,text,prompt})=>{
        const card=btn(title,()=>{draft.value=prompt;draft.focus();},'chat-starter');
        card.setAttribute('aria-label',title);
        card.setAttribute('aria-description',text);
        card.replaceChildren(h('span',{class:'chat-starter-icon'},icon(glyph,19)),h('strong',{},title),h('small',{},text));
        return card;
      });
      threadView.append(h('div',{class:'chat-welcome'},orbit,h('h1',{},defaultMode==='Study'?'What are you learning?':'What are we working on?'),
        h('p',{},'Write, plan, and explore ideas with Aerium.'),h('div',{class:'chat-starters'},cards)));
      return;
    }
    for(const [i,m] of active.messages.entries()){
      const text=h('div',{class:'in-prose'});
      const actions=h('div',{class:'chat-message-actions'}), more=h('details',{class:'chat-message-more'}), menu=h('div',{class:'chat-more-menu'});
      more.append(h('summary',{'aria-label':'More message actions',title:'More message actions'},icon('Ellipsis',18)),menu);
      if(m.role==='assistant'){
        actions.append(tool('Copy response','Copy',async()=>{await navigator.clipboard.writeText(m.content);ctx.notify('Response copied');},'chat-inline-action',true));
        if(!privateMode){
          menu.append(btn('Send to Writer',async()=>{
            await ctx.shared('writer-drafts').set(uid(),{title:active.title.slice(0,200),text:m.content.slice(0,180000)});
            ctx.notify('Draft saved to Writer’s AI Drafts');ctx.open('writer');
          },'quiet'));
          menu.append(btn('Create task',()=>taskDraft(m.content),'quiet'));
        }
        menu.append(btn(m.bookmarked?'★ Saved':'☆ Bookmark',async()=>{m.bookmarked=!m.bookmarked;await save();await paint();},'quiet'));
        if(!privateMode)menu.append(btn('Save to memory',async()=>{await ctx.shared('memory-galaxy').set(uid(),{title:active.title,text:m.content,project:project.value});ctx.notify('Memory saved');},'quiet'));
      }else menu.append(btn('Edit & branch',()=>{if(busy)return;editing=i;draft.value=m.content;draft.focus();},'quiet'));
      menu.append(btn('Branch here',async()=>{if(busy)return;const branch={...structuredClone(active),id:uid(),title:active.title+' · branch',messages:active.messages.slice(0,i+1)};await switchTo(branch);await save();},'quiet'));
      actions.append(more);
      const article=h('article',{class:'in-bubble '+m.role},
        h('div',{class:'chat-message-author'},m.role==='assistant'?h('span',{class:'chat-avatar'},icon('Sparkles',14)):null,
          h('strong',{},m.role==='user'?'You':'Aerium'),metrics(m)?h('small',{},metrics(m).slice(3)):null),text,actions);
      threadView.append(article);
      if(m.role==='assistant')await prose(text,m.content);else text.textContent=m.content;
      if(m.media)text.append(h('em',{},' Attached '+m.media.mime));
    }
    scrollEnd();
  }
  function taskDraft(content){
    const name=h('input',{'aria-label':'Task title',maxlength:150,value:active.title.slice(0,150)});
    const notes=h('textarea',{'aria-label':'Task notes',rows:5,value:content.slice(0,6000)});
    const due=h('input',{type:'date','aria-label':'Task due date'});
    const form=h('section',{class:'in-plate in-task-draft'},h('h3',{},'Review a new task'),field('Title',name),field('Due date',due),field('Notes',notes));
    form.append(h('div',{class:'in-tools'},btn('Save task',async event=>{
      if(!name.value.trim())throw Error('Enter a task title.');
      const trigger=event.currentTarget;
      trigger.disabled=true;
      try{await ctx.shared('tasks').set(uid(),{title:name.value.trim(),date:due.value,priority:'Normal',notes:notes.value,done:false});}
      catch(error){trigger.disabled=false;throw error;}
      dialog.close();ctx.notify('Task saved');
    },'primary'),btn('Cancel',()=>dialog.close())));
    const dialog=h('dialog',{class:'chat-settings-dialog','aria-label':'Create task'},form);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    main.append(dialog);dialog.showModal();name.focus();
  }
  async function send(regenerate=false){
    if(busy)return;
    const again=regenerate===true, input=draft.value.trim();
    if(!again&&!input&&!media&&!pages.length){draft.focus();return;}
    if(!again&&input.length>80000){connection.textContent='Keep your message within 80,000 characters.';return;}
    let snapshot;
    busy=true;ctl=controller(ctx);submit.disabled=true;stop.hidden=false;retry.hidden=true;
    try{
      if(!picker.model.value)await picker.connectLocal();
      if(ctl.signal.aborted)return;
      const target=picker.get();
      const thread=structuredClone(active);
      if(again&&thread.messages.at(-1)?.role==='assistant')thread.messages.pop();
      if(again&&thread.messages.at(-1)?.role!=='user')throw Error('Send a message first.');
      if(!again){
        if(editing!=null){
          thread.id=uid();thread.title+=' · branch';thread.messages=thread.messages.slice(0,editing);
        }
        const text=input||'Summarize the attached material and list key points.';
        const sources=pages.length?snippets(pages,input,6).map((p,i)=>'[D'+(i+1)+'] '+p.title+'\n'+p.text).join('\n\n'):'';
        thread.messages.push({role:'user',content:text,...(media?{media}:{}),...(sources?{sources}:{})});
        if(thread.title==='New conversation')thread.title=(input||'Attached material').slice(0,56);
        const previous=active;
        active=thread;
        try{await save();}catch(error){active=previous;throw error;}
        draft.value='';clearAttachment();editing=null;
      }
      snapshot=thread;
      let references=thread.messages.at(-1)?.sources||'';
      if(mem.checked&&!privateMode){
        const memories=(await ctx.shared('memory-galaxy').list()).map(x=>x.value).filter(x=>x&&typeof x.text==='string'&&(!project.value||x.project===project.value));
        references+='\n'+snippets(memories,input||thread.messages.at(-1).content,5).map(x=>'Memory: '+x.title+'\n'+x.text.slice(0,1800)).join('\n');
      }
      await paint();ctx.setOrb?.('generating');setStatus('Generating with '+target.model+'…','working');
      const live=h('div',{class:'in-prose'});
      const message=h('article',{class:'in-bubble assistant'},h('div',{class:'chat-message-author'},h('span',{class:'chat-avatar'},icon('Sparkles',14)),h('strong',{},'Aerium')),live);
      live.textContent='Thinking…';threadView.append(message);scrollEnd();
      const messages=[];let count=0,images=0;
      for(const m of thread.messages.slice(-32).reverse()){
        if(count+m.content.length>100000&&messages.length)break;
        const att=m.media&&images++<2?{media:m.media}:{};
        messages.unshift({role:m.role,content:m.content,...att});count+=m.content.length;
      }
      const result=await generate(target,messages,{signal:ctl.signal,mode:choice.value,instructions:instructions.value,context:references.slice(0,48000),temperature:Number(temp.value),max_tokens:Number(max.value),onText:t=>{const follow=followStream();live.textContent=t;if(follow)scrollEnd();}});
      thread.messages.push({role:'assistant',content:result.content,model:result.model,provider:result.provider,usage:result.usage,seconds:result.seconds});
      active=thread;await save();await paint();
      setStatus(result.omitted_messages?'Response complete · Earlier turns exceeded the local model’s context.':'Response complete','ready');ctx.sound?.('complete');
    }catch(error){
      if(ctx.signal.aborted)return;
      await paint();
      if(error.name==='TypeError'&&/fetch|network|load/i.test(error.message)){
        const problem=await workspaceProblem(ctx,error);
        if(!ctx.signal.aborted)setStatus(problem.title+'. '+problem.detail,'error');
      }else setStatus(error.name==='AbortError'?'Generation stopped.':error.message,error.name==='AbortError'?'ready':'error');
      retry.hidden=!snapshot;
    }finally{busy=false;ctl?.abort();ctl=null;submit.disabled=false;stop.hidden=true;ctx.setOrb?.('idle');}
  }
  priv.onchange=async()=>{if(busy){priv.checked=privateMode;return;}privateMode=priv.checked;await switchTo(fresh());mem.checked=false;mem.disabled=privateMode;};
  folder.onchange=async()=>{active.folder=folder.value.trim();if(active.messages.length)await save();};
  filter.oninput=showList;
  draft.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit.click();}};
  const removeAttachment=tool('Remove attachment','X',clearAttachment,'chat-remove-file',true);
  const attachment=h('div',{class:'chat-attachment',hidden:true},icon('File',14),attached,removeAttachment);
  function clearAttachment(){media=null;pages=[];attached.textContent='';attachment.hidden=true;}
  const add=tool('Attach file','Paperclip',()=>openFile('.txt,.md,.csv,.json,.pdf,.png,.jpg,.jpeg,.webp,.wav,.mp3,.mp4',async file=>{
    if(busy)return;
    const target=active.id;
    if(/^(image|audio|video)\//.test(file.type)){
      const data=await toBase64(file);if(target!==active.id||busy)return;
      clearAttachment();media={mime:file.type==='audio/mpeg'?'audio/mp3':file.type==='audio/x-wav'?'audio/wav':file.type,data};
    }else{
      const document=await documentText(ctx,file);if(target!==active.id||busy)return;
      clearAttachment();pages=document;
    }
    attached.textContent=file.name;attachment.hidden=false;
  },false,main),'chat-attach',true);
  const importButton=tool('Import chat','Upload',()=>openFile('.json',async f=>{
    if(busy)return;
    if(f.size>2e6)throw Error('Import limit is 2 MB.');
    privateMode=false;priv.checked=false;await switchTo(importChat(await f.text()));await save();setHistory(false);
  },false,main),'chat-import');
  sidebar.append(h('div',{class:'chat-history-head'},starting,h('label',{class:'chat-search'},icon('Search',15),filter)),
    h('div',{class:'chat-history-label'},'Conversations'),list,h('div',{class:'chat-history-footer'},importButton));

  const setupHelp=h('details',{class:'chat-setup-help'},
    h('summary',{},'Set up a local model'),
    h('p',{},'On Windows, run ',h('code',{},'.\\setup-ai.cmd'),' in PowerShell from your AERIUM folder. It starts Ollama and downloads a model.'),
    h('p',{},'On macOS or Linux, start Ollama and run ',h('code',{},'ollama pull qwen2.5:1.5b'),'.'),
    h('p',{},'For hosted providers, set your API key in the server’s .env file.'));
  const modelFeedback=h('p',{class:'chat-model-feedback',role:'status'});
  const connect=tool('Connect local model','Zap',async event=>{
    const control=event.currentTarget;control.disabled=true;
    modelFeedback.textContent='Looking for local models…';
    try{
      const found=await picker.connectLocal(true);
      modelFeedback.textContent=found?'Local model connected.':picker.state.textContent;
      setStatus(modelFeedback.textContent,found?'ready':'error');
      setupHelp.open=!found;
      if(found)settings.close();
    }finally{control.disabled=false;}
  },'primary');
  const qualityFeedback=h('p',{class:'chat-model-feedback',role:'status'});
  const qualityProgress=h('progress',{'aria-label':'Local model download progress',hidden:true});
  const qualityIntro=h('p',{},'Download Qwen2.5 1.5B for better instructions and clearer replies. It runs offline after a one-time download of about 924 MB.');
  const installQuality=tool('Download better model','Download',async event=>{
    const button=event.currentTarget;
    button.disabled=true;
    try{
      await ctx.api('/api/intelligence/portable-model/install',{method:'POST',body:{},signal:ctx.signal});
      await refreshQuality();
    }catch(error){qualityFeedback.textContent=error.message;button.disabled=false;}
  },'primary');
  const qualityCard=h('section',{class:'chat-quality-card',hidden:true},
    h('h3',{},'Local model upgrade'),qualityIntro,qualityProgress,qualityFeedback,
    h('div',{class:'chat-settings-buttons'},installQuality));
  const qualityShortcut=tool('Improve local AI','Zap',()=>showSettings('quality'),'chat-quality-shortcut');
  qualityShortcut.hidden=true;
  async function refreshQuality(){
    clearTimeout(modelTimer);
    try{
      const data=await ctx.api('/api/intelligence/portable-model',{signal:ctx.signal});
      if(!data.available||ctx.signal.aborted)return;
      portableStatus=data;
      updateHeader();
      qualityCard.hidden=false;
      qualityShortcut.hidden=data.active==='quality';
      qualityShortcut.querySelector('span').textContent=data.restart_required?'Model ready':'Improve local AI';
      qualityShortcut.setAttribute('aria-label',qualityShortcut.querySelector('span').textContent);
      qualityProgress.hidden=!data.downloading;
      qualityProgress.max=data.bytes;
      qualityProgress.value=data.downloaded;
      qualityProgress.setAttribute("aria-valuetext",Math.floor(data.downloaded/data.bytes*100)+" percent");
      installQuality.hidden=data.installed;
      installQuality.disabled=data.downloading;
      const label=data.downloaded&&!data.installed?'Resume download':'Download better model';
      installQuality.querySelector('span').textContent=label;
      installQuality.setAttribute('aria-label',label);
      let message='';
      if(data.active==='quality')message=data.name+' is running locally.';
      else if(data.load_failed)message='The upgraded model could not start. The starter model is still available. See data/launcher.log for details.';
      else if(data.restart_required)message='Download complete. Stop AERIUM in its launcher window, then open AERIUM.exe again to use the upgraded model.';
      else if(data.error)message=data.error;
      else if(data.downloading)message=qualityFeedback.textContent||'Downloading the model. You can keep chatting while it downloads.';
      if(qualityFeedback.textContent!==message)qualityFeedback.textContent=message;
      if(data.downloading)modelTimer=setTimeout(refreshQuality,1300);
    }catch(error){
      if(!ctx.signal.aborted&&portableStatus?.downloading)modelTimer=setTimeout(refreshQuality,3000);
    }
  }
  const modelSection=h('section',{class:'chat-settings-section'},h('h3',{},'Model'),picker.el,
    h('div',{class:'chat-settings-buttons'},connect),modelFeedback,qualityCard,setupHelp);
  const advanced=h('details',{class:'chat-advanced'},
    h('summary',{},'Advanced options'),
    h('div',{class:'chat-settings-fields'},field('Mode',choice),field('Assistant',assistant),
      field('Temperature',temp),field('Output token limit',max),field('Folder',folder)),
    field('Custom instructions',instructions),
    h('div',{class:'chat-settings-checks'},field('Temporary private chat',priv),field('Include saved memories',mem),field('Memory project filter',project)));
  const conversationActions=h('details',{class:'chat-advanced'},h('summary',{},'Manage conversation'),
    h('div',{class:'chat-settings-buttons'},
      btn('Pin / unpin',async()=>{if(busy)return;active.pinned=!active.pinned;if(active.messages.length)await save();}),
      btn('Export JSON',()=>jsonFile('conversation.json',active)),
      btn('Export Markdown',()=>download('conversation.md','# '+active.title+'\n\n'+active.messages.map(message=>'## '+(message.role==='user'?'You':'Aerium')+'\n\n'+message.content).join('\n\n'),'text/markdown')),
      btn('Delete chat',async()=>{if(busy||!confirm('Delete this conversation and its saved revisions?'))return;
        if(!privateMode){await db.del(active.id);const i=items.findIndex(x=>x.key===active.id);if(i>=0)items.splice(i,1);}
        await switchTo(fresh());settings.close();
      })));
  const settings=h('dialog',{class:'chat-settings-dialog','aria-labelledby':sidebar.id+'-settings'},
    h('div',{class:'chat-dialog-toolbar'},h('h2',{id:sidebar.id+'-settings'},'Chat settings'),
      tool('Close chat settings','X',()=>settings.close(),'chat-icon-button',true)),modelSection,advanced,conversationActions);
  settings.addEventListener('close',updateHeader);
  picker.provider.addEventListener('change',()=>{updateHeader();setStatus('Model selection updated.','idle');});
  picker.model.addEventListener('change',()=>{updateHeader();setStatus('Model selection updated.','idle');});
  function showSettings(section){
    if(section==='advanced')advanced.open=true;
    if(section==='setup')setupHelp.open=true;
    if(!settings.open)settings.showModal();
    if(section==='quality')qualityCard.scrollIntoView({block:'nearest'});
  }
  function setStatus(message,state='idle'){
    connection.textContent=message;
    main.dataset.connection=state;
    updateHeader();
  }
  const helpButton=tool('Set up AI','CircleHelp',()=>showSettings('setup'),'chat-setup-button');
  const header=h('header',{class:'chat-top'},
    h('div',{class:'chat-top-title'},historyMenu,currentTitle,privateTag),
    h('div',{class:'chat-top-actions'},modelButton,tool('Chat settings','Settings2',()=>showSettings('advanced'),'chat-icon-button',true)));
  const composer=h('div',{class:'in-composer'},
    h('div',{class:'chat-composer-box'},attachment,draft,
      h('div',{class:'chat-compose-actions'},add,h('span',{class:'chat-keyboard-hint'},'Enter to send · Shift+Enter for a new line'),stop,submit)),
    h('div',{class:'chat-status-line'},connection,retry,helpButton,qualityShortcut));
  main.append(sidebar,h('div',{class:'in-chat-main'},header,stage,composer),
    h('button',{class:'chat-history-backdrop',type:'button','aria-label':'Close chat history',onclick:()=>setHistory(false)}),settings);
  main.addEventListener('keydown',e=>{if(e.key==='Escape'&&main.classList.contains('chat-history-open')){setHistory(false);historyMenu.focus();}});
  showList();await paint();
  refreshQuality();
  if(['ollama','llamacpp'].includes(picker.provider.value)){
    setStatus('Looking for an installed local model…','working');
    picker.connectLocal().then(found=>{
      if(!ctx.signal.aborted&&!busy&&connection.textContent.startsWith('Looking')){
        setStatus(found?'Local model connected.':picker.state.textContent,found?'ready':'error');
      }
    });
  }else if(!picker.model.value)setStatus('Choose a model to start chatting.','error');
  return ()=>{clearTimeout(modelTimer);ctl?.abort();if(settings.open)settings.close();};
}
