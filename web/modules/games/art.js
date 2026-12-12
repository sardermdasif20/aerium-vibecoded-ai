import {waters,fish} from './world.js';
const TAU=Math.PI*2;
export const ink='#254a52';
export function ellipse(c,x,y,rx,ry,col,angle=0){c.beginPath();c.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),angle,0,TAU);c.fillStyle=col;c.fill();}
export function poly(c,points,col,stroke=false){c.beginPath();c.moveTo(...points[0]);points.slice(1).forEach(p=>c.lineTo(...p));c.closePath();c.fillStyle=col;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1.5;c.stroke();}}
export function line(c,x,y,x2,y2,col,w=1){c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=w;c.lineCap='round';c.stroke();}
function grad(c,x,y,x2,y2,stops){const g=c.createLinearGradient(x,y,x2,y2);stops.forEach(([pos,col])=>g.addColorStop(pos,col));return g;}
const rand=(i,s=3)=>{const a=Math.sin(i*12.9898+s*78.233)*43758.5453;return a-Math.floor(a);};
function cloud(c,x,y,k){
  c.save();c.translate(x,y);c.scale(k,k);c.fillStyle='#fffcde';c.beginPath();c.moveTo(-50,8);
  c.bezierCurveTo(-52,-1,-43,-8,-32,-6);c.bezierCurveTo(-31,-22,-9,-28,3,-14);
  c.bezierCurveTo(13,-18,27,-10,28,-1);c.bezierCurveTo(45,-2,49,6,54,9);c.closePath();c.fill();c.restore();
}
export function drawFish(c,x,y,len,id,time=0,dir=1){
  const [name,,,color]=fish[id];c.save();c.translate(x,y);c.scale(len/62*dir,len/62);
  if(name.includes('seahorse')){
    c.strokeStyle=color;c.lineWidth=7;c.beginPath();c.moveTo(4,-11);c.bezierCurveTo(-13,-3,15,12,2,18);c.bezierCurveTo(-6,21,-10,15,-4,13);c.stroke();
    ellipse(c,5,-11,11,7,color);line(c,7,-10,20,-7,color,6);ellipse(c,8,-13,1.8,1.8,ink);
  }else if(name.includes('ray')){
    poly(c,[[-25,0],[3,-24],[20,-2],[1,20]],color);line(c,-20,0,-46,3,color,2);ellipse(c,12,-4,2,2,ink);
  }else{
    poly(c,[[-18,0],[-35,-12+Math.sin(time*5)*2],[-32,1],[-35,12+Math.sin(time*5)*2]],color);
    poly(c,[[-10,-7],[-8,-19],[7,-9]],color);ellipse(c,0,0,24,11,color);
    c.save();c.beginPath();c.ellipse(0,0,24,11,0,0,TAU);c.clip();c.globalAlpha=.44;
    for(let i=0;i<3;i++){c.fillStyle=name.includes('clown')?'#fff':ink;c.fillRect(-14+i*9,-12,name.includes('clown')?4:2,13);}
    c.restore();ellipse(c,2,5,8,2.4,'#ffffff68',-.3);ellipse(c,17,-2,2.7,2.7,'#fff5cd');ellipse(c,17.5,-2,1.7,1.7,ink);
  }c.restore();
}
export const coats={Ginger:'#d79456',Snow:'#e2e4de',Midnight:'#66747d',Honey:'#cbab77',Smoke:'#9a9da7'};
export function cat(c,x,y,size,settings,t=0,mood='idle'){
  const fur=coats[settings.color]||coats.Ginger,light=settings.color==='Midnight'?'#9ca8a9':'#f3dbb6';
  c.save();c.translate(x,y);c.scale(size,size);
  const happy=mood==='happy',sleep=mood==='sleeping',walk=mood==='walking';
  c.translate(0,happy?-Math.abs(Math.sin(t*7))*5:walk?-Math.abs(Math.sin(t*9))*2:Math.sin(t*1.6)*.8);
  c.strokeStyle='#714d41';c.lineWidth=13;c.lineCap='round';c.beginPath();c.moveTo(-12,5);c.bezierCurveTo(-40,16,-53,7,-42,-7+Math.sin(t*2)*4);c.stroke();
  c.strokeStyle=fur;c.lineWidth=10;c.stroke();
  ellipse(c,-3,-5,24,29,fur,-.12);ellipse(c,4,0,17,21,light);
  ellipse(c,-11,17,14,7,fur);ellipse(c,11,18,11,5,light);
  if(settings.breed==='Fold'){ellipse(c,-17,-41,12,8,fur);ellipse(c,18,-41,11,8,fur);}
  else {poly(c,[[-23,-33],[-21,-58],[-4,-44]],fur,'#755c4d');poly(c,[[6,-42],[22,-59],[25,-32]],fur,'#755c4d');poly(c,[[-19,-39],[-18,-52],[-9,-44]],'#d79a91');poly(c,[[13,-42],[20,-53],[21,-39]],'#d79a91');}
  ellipse(c,1,-32,27,22,fur);
  if(settings.breed==='Calico'){ellipse(c,-12,-36,12,12,'#745851');ellipse(c,14,-30,9,10,'#f1dfbf');}
  if(settings.breed==='Tabby'){for(let i=-1;i<=1;i++)poly(c,[[i*6-2,-52],[i*6+2,-52],[i*5,-43]],'#92633f');}
  ellipse(c,-3,-25,9,6.7,light);ellipse(c,10,-25,8,6.5,light);
  const blink=sleep||happy||settings.face==='Drowsy'||(t%5.3>5.1);
  for(const [xx,yy] of [[-8,-34],[13,-34]]){
    if(blink){c.beginPath();c.moveTo(xx-3,yy);c.quadraticCurveTo(xx,yy+(sleep?3:-4),xx+3,yy);c.strokeStyle=ink;c.lineWidth=1.8;c.stroke();}
    else {ellipse(c,xx,yy,2.6,3.8,ink);ellipse(c,xx+.6,yy-1,1,1,'#fff8dd');}
  }
  poly(c,[[0,-28],[7,-28],[3.6,-24]],'#965d57');line(c,3.5,-24,3.5,-22,ink,1);
  line(c,-16,-27,-29,-29,ink,.9);line(c,-15,-24,-29,-22,ink,.9);line(c,19,-26,31,-29,ink,.9);line(c,20,-23,32,-22,ink,.9);
  if(settings.scarf!=='None'){const col=settings.scarf==='Coral'?'#b95948':settings.scarf==='Saffron'?'#d3a13f':'#327c76';
    poly(c,[[-16,-16],[18,-16],[13,-10],[3,0],[-3,-11]],col);line(c,-12,-16,15,-16,'#f1dbb199',1.5);}
  if(settings.hat==='Straw'){ellipse(c,-1,-51,28,5,'#c39653',-.07);ellipse(c,-2,-56,16,9,'#e1c07a',-.07);line(c,-16,-53,11,-55,'#8a6c4a',2.4);}
  else if(settings.hat==='Beanie'){ellipse(c,0,-51,20,11,'#406a78');ellipse(c,-2,-61,5,5,'#e2d3ab');line(c,-18,-49,17,-49,'#749398',4);}
  c.restore();
}
function ridge(c,y,col,amp,seed){
  const pts=[[0,207]];for(let x=0;x<=920;x+=12){
    const v=y+Math.sin(x*.008+seed)*amp*.55+Math.sin(x*.024+seed*.8)*amp*.35+rand(x,seed)*2;
    pts.push([x,v]);
  }pts.push([920,207]);poly(c,pts,col);
}
function pine(c,x,y,h,col){
  poly(c,[[x-h*.24,y],[x-h*.13,y-h*.39],[x-h*.18,y-h*.35],[x,y-h],[x+h*.18,y-h*.35],[x+h*.13,y-h*.39],[x+h*.25,y]],col);
}
function palm(c,x,y,h,col) {
  c.save();c.translate(x,y);c.scale(h/60,h/60);c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(10,-36,2,-56);c.strokeStyle=col;c.lineWidth=4;c.stroke();
  for(let i=0;i<7;i++){const dx=Math.cos(i*Math.PI/6)*28,dy=(i%2===0?10:4);
    c.beginPath();c.moveTo(2,-56);c.quadraticCurveTo(dx*.4,-78,dx,-56+dy);c.quadraticCurveTo(dx*.55,-62,2,-56);c.fillStyle=col;c.fill();}
  c.restore();
}
export function shore(c,time,s,activity={}) {
  const [,hab,kind,sky,low,far,near,foam,sea]=waters[s.location]||waters[0];
  const night=['night','aurora'].includes(kind),winter=kind==='snow';
  c.fillStyle=grad(c,0,0,0,200,[[0,sky],[1,low]]);c.fillRect(0,0,900,215);
  if(night)for(let i=0;i<70;i++)ellipse(c,rand(i)*900,rand(i,4)*153,rand(i,8)+.3,1,'#fffbe6');
  if(kind==='aurora'){for(let i=0;i<65;i++){const x=i*8+150,y=45+Math.sin(i*.07+time*.12)*20;line(c,x,y,x+12,y-35,'#9bffd02f',7);}}
  const sx=kind==='sunset'?510:655,sy=kind==='sunset'?137:77;
  const halo=c.createRadialGradient(sx,sy,7,sx,sy,100);halo.addColorStop(0,'#fff9c777');halo.addColorStop(1,'#ffffff00');c.fillStyle=halo;c.fillRect(sx-101,sy-101,202,202);
  ellipse(c,sx,sy,night?13:20,night?13:20,night?'#f0ebc8':'#fff6d5');
  c.save();c.globalAlpha=night?.14:.61;for(let i=0;i<5;i++){const x=(80+i*202+time*(.8+i%2))%1120-65;cloud(c,x,40+rand(i,2)*65,.5+rand(i)*.65);}c.restore();
  ridge(c,150,far,42,1+s.location);ridge(c,174,near,28,4+s.location);
  for(let i=0;i<105;i++){
    const x=i*9+rand(i)*6, y=184+Math.sin(x*.014)*8,h=6+rand(i)*17;
    if(['island','palms','bay'].includes(kind)&&i%7===0)palm(c,x,y,h+10,far);else if(!['night','sunset','bay'].includes(kind))pine(c,x,y,h,near);
  }
  c.fillStyle=grad(c,0,182,0,420,[[0,foam],[.16,foam],[1,sea]]);c.fillRect(0,184,900,240);
  c.save();c.globalAlpha=.14;c.translate(0,367);c.scale(1,-1);ridge(c,173,far,26,4+s.location);c.restore();
  if(kind==='falls'){c.fillStyle='#efffdeaf';c.fillRect(597,158,13,28);for(let i=0;i<9;i++)ellipse(c,595+i*2,185+Math.sin(time+i)*1.5,4,1.4,'#fffce5');}
  for(let i=0;i<170;i++){
    const y=188+rand(i,4)*231,x=(rand(i,5)*966+Math.sin(time*.6+i)*3)%930;
    const shimmer=Math.abs(x-sx)<(y-182)*.4+5;
    line(c,x,y,x+(2+rand(i,3)*18)*(y/300),y,shimmer?'#fff6b8bf':i%4?'#d5f7df65':'#407c831f',.55+(y-180)/190);
  }
  for(let i=0;i<4;i++){const x=(time*(5+i*2)+180*i+110)%1020-50;c.save();c.globalAlpha=.17;drawFish(c,x,250+i*32,22+i*5,i%3,time,1);c.restore();}
  if(kind==='rain'||winter){c.save();c.globalAlpha=.5;for(let i=0;i<75;i++){let x=(rand(i)*900+time*(winter?6:-20)+9000)%900;let y=(rand(i,4)*430+time*(winter?12:110))%430;if(winter)ellipse(c,x,y,1.3,1.3,'#fff');else line(c,x,y,x-2,y+7,'#e5f6ef',1);}c.restore();}
  const pos=activity.pos??0;
  if(!s.boat){
    poly(c,[[0,291],[285,265],[368,287],[0,338]],'#5a6252');
    for(let i=0;i<11;i++){let right=360-i*39;poly(c,[[right-38,287+i*4.9],[right,282+i*4.9],[right-76,264+i*3.2],[right-107,267+i*3.2]],i%2?'#bb9868':'#c6a575');}
    for(const [px,py] of [[15,302],[319,289],[203,300]]){poly(c,[[px-5,py],[px+6,py-2],[px+4,py+27],[px-4,py+30]],'#766a51');}
    for(let i=0;i<37;i++){const x=rand(i,9)*325,y=290-x*.065+rand(i,5)*7;line(c,x,y,x+8,y-.6,'#735e443f');}
  }else {
    ellipse(c,247,299,88,7,'#29677970');
    poly(c,[[139,270],[324,266],[298,289],[172,291]],'#a16e51');line(c,141,270,321,266,'#f0d093',5);
  }
  const cx=244+pos*56,cy=273;
  ellipse(c,cx-3,cy+3,31,5,'#3c65544d');cat(c,cx,cy-13,.84,s.cat,time,activity.mood);
  const cast=activity.phase&&activity.phase!=='idle';
  const rodX=cx+(activity.phase==='cast'?48:63),rodY=cy-(activity.phase==='cast'?119:91);
  line(c,cx+15,cy-20,rodX,rodY,'#654c3d',3);
  line(c,cx+14,cy-21,rodX-2,rodY,'#dfbe89',1);ellipse(c,cx+22,cy-31,3.5,3.5,'#79908b');
  const bx=cast?(activity.bx||524):rodX+11,by=cast?(activity.by||262)+Math.sin(time*2.7)*1.3:cy-61;
  c.beginPath();c.moveTo(rodX,rodY);c.quadraticCurveTo((bx+rodX)/2,Math.min(rodY,by)+(cast?-18:16),bx,by);c.strokeStyle='#f6f7dfc7';c.lineWidth=1.15;c.stroke();
  if(cast){
    for(let i=0;i<2;i++){const u=(time*.48+i*.5)%1;c.beginPath();c.ellipse(bx,by+3,3+u*(activity.phase==='bite'?29:17),1.2+u*4,0,0,TAU);c.strokeStyle='rgba(236,255,231,'+(1-u)*.74+')';c.lineWidth=1.2;c.stroke();}
    ellipse(c,bx,by,3.7,4.7,'#faf0c8');ellipse(c,bx,by-2,3.3,2.6,'#bc6054');
    if(['waiting','bite','reel'].includes(activity.phase)){
      c.save();c.globalAlpha=.52;drawFish(c,bx+(activity.phase==='waiting'?30+Math.sin(time)*19:9),by+12,27,activity.fish||0,time,-1);c.restore();}
  }
  if(!s.boat){for(let i=0;i<36;i++){const x=rand(i,9)*115-19,y=416-rand(i,7)*26,h=12+rand(i,8)*49;
    line(c,x,y,x-7+Math.sin(time*.9+i)*2,y-h,i%2?'#477e75':'#558172',2.2);if(i%6===0)ellipse(c,x-7,y-h,2.5,6.4,'#94754d',-.15);}
    for(let i=0;i<12;i++){const x=26+rand(i,11)*163,y=345+rand(i,12)*52;ellipse(c,x,y,3+rand(i)*7,2.8,'#75a78b');}
  }
}
export function tankScene(c,t,s){
  const palette={Lagoon:['#a8e3cc','#247d86'],Midnight:['#5f92aa','#243e67'],Amber:['#e6d9a1','#768953']}[s.tank.light]||['#a8e3cc','#247d86'];
  c.fillStyle=grad(c,0,0,0,420,[[0,palette[0]],[1,palette[1]]]);c.fillRect(0,0,900,420);
  for(let i=0;i<8;i++){const x=i*157-120+Math.sin(t*.23+i)*15;poly(c,[[x,0],[x+38,0],[x-60,420],[x-185,420]],'#ffffff0c');}
  for(let i=0;i<32;i++){const y=419-(t*(6+rand(i)*9)+rand(i)*430)%430,x=rand(i,7)*900+Math.sin(t*.6+i)*3;c.beginPath();c.arc(x,y,1+rand(i)*3,0,TAU);c.strokeStyle='#e4fff95c';c.stroke();}
  const gravel=s.tank.gravel==='Basalt'?'#61777a':s.tank.gravel==='Coral'?'#cfaf97':'#b9cbb5';
  ridgeFloor(c,gravel);
  for(let i=0;i<90;i++)ellipse(c,rand(i,3)*900,395+rand(i,1)*24,1+rand(i,6)*4,1.5,'#efedc980');
  for(let i=0;i<21;i++){const x=(i<12?rand(i,6)*160:870-rand(i,3)*112),h=21+rand(i,1)*69;
    if(s.tank.decor==='Rocks'){ellipse(c,x,397,h*.33,h*.24,'#758984');continue;}
    const color=s.tank.decor==='Coral'?'#c9867e':'#437e67';c.beginPath();c.moveTo(x,402);c.bezierCurveTo(x-3,390,x+12,390-h*.6,x+Math.sin(t*.9+i)*7,394-h);c.strokeStyle=color;c.lineWidth=2;c.stroke();
    for(let j=1;j<5;j++)ellipse(c,x+(j%2?7:-4),400-h*j/5,8,3.4,color,j%2?-.7:.7);
  }
  let n=0;for(const [id,count] of Object.entries(s.aquarium)){
    for(let j=0;j<Math.min(3,count);j++,n++){const wave=t*(.17+rand(n)*.08)+rand(n,8)*7;drawFish(c,448+Math.sin(wave)*(225+rand(n,7)*133),83+rand(n,5)*216+Math.sin(t*.6+n)*9,42+rand(n,9)*32,Number(id),t,Math.cos(wave)>=0?1:-1);}
  }
}
function ridgeFloor(c,color){const pts=[[0,420]];for(let x=0;x<930;x+=10)pts.push([x,388+Math.sin(x*.008)*9+Math.sin(x*.041)*2]);pts.push([930,420]);poly(c,pts,color);}
export function animate(canvas,paint,signal){
  const c=canvas.getContext('2d');let frame=0,visible=true,start=performance.now(),last=-1000,stopped=false;
  const m=matchMedia('(prefers-reduced-motion: reduce)');
  function draw(now){
    if(stopped||signal?.aborted)return;
    const reduce=m.matches||document.documentElement.dataset.motion==='reduced',rate=reduce?4:30;
    if(visible&&!document.hidden&&now-last>=1000/rate){
      const width=canvas.clientWidth;if(width>0){
        const scale=Math.min(2,devicePixelRatio||1)*width/900,h=Math.round(420*scale),w=Math.round(900*scale);
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
        c.setTransform(w/900,0,0,h/420,0,0);c.clearRect(0,0,900,420);paint(c,reduce?0:(now-start)/1000);
      }last=now;
    }frame=requestAnimationFrame(draw);
  }
  const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;});io.observe(canvas);
  const stop=()=>{stopped=true;cancelAnimationFrame(frame);io.disconnect();};signal?.addEventListener('abort',stop,{once:true});frame=requestAnimationFrame(draw);return stop;
}
