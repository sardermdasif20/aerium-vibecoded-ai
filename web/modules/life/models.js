const functions = {sin:Math.sin,cos:Math.cos,tan:Math.tan,sqrt:Math.sqrt,abs:Math.abs,ln:Math.log,log:Math.log10,exp:Math.exp,round:Math.round};
export function expression(source) {
  if(typeof source !== 'string'||source.length>180) throw Error('Use an expression of up to 180 characters.');
  const raw=source.toLowerCase().replace(/\s+/g,'');
  const tokens=raw.match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z]+|[+\-*/^()]/g)??[];
  if(tokens.join('')!==raw || !tokens.length) throw Error('Use numbers, x, arithmetic, parentheses or a listed function.');
  let at=0;
  function primary(){
    const t=tokens[at++];
    if(t==='+')return power();
    if(t==='-'){const child=power();return x=>-child(x)}
    if(t==='('){const child=sum();close();return child}
    if(Object.hasOwn(functions,t)){if(tokens[at++]!=='(')throw Error('Use parentheses after a function.');const child=sum();close();return x=>functions[t](child(x))}
    if(t==='x')return x=>x;
    if(t==='pi'||t==='e')return ()=>t==='pi'?Math.PI:Math.E;
    if(t!==undefined && Number.isFinite(Number(t)))return ()=>Number(t);
    throw Error('Expected x, a number, a constant or a function.');
  }
  function close(){if(tokens[at++]!==')')throw Error('Check the parentheses in the expression.')}
  function power(){const left=primary();if(tokens[at]!=='^')return left;at++;const right=power();return x=>left(x)**right(x)}
  function product(){let result=power();while(['*','/'].includes(tokens[at])){const prev=result,op=tokens[at++],rhs=power();result=x=>op==='*'?prev(x)*rhs(x):prev(x)/rhs(x)}return result}
  function sum(){let result=product();while(['+','-'].includes(tokens[at])){const prev=result,op=tokens[at++],rhs=product();result=x=>op==='+'?prev(x)+rhs(x):prev(x)-rhs(x)}return result}
  const fn=sum();if(at!==tokens.length)throw Error('Insert a multiplication sign between adjacent terms.');
  return fn;
}
export function statistics(nums){
  if(!nums.length||nums.some(x=>!Number.isFinite(x)))throw Error('Enter finite numbers separated by spaces or commas.');
  const sorted=[...nums].sort((a,b)=>a-b),mid=Math.floor(nums.length/2),mean=nums.reduce((a,b)=>a+b)/nums.length;
  return {n:nums.length,mean,median:nums.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2,sd:Math.sqrt(nums.reduce((s,n)=>s+(n-mean)**2,0)/nums.length),min:sorted[0],max:sorted.at(-1)};
}
export function binomial(n,p){let c=1;return Array.from({length:n+1},(_,k)=>{if(k)c*= (n-k+1)/k;return c*p**k*(1-p)**(n-k)})}
export function pendulum(length,angle,t,g=9.81){
  const period=2*Math.PI*Math.sqrt(length/g);return {period,angle:angle*Math.PI/180*Math.cos(2*Math.PI*t/period)};
}
export function trajectory(speed,angle,g=9.81){
  const theta=angle*Math.PI/180,vx=speed*Math.cos(theta),vy=speed*Math.sin(theta);
  return {duration:2*vy/g,apex:vy**2/(2*g),range:2*vy*vx/g,point:t=>[vx*t,vy*t-.5*g*t*t]};
}
export function orbit(a,e,t){
  const period=Math.sqrt(a**3),M=2*Math.PI*((t%period)/period);
  let E=M;for(let i=0;i<8;i++)E-=(E-e*Math.sin(E)-M)/(1-e*Math.cos(E));
  return {x:a*(Math.cos(E)-e),y:a*Math.sqrt(1-e*e)*Math.sin(E),period,r:a*(1-e*Math.cos(E))};
}
export function population(n,k,r,t){return k/(1+(k/n-1)*Math.exp(-r*t))}
export function offspring(a,b){const result={AA:0,Aa:0,aa:0};for(const x of a)for(const y of b)result[[x,y].sort().join('')]++;return result}
export function sortSteps(values,method){
  const a=values.slice(),steps=[{values:a.slice(),active:[],note:'Initial sequence'}];
  const push=(i,j,note)=>steps.push({values:a.slice(),active:[i,j],note});
  if(method==='Insertion'){
    for(let i=1;i<a.length;i++){let j=i;while(j>0){push(j-1,j,'Compare adjacent values');if(a[j-1]<=a[j])break;[a[j-1],a[j]]=[a[j],a[j-1]];push(j-1,j,'Move smaller value left');j--}}
  }else{
    for(let end=a.length-1;end>0;end--){let changed=false;for(let i=0;i<end;i++){push(i,i+1,'Compare adjacent values');if(a[i]>a[i+1]){[a[i],a[i+1]]=[a[i+1],a[i]];push(i,i+1,'Swap out-of-order pair');changed=true}}if(!changed)break}
  }
  steps.push({values:a.slice(),active:[],note:'Sorted in ascending order'});return steps;
}
export function nextReview(current,correct){
  if(!correct)return {interval:0,repetitions:0,wait:60*1000};
  const repetitions=(current.repetitions||0)+1;
  const interval=repetitions===1?1:repetitions===2?3:Math.min(365,Math.ceil((current.interval||3)*2.2));
  return {repetitions,interval,wait:interval*86400000};
}
export function streak(dates,today,previous){
  const set=new Set(dates);let cur=set.has(today)?today:previous(today),count=0;while(set.has(cur)){count++;cur=previous(cur)}return count;
}
export function extractActions(text){
  return text.split(/\r?\n/).map(x=>x.trim()).filter(x=>x.length>0&&(/\b(?:todo|to-do|need to|action|due|please|must|remind|submit|bring|book|send|prepare|review|schedule|return|collect|finish|pay|call|follow up)\b/i.test(x)||/^\s*[-*☐]/.test(x))).slice(0,40).map(line=>{
    const m=line.match(/\b\d{4}-\d{2}-\d{2}\b/),d=m&&new Date(m[0]+'T12:00:00Z');
    return {evidence:line,title:line.replace(/^\s*(?:[-*☐]|(?:action|to-?do)\s*:)\s*/i,'').slice(0,200),date:d&&Number.isFinite(+d)&&d.toISOString().slice(0,10)===m[0]?m[0]:''};
  });
}
