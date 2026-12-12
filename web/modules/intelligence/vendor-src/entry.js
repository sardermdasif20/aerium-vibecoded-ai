import MarkdownIt from "markdown-it";
import DOMPurify from "dompurify";
import katex from "katex";
import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import python from "highlight.js/lib/languages/python";
import xml from "highlight.js/lib/languages/xml";
import css from "highlight.js/lib/languages/css";
import json from "highlight.js/lib/languages/json";
import sql from "highlight.js/lib/languages/sql";
for (const [name, syntax] of Object.entries({javascript, python, xml, css, json, sql})) hljs.registerLanguage(name, syntax);
const md=new MarkdownIt({html:false,linkify:false,typographer:false,highlight(source, language) {
  if (source.length < 40000 && hljs.getLanguage(language)) return hljs.highlight(source,{language}).value;
  return "";
}});
md.disable("image");
md.inline.ruler.before("escape","math",(state,silent)=>{
  if(state.src[state.pos]!=="$") return false;
  const sep=state.src[state.pos+1]==="$"?"$$":"$";
  const end=state.src.indexOf(sep,state.pos+sep.length);
  if(end<0||end===state.pos+sep.length||end-state.pos>1200) return false;
  if(!silent){
    const token=state.push("math","",0);
    token.content=state.src.slice(state.pos+sep.length,end);
    token.block=sep==="$$";
  }
  state.pos=end+sep.length;return true;
});
md.renderer.rules.math=(tokens,i)=>katex.renderToString(tokens[i].content,{output:"mathml",throwOnError:false,displayMode:tokens[i].block,trust:false,maxExpand:200});
export function renderMarkdown(text){
  return DOMPurify.sanitize(md.render(text),{USE_PROFILES:{html:true,mathMl:true},FORBID_TAGS:["img","style","form","input"],FORBID_ATTR:["style"]});
}
