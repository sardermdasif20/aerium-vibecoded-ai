import {el,svg,label,select,field,bar,panel,heading,muted,grid,stat,button,notice,toolIntro} from './ui.js';
import {graph,chart,scene,line,text,circle,format} from './charts.js';
import {expression,statistics,binomial,pendulum,trajectory,orbit,population,offspring,sortSteps} from './models.js';
const samples=(n,a,b,fn)=>Array.from({length:n},(_,i)=>{const x=a+(b-a)*i/(n-1);return [x,fn(x)]});
const metrics=(...m)=>el('div',{class:'lf-metrics'},...m.map(([k,v])=>stat(k,v)));
function slider(name,min,max,value,step=1){const n=field('range',{min,max,value,step}),read=el('output',{},value);n.addEventListener('input',()=>{read.textContent=n.value});return {n,l:label(name,el('div',{},n,read))}}
function live(controls,out,render){const go=()=>{try{out.replaceChildren(...render())}catch(e){out.replaceChildren(muted(e.message))}};controls.addEventListener('input',go);controls.addEventListener('change',go);go();return go}
function settings(...nodes){return panel(heading('Parameters'),el('div',{class:'lf-form'},...nodes))}
const output=()=>el('div',{class:'lf-stack','aria-live':'off'});
function split(body,controls,view){body.append(el('div',{class:'lf-split'},controls,view))}
const intro={
  'mathematics-lab':['Mathematics laboratory','Plot an equation, inspect a distribution or measure the spread of a sample.'],
  'physics-lab':['Mechanics laboratory','Change the initial conditions and inspect an idealized system.'],
  'astronomy-explorer':['Orbital observatory','Explore a heliocentric orbit and the relationship between distance and period.'],
  'biology-explorer':['Life science laboratory','Explore inheritance and the way a population approaches its carrying capacity.'],
  'chemistry-lab':['Molecular atlas','Inspect molecular geometry, atomic composition and molar mass.'],
  'programming-academy':['Algorithm classroom','Follow each comparison and swap as an algorithm sorts your sequence.']
};
function modes(body,choices,fn){const sel=select(choices);const content=el('div',{});body.append(bar(label('Experiment',sel)),el('div',{style:'height:12px'}),content);const draw=()=>{content.replaceChildren();fn(content,sel.value)};sel.onchange=draw;draw()}
function math(body){
  modes(body,['Function plotter','Binomial probability','Descriptive statistics','Unit converter'],(host,mode)=>{
    const view=output();
    if(mode==='Function plotter'){
      const fx=field('text',{value:'sin(x) + x/4',maxlength:180}),span=slider('Horizontal extent (±)',1,30,8),height=slider('Vertical extent (±)',1,30,4),point=field('number',{value:1,step:'any'});
      const c=settings(label('f(x)',fx),span.l,height.l,label('Evaluate at x',point),muted('Use +, −, *, / and ^. Functions include sin, cos, tan, sqrt, abs, ln, log and exp. Angles use radians.'));
      split(host,c,view);live(c,view,()=>{const f=expression(fx.value),a=+span.n.value,b=+height.n.value,x=+point.value;return [graph(samples(641,-a,a,f),{xmin:-a,xmax:a,ymin:-b,ymax:b,caption:'Function '+fx.value}),metrics(['f('+format(x)+')',format(f(x),5)])]});
    }else if(mode==='Binomial probability'){
      const n=slider('Independent trials',1,40,12),p=slider('Probability per trial',0,1,.5,.01),c=settings(n.l,p.l);
      split(host,c,view);live(c,view,()=>{const N=+n.n.value,P=+p.n.value,d=binomial(N,P);return [graph(d.map((v,k)=>[k,v]),{xmin:-1,xmax:N+1,ymin:0,ymax:Math.max(...d)*1.12,xlabel:'Number of successes',ylabel:'P',bars:true,caption:'Binomial probability mass'}),metrics(['Mean',format(N*P)],['Standard deviation',format(Math.sqrt(N*P*(1-P)))])]});
    }else if(mode==='Descriptive statistics'){
      const nums=el('textarea',{rows:4,maxlength:12000},'6, 8, 8, 12, 16, 20'),c=settings(label('Numbers separated by spaces or commas',nums));
      split(host,c,view);live(c,view,()=>{const xs=nums.value.trim()?nums.value.trim().split(/[\s,]+/).map(Number):[],s=statistics(xs);return [metrics(['Count',s.n],['Mean',format(s.mean,4)],['Median',format(s.median,4)],['Population SD',format(s.sd,4)]),graph(xs.map((x,i)=>[i+1,x]),{xmin:0,xmax:xs.length+1,ymin:Math.min(0,s.min)-.5,ymax:Math.max(0,s.max)+.5,xlabel:'Sample order',ylabel:'Value',caption:'Values in entry order'})]});
    }else{
      const dims={Length:{m:1,km:1000,cm:.01,ft:.3048,mi:1609.344},Mass:{kg:1,g:.001,lb:.45359237,oz:.028349523125},Time:{s:1,min:60,h:3600,day:86400},Volume:{L:1,mL:.001,'US gal':3.785411784}};
      const dim=select(Object.keys(dims)),from=select([]),to=select([]),v=field('number',{value:1,step:'any'}),c=settings(label('Dimension',dim),label('Input',v),label('From',from),label('To',to));
      const units=()=>{for(const n of [from,to])n.replaceChildren(...Object.keys(dims[dim.value]).map(s=>el('option',{},s)));to.selectedIndex=1};units();dim.addEventListener('change',units);split(host,c,view);live(c,view,()=>[metrics(['Converted quantity',format(+v.value*dims[dim.value][from.value]/dims[dim.value][to.value],8)+' '+to.value])]);
    }
  });
}
function physics(body){
  modes(body,['Simple pendulum','Thrown ball'],(host,mode)=>{
    const view=output();
    if(mode==='Simple pendulum'){
      const L=slider('String length (m)',.1,3,1,.05),A=slider('Initial angle (°)',1,15,12),T=slider('Sample time (s)',0,12,0,.02),G=select([['9.81','Earth'],['1.62','Moon'],['3.71','Mars']]),c=settings(L.l,A.l,T.l,label('Surface gravity',G));
      split(host,c,view);live(c,view,()=>{const {period,angle}=pendulum(+L.n.value,+A.n.value,+T.n.value,+G.value),len=85+24*(+L.n.value),x=320+len*Math.sin(angle),y=38+len*Math.cos(angle),s=scene('Pendulum at '+format(angle*180/Math.PI)+' degrees');
        s.append(line(190,36,450,36,'#6d9789',5),line(320,38,x,y,'#b3caae',3),circle(320,38,5,'#bfe4d2'),circle(x,y,16,'#92dabc'),circle(x-4,y-5,4,'#e1ffe8'),text(14,259,'Small-angle approximation • no air resistance'));
        return [chart(s),metrics(['Period',format(period,3)+' s'],['Position',format(angle*180/Math.PI,2)+'°']),graph(samples(160,0,12,t=>pendulum(+L.n.value,+A.n.value,t,+G.value).angle*180/Math.PI),{xmin:0,xmax:12,ymin:-16,ymax:16,xlabel:'Seconds',ylabel:'Degrees',caption:'Angular displacement over time'})]});
    }else{
      const V=slider('Initial speed (m/s)',1,12,5,.25),A=slider('Throw angle (°)',5,85,40),c=settings(V.l,A.l,muted('A ball leaves and returns to the same level. This classroom model assumes constant gravity and no drag.'));
      split(host,c,view);live(c,view,()=>{const p=trajectory(+V.n.value,+A.n.value);return [graph(samples(120,0,p.duration,t=>p.point(t)).map(v=>v[1]),{xmin:0,xmax:p.range*1.03,ymin:0,ymax:p.apex*1.15,xlabel:'Horizontal position (m)',ylabel:'Height (m)',caption:'Ball trajectory'}),metrics(['Flight time',format(p.duration)+' s'],['Peak height',format(p.apex)+' m'])]});
    }
  });
}
const planets={'Mercury':[.387,.2056],'Venus':[.7233,.0068],'Earth':[1,.0167],'Mars':[1.524,.0934],'Jupiter':[5.203,.0489],'Saturn':[9.537,.0565],'Uranus':[19.19,.0472],'Neptune':[30.07,.0086]};
function astronomy(body){
  const pl=select(Object.keys(planets)),time=slider('Orbit phase (%)',0,100,15,.5),view=output();pl.value='Earth';const c=settings(label('Planet',pl),time.l,muted('Approximate two-body ellipse in the orbital plane. Each orbit is scaled to fit. Phase zero is perihelion.'));split(body,c,view);
  live(c,view,()=>{const [a,e]=planets[pl.value],t=Math.sqrt(a**3)*(+time.n.value/100),p=orbit(a,e,t),s=scene(pl.value+' orbit'),scale=115/a,fx=320+e*a*scale,fy=140;for(let i=0;i<60;i++)s.append(circle((i*179+13)%638,(i*i*31+17)%279,i%4===0?1.4:.75,'#9cc0bc'));
    s.append(svg('ellipse',{cx:320,cy:fy,rx:a*scale,ry:Math.sqrt(1-e*e)*a*scale,fill:'none',stroke:'#76ab9d','stroke-width':1.4}),circle(fx,fy,10,'#ffce87'),line(fx,fy,fx+p.x*scale,fy-p.y*scale,'#476b66'),circle(fx+p.x*scale,fy-p.y*scale,7,'#8de1e0'),text(16,261,pl.value+' • orbit in astronomical units'));
    return [chart(s),metrics(['Year length',format(p.period,3)+' Earth yr'],['Distance from Sun',format(p.r,4)+' AU'],['Eccentricity',e])];
  });
}
const molecules={
  'Water':{formula:'H₂O',geometry:'Bent',a:[['O',0,0],['H',-.9,.7],['H',.9,.7]],b:[[0,1,1],[0,2,1]]},
  'Carbon dioxide':{formula:'CO₂',geometry:'Linear',a:[['C',0,0],['O',-1.3,0],['O',1.3,0]],b:[[0,1,2],[0,2,2]]},
  'Methane':{formula:'CH₄',geometry:'Tetrahedral',a:[['C',0,0],['H',0,-1.15],['H',-1,.57],['H',.3,.97],['H',1,.4]],b:[[0,1,1],[0,2,1],[0,3,1],[0,4,1]]},
  'Nitrogen':{formula:'N₂',geometry:'Linear',a:[['N',-.65,0],['N',.65,0]],b:[[0,1,3]]},
  'Oxygen':{formula:'O₂',geometry:'Linear',a:[['O',-.65,0],['O',.65,0]],b:[[0,1,2]]},
  'Ammonia':{formula:'NH₃',geometry:'Trigonal pyramidal',a:[['N',0,-.35],['H',-.95,.5],['H',.05,.95],['H',.95,.5]],b:[[0,1,1],[0,2,1],[0,3,1]]}
};
function chemistry(body){
  const mol=select(Object.keys(molecules)),moles=field('number',{min:0,max:10000,value:1,step:'any'}),c=settings(label('Molecule',mol),label('Amount (mol)',moles),muted('Schematic projections. Atom sizes and lengths are for illustration.')),view=output();split(body,c,view);
  const props={H:[1.008,'#d7efe5'],O:[15.999,'#ed9588'],C:[12.011,'#a2b3ad'],N:[14.007,'#8db5df']};
  live(c,view,()=>{const v=molecules[mol.value],s=scene(mol.value+' molecular structure'),xy=i=>[320+v.a[i][1]*75,135+v.a[i][2]*65];
    v.b.forEach(([a,b,n])=>{const [x,y]=xy(a),[u,w]=xy(b),d=Math.hypot(u-x,w-y);for(let i=0;i<n;i++){const k=(i-(n-1)/2)*8,dx=-(w-y)/d*k,dy=(u-x)/d*k;s.append(line(x+dx,y+dy,u+dx,w+dy,'#d5e9d8',5))}});
    let mass=0;v.a.forEach(([symbol],i)=>{const [x,y]=xy(i);mass+=props[symbol][0];s.append(circle(x,y,symbol==='H'?17:24,props[symbol][1]),svg('text',{x,y:y+4,'text-anchor':'middle',style:'fill:#183c3e;font-weight:bold'},symbol))});
    s.append(text(16,258,v.formula+' • '+v.geometry)); const n=moles.valueAsNumber;if(!Number.isFinite(n)||n<0||n>10000)throw Error('Use an amount between 0 and 10,000 mol.');
    return [chart(s),metrics(['Molar mass',format(mass,3)+' g/mol'],['Sample mass',format(n*mass,3)+' g'],['Atoms per molecule',v.a.length])];
  });
}
function biology(body){
  modes(body,['Population growth','Single-gene inheritance'],(host,mode)=>{
    const view=output();if(mode==='Population growth'){const N=slider('Initial population',5,200,40,5),K=slider('Carrying capacity',200,2000,800,20),R=slider('Growth per time unit',.01,.5,.14,.01),c=settings(N.l,K.l,R.l,muted('Logistic growth assumes a constant environment and continuous reproduction.'));split(host,c,view);
      live(c,view,()=>{const n=+N.n.value,k=+K.n.value,r=+R.n.value;return [graph(samples(160,0,60,t=>population(n,k,r,t)),{xmin:0,xmax:60,ymin:0,ymax:k*1.1,xlabel:'Time units',ylabel:'Count',caption:'Logistic population growth'}),metrics(['At 30 units',format(population(n,k,r,30),0)],['At 60 units',format(population(n,k,r,60),0)])]});
    }else {const a=select(['AA','Aa','aa']),b=select(['AA','Aa','aa']);a.value=b.value='Aa';const c=settings(label('First parent',a),label('Second parent',b),muted('Each parent contributes one allele independently. A is completely dominant in this teaching example.'));split(host,c,view);live(c,view,()=>{const f=offspring(a.value,b.value);return [metrics(...Object.entries(f).map(([k,v])=>[k,v*25+'%'])),panel(heading('Phenotype probabilities'),muted((f.AA+f.Aa)*25+'% dominant appearance · '+f.aa*25+'% recessive appearance.'))]})}
  });
}
function programming(body){
  const method=select(['Bubble','Insertion']),nums=field('text',{value:'7, 3, 5, 1, 4',maxlength:140}),view=output(),c=settings(label('Sorting method',method),label('2–16 integers',nums));split(body,c,view);
  let i=0,steps=[];
  const draw=()=>{if(!steps.length)return;const step=steps[i],g=scene('Sorting step '+(i+1)+': '+step.values.join(', ')),low=Math.min(...step.values,0),high=Math.max(...step.values,1),base=200-145*(0-low)/(high-low),w=560/step.values.length;
    step.values.forEach((v,j)=>{const y=200-145*(v-low)/(high-low);g.append(svg('rect',{x:40+j*w+3,y:Math.min(base,y),width:w-6,height:Math.max(Math.abs(base-y),2),rx:3,fill:step.active.includes(j)?'#ffc77f':'#8bd2ab'}),text(40+(j+.5)*w,230,v,'middle'))});
    g.append(text(16,260,step.note));const prev=button('Previous',()=>{i--;draw()}),next=button('Next step',()=>{i++;draw()},'lf-primary');prev.disabled=i===0;next.disabled=i===steps.length-1;
    view.replaceChildren(chart(g),bar(prev,next,muted('Step '+(i+1)+' of '+steps.length)),panel(heading(method.value+' sort'),muted(method.value==='Bubble'?'Repeatedly exchange out-of-order neighbors. After a pass, the largest remaining value is in place.':'Build a sorted prefix. Move each new value left until its neighbors are in order.')));
  };const reset=()=>{const a=nums.value.trim().split(/[\s,]+/).map(Number);if(a.length<2||a.length>16||a.some(n=>!Number.isSafeInteger(n)||Math.abs(n)>99999)){steps=[];view.replaceChildren(muted('Enter 2–16 integers in the range −99,999 to 99,999.'));return}i=0;steps=sortSteps(a,method.value);draw()};c.oninput=reset;reset();
}
export async function labs(root,ctx){const body=toolIntro(root,...intro[ctx.id]);({'mathematics-lab':math,'physics-lab':physics,'astronomy-explorer':astronomy,'biology-explorer':biology,'chemistry-lab':chemistry,'programming-academy':programming})[ctx.id](body)}
