import {el,button,field,input,area,select,bar,panel,heading,persisted,nativeExport,downloadText,chooseFile,fileB64,endpoint,table,chart,parseCSV,csv} from "./ui.js";

export function colName(n){let out="";for(n++;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;}
function cellPosition(ref){const parts=/^([A-Z]+)([1-9]\d*)$/.exec(ref);return [+parts[2]-1,[...parts[1]].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1];}
export function evaluator(rows){
 const cache=new Map(),active=new Set();let visits=0;
 function cell(r,c){
  const key=r+","+c;if(cache.has(key))return cache.get(key);
  if(active.has(key))throw Error("#CYCLE!");
  if(active.size>100 || ++visits>250000)throw Error("#LIMIT!");
  const raw=String(rows[r]?.[c]??"");
  if(!raw.startsWith("=")){const n=Number(raw);return raw.trim()&&Number.isFinite(n)?n:raw;}
  active.add(key);
  try{
   const formula=raw.slice(1).trim().toUpperCase();
   const range=/^(SUM|MIN|MAX|COUNT|AVERAGE)\(([A-Z]{1,2}[1-9]\d{0,3}):([A-Z]{1,2}[1-9]\d{0,3})\)$/.exec(formula);
   let val;
   if(range){
    const [r1,c1]=cellPosition(range[2]),[r2,c2]=cellPosition(range[3]);if((r2-r1+1)*(c2-c1+1)>10000||r1>r2||c1>c2)throw Error("#RANGE!");
    const nums=[];for(let i=r1;i<=r2;i++)for(let j=c1;j<=c2;j++){const v=cell(i,j);if(typeof v==="number")nums.push(v);}
    const sum=nums.reduce((a,b)=>a+b,0);val=range[1]==="COUNT"?nums.length:range[1]==="SUM"?sum:range[1]==="AVERAGE"?sum/nums.length:range[1]==="MIN"?Math.min(...nums):Math.max(...nums);
   }else{
    const op=/^([A-Z]{1,2}[1-9]\d{0,3})\s*([*+/\-])\s*([A-Z]{1,2}[1-9]\d{0,3}|\d+(?:\.\d+)?)$/.exec(formula);
    if(!op)throw Error("#FORMULA!");
    const a=Number(cell(...cellPosition(op[1]))),b=Number(/^\d/.test(op[3])?op[3]:cell(...cellPosition(op[3])));val=op[2]==="+"?a+b:op[2]==="-"?a-b:op[2]==="*"?a*b:a/b;
   }if(!Number.isFinite(val))throw Error("#VALUE!");cache.set(key,val);return val;
  }finally{active.delete(key);}
 }
 return (r,c)=>{try{return cell(r,c);}catch(e){return e.message;}};
}
const starter=()=>({title:"Field budget",rows:[["Item","Quantity","Unit cost","Total"],["Materials","3","12","=B2*C2"],["Transport","2","8.5","=B3*C3"],["Supplies","4","5","=B4*C4"]]});
async function importFile(d,file){
 if(!file)throw Error("Choose a dataset.");
 if(file.size>5500000)throw Error("Choose a smaller dataset.");
 if(file.name.toLowerCase().endsWith(".xlsx"))return (await endpoint("/sheets/import",{content:await fileB64(file)},d.ctx.signal)).rows;
 const raw=await file.text();
 if(file.name.toLowerCase().endsWith(".json")){
  const value=JSON.parse(raw);
  if(!Array.isArray(value)||!value.length)throw Error("JSON must contain a nonempty array.");
  let rows=value;
  if(!Array.isArray(value[0])){
   if(!value.every(v=>v && typeof v==="object"&&!Array.isArray(v)))throw Error("Choose an array of records.");
   const keys=[...new Set(value.flatMap(Object.keys))];
   rows=[keys,...value.map(obj=>keys.map(k=>obj[k]??""))];
  }
  if(rows.length>2000||rows.some(r=>!Array.isArray(r)||r.length>64||r.some(c=>String(c).length>2048)))throw Error("Dataset exceeds size limits.");
  return rows.map(r=>r.map(c=>typeof c==="object"?JSON.stringify(c):String(c)));
 }
 return parseCSV(raw);
}
export async function sheets(d){
 const {ctx,section,say,task}=d;let model=await ctx.store.get("workbook",starter());
 const db=persisted(d,"workbook",()=>model);let filter="",sort=-1,descending=false,page=0,edit=true,metric=1;
 function draw(){
  section.replaceChildren();let calc=evaluator(model.rows);const width=Math.max(1,...model.rows.map(r=>r.length));
  const title=input(model.title,{maxLength:200,oninput:e=>{model.title=e.target.value;db.save();}});
  const labels=Array.from({length:width},(_,i)=>[i,colName(i)+" · "+(model.rows[0]?.[i]||"Column")]);
  const column=select([[-1,"Sheet order"],...labels],sort);
  const filterBox=input(filter,{type:"search",placeholder:"Match rows"});const grid=el("div"),plot=el("div"),counter=el("span",{className:"pro-meta"});
  const metricControl=select(labels,Math.min(metric,width-1));metricControl.onchange=()=>{metric=+metricControl.value;update();};
  function update(){
   calc=evaluator(model.rows);const rows=model.rows.map((v,i)=>i).filter(i=>i>0 && (!filter || model.rows[i].some((v,j)=>String(calc(i,j)).toLowerCase().includes(filter.toLowerCase()))));
   if(sort>=0)rows.sort((a,b)=>String(calc(a,sort)).localeCompare(String(calc(b,sort)),undefined,{numeric:true})*(descending?-1:1));
   page=Math.min(page,Math.max(0,Math.ceil(rows.length/30)-1));const current=[0,...rows.slice(page*30,page*30+30)];
   const body=current.map(i=>[i+1,...labels.map(([j])=>{
    const value=model.rows[i]?.[j]??"";
    if(!edit)return calc(i,j);
    const ctrl=input(value,{"aria-label":colName(j)+(i+1),maxLength:2048});
    ctrl.oninput=()=>{model.rows[i]??=[];while(model.rows[i].length<=j)model.rows[i].push("");model.rows[i][j]=ctrl.value;db.save();};
    ctrl.onchange=()=>{if(i===0)draw();else update();};return ctrl;
   })]);
   const t=el("table",{className:"pro-tab"},el("thead",{},el("tr",{},["#",...labels.map(([j])=>colName(j))].map(v=>el("th",{scope:"col"},v)))),el("tbody",{},body.map(row=>el("tr",{},row.map(v=>el("td",{},v))))));
   grid.replaceChildren(el("div",{className:"pro-scroll"},t));counter.textContent=rows.length+" rows · page "+(page+1)+" of "+Math.max(1,Math.ceil(rows.length/30));
   plot.replaceChildren(chart(rows.slice(0,45).map(i=>[String(calc(i,0)),typeof calc(i,metric)==="number"?calc(i,metric):NaN])));
  }
  filterBox.oninput=()=>{filter=filterBox.value;page=0;update();};column.onchange=()=>{sort=+column.value;page=0;update();};
  section.append(bar(button(edit?"Show values":"Edit cells",()=>{edit=!edit;draw();},true),button("Add row",()=>{if(model.rows.length>=2000)return say("Row limit reached.",true);model.rows.push(Array(width).fill(""));page=Math.floor((model.rows.length-2)/30);db.save();draw();}),button("Add column",()=>{if(width>=64)return say("Column limit reached.",true);model.rows[0][width]="Column "+colName(width);db.save();draw();}),button("Download XLSX",task(()=>nativeExport(d,"/sheets/xlsx",model,"xlsx"))),button("Download CSV",()=>downloadText(csv(model.rows.map((r,i)=>r.map((_,j)=>calc(i,j)))),model.title+".csv","text/csv"))),
  panel(field("Workbook title",title),el("div",{className:"pro-grid2"},field("Filter",filterBox),field("Sort by",column)),bar(button(descending?"Descending":"Ascending",()=>{descending=!descending;draw();}),button("Previous rows",()=>{page=Math.max(0,page-1);update();}),button("Next rows",()=>{page++;update();}),counter),grid),
  el("div",{className:"pro-grid2"},panel(heading("Column chart"),field("Value column",metricControl),plot),panel(heading("Data exchange"),chooseFile("Replace sheet from CSV or XLSX",".csv,.xlsx",task(async e=>{const f=e.target.files[0];if(!f)return;const rows=await importFile(d,f);if(!rows.length)throw Error("Empty spreadsheet.");model={title:f.name.replace(/\.[^.]+$/,""),rows};page=0;sort=-1;metric=1;filter="";db.save();draw();})),el("p",{className:"pro-meta"},"Formulas accept SUM, COUNT, AVERAGE, MIN and MAX over ranges, or two-cell arithmetic such as =B2*C2."))));
  update();
 }
 draw();return db.flush;
}

export async function analytical(d,isSQL){
 const {ctx,section,say,task}=d;let data=await ctx.store.get("dataset",{rows:[["Month","Orders","Revenue","Season"],["Jan","12","120","Winter"],["Feb","15","161","Winter"],["Mar","14","150","Spring"],["Apr","19","205","Spring"],["May","24","239","Spring"],["Jun","26","275","Summer"],["Jul","28","285","Summer"],["Aug","27","274","Summer"]],sql:"SELECT Season, ROUND(AVG(Revenue), 2) AS mean_revenue FROM data GROUP BY Season",sessions:[]});
 const db=persisted(d,"dataset",()=>data);let result=null;
 function draw(){
  section.replaceChildren();const source=area(csv(data.rows,false),{rows:7,className:"pro-code","aria-label":"Source CSV"});const results=el("div");const hdr=data.rows[0]||[],opts=hdr.map((s,i)=>[i,s||colName(i)]);
  const x=select(opts,Math.min(1,hdr.length-1)),y=select(opts,Math.min(2,hdr.length-1)),method=select([["summary","Column statistics"],["regression","Linear regression"],["classification","Nearest-neighbor classification"],["clusters","K-means clusters"]],"summary");
  const groups=input("3",{type:"number",min:2,max:8}),sql=area(data.sql,{className:"pro-code",rows:5});
  sql.oninput=()=>{data.sql=sql.value;db.save();};
  function show(){
   results.replaceChildren();if(!result){results.append(el("p",{className:"pro-meta"},"Run an analysis to view computed results."));return;}
   if(isSQL){results.append(table(result.headers,result.rows),el("p",{className:"pro-meta"},result.rows.length+" result rows"+(result.truncated?" · truncated at 500":"")));return;}
   results.append(table(["Column","Numeric","Missing","Mean","Median","Sample SD"],result.columns.map(c=>[c.name,c.numeric,c.missing,...[c.mean,c.median,c.sample_sd].map(v=>v==null?"—":Number(v.toPrecision(6)))])));
   if(result.method!=="summary"){
    const details={...result};delete details.columns;
    results.append(el("pre",{},JSON.stringify(details,null,2)));
   }
   const col=+y.value;results.append(chart(data.rows.slice(1,61).map(r=>[r[0],r[col]?.trim()?Number(r[col]):NaN]),"line"));
  }
  async function run(){
   const payload=isSQL?{rows:data.rows,sql:sql.value}:{rows:data.rows,method:method.value,x:+x.value,y:+y.value,groups:+groups.value};
   result=await endpoint(isSQL?"/data/query":"/data/analyze",payload,ctx.signal);
   data.sessions.unshift({time:new Date().toISOString(),command:isSQL?sql.value:method.selectedOptions[0].textContent});data.sessions=data.sessions.slice(0,12);db.save();show();say("Calculation complete.");
  }
  section.append(el("div",{className:"pro-columns"},panel(heading("Dataset"),field("CSV source",source),bar(button("Apply CSV",task(()=>{const rows=parseCSV(source.value);if(!rows[0]?.length)throw Error("Enter a header row.");data.rows=rows;result=null;db.save();draw();}),true),button("Trim and deduplicate",()=>{const clean=data.rows.map(r=>r.map(s=>s.trim()));const seen=new Set();data.rows=[clean[0],...clean.slice(1).filter(r=>{const k=JSON.stringify(r);if(r.every(c=>!c)||seen.has(k))return false;seen.add(k);return true;})];db.save();result=null;draw();})),chooseFile("Import CSV, XLSX or JSON",".csv,.xlsx,.json",task(async e=>{if(!e.target.files[0])return;data.rows=await importFile(d,e.target.files[0]);result=null;db.save();draw();}))),
  panel(heading(isSQL?"Query editor":"Experiment"),...(isSQL?[field("SQLite · table data",sql)]:[field("Method",method),field("Predictor",x),field("Target or second coordinate",y),field("Clusters",groups)]),button(isSQL?"Run query":"Run analysis",task(run),true))),
  panel(heading("Results"),results,button("Export results",task(()=>{if(!result)throw Error("Run an analysis first.");downloadText(isSQL?csv([result.headers,...result.rows]):JSON.stringify(result,null,2),isSQL?"query.csv":"analysis.json",isSQL?"text/csv":"application/json");}))),
  el("details",{},el("summary",{},"Recent runs"),...data.sessions.map(h=>el("p",{},new Date(h.time).toLocaleString()+" · "+h.command))));show();
 }
 draw();return db.flush;
}
