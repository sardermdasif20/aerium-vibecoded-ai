import {mountChat} from './chat.js?v=1.4.2';
import {models,arena,lab,timeline} from './labs.js';
import {research} from './research.js';
import {setup,h,btn,title,field,download,providerPicker,generate,uid} from './common.js';

async function artifact(root,ctx){
 const main=setup(root),source=h('textarea',{rows:21,'aria-label':'HTML source'}),picker=ctx.id==='build-anything'?await providerPicker(ctx):null;
 const preview=h('iframe',{title:'Restricted artifact preview',sandbox:''});
 const initial=await ctx.store.get('html','<main><h1>Tidal notebook</h1><p>Edit this page and update the preview.</p></main>');
 source.value=initial;
 const refresh=()=>{
  const parsed=document.createElement('template');parsed.innerHTML=source.value;
  for(const node of parsed.content.querySelectorAll('base,link,meta,form,script,iframe,object,embed,svg,math,video,audio'))node.remove();
  for(const node of parsed.content.querySelectorAll('*'))for(const attr of [...node.attributes]){
   if(/^on|^src|href|action/i.test(attr.name))node.removeAttribute(attr.name);
  }
  preview.srcdoc='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; form-action \'none\'"><body>'+parsed.innerHTML;
 };
 const prompt=h('textarea',{rows:3,'aria-label':'Describe the page'}),output=h('p',{role:'status'});
 const generateButton=btn('Generate HTML',async()=>{
  if(!prompt.value.trim())throw Error('Describe the page first.');
  try{const answer=await generate(picker.get(),[{role:'user',content:prompt.value}],{signal:ctx.signal,instructions:'Return only a standalone HTML document using HTML and inline CSS. Generated scripts and external resources are unavailable in preview.'});source.value=answer.content.trim().replace(/^```html\s*|\s*```$/gi,'');refresh();}
  catch(e){output.textContent=e.message;}
 });
 main.append(title(ctx.name,'Create, save and export local HTML. The preview runs without scripts or network access.'),
 picker?h('section',{class:'in-plate'},picker.el,field('Describe the page',prompt),generateButton,output):null,
 h('div',{class:'in-tools'},btn('Update preview',refresh,'primary'),btn('Save revision',()=>ctx.store.set('html',source.value)),btn('Export HTML',()=>download('aerium-artifact.html',source.value,'text/html'))),
 h('div',{class:'in-pair'},source,preview));
 refresh();
}
export async function mount(root,ctx){
 switch(ctx.id){
  case 'ai-chat':return mountChat(root,ctx);
  case 'deep-thinking':return mountChat(root,ctx,'Deep Thinking');
  case 'ai-tutor':return mountChat(root,ctx,'Study');
  case 'model-manager':return models(root,ctx);
  case 'deep-research':return research(root,ctx);
  case 'ai-council':return arena(root,ctx,true);
  case 'model-arena':return arena(root,ctx,false);
  case 'agents':case 'custom-assistants':case 'prompt-lab':return lab(root,ctx,ctx.id);
  case 'project-time-machine':return timeline(root,ctx);
  case 'artifacts':case 'build-anything':return artifact(root,ctx);
 }
}
