import {el,svg} from './ui.js';
export const format=(n,dp=2)=>Number.isFinite(n)?Number(n.toFixed(dp)).toLocaleString('en-US',{maximumFractionDigits:dp}):'Undefined';
export const scene=(label,w=640,h=280)=>svg('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':label});
export const chart=(g)=>el('div',{class:'lf-chart'},g);
export const line=(x1,y1,x2,y2,stroke='#91d5bd',width=2)=>svg('line',{x1,y1,x2,y2,stroke,'stroke-width':width});
export const circle=(cx,cy,r,fill)=>svg('circle',{cx,cy,r,fill});
export const text=(x,y,s,anchor='start')=>svg('text',{x,y,'text-anchor':anchor},String(s));
export function graph(points,{xmin,xmax,ymin,ymax,xlabel='x',ylabel='y',caption='Graph',bars=false}){
  const g=scene(caption,640,278);const l=68,t=16,w=545,h=202;
  const px=x=>l+w*(x-xmin)/(xmax-xmin),py=y=>t+h*(1-(y-ymin)/(ymax-ymin));
  for(let i=0;i<5;i++){
    const x=xmin+(xmax-xmin)*i/4,y=ymin+(ymax-ymin)*i/4;
    g.append(line(px(x),t,px(x),t+h,'#33595a',1),line(l,py(y),l+w,py(y),'#33595a',1),text(px(x),t+h+17,format(x,1),'middle'),text(l-8,py(y)+4,format(y,1),'end'));
  }
  if(xmin<0&&xmax>0)g.append(line(px(0),t,px(0),t+h,'#6d9090',1.5));
  if(ymin<0&&ymax>0)g.append(line(l,py(0),l+w,py(0),'#6d9090',1.5));
  if(bars){for(const [x,y] of points){const width=Math.max(2,w/(points.length+3)*.65);g.append(svg('rect',{x:px(x)-width/2,y:py(y),width,height:Math.max(0,py(ymin)-py(y)),rx:2,fill:'#95dfb8'}))}}
  else {let d='',reset=true;for(const [x,y] of points){if(!Number.isFinite(y)||y<ymin||y>ymax){reset=true;continue}d+=(reset?'M':'L')+px(x).toFixed(2)+' '+py(y).toFixed(2)+' ';reset=false}g.append(svg('path',{d,fill:'none',stroke:'#9cf2c3','stroke-width':3,'stroke-linecap':'round'}))}
  g.append(text(l+w/2,261,xlabel,'middle'),text(7,15,ylabel));return chart(g);
}
