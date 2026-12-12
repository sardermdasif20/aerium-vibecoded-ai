import {color,clamp} from './ui.js';
export const palettes={
  Lagoon:['#a4e7fc','#ecf6c6','#43778a','#32686b','#074958','#8ae7c8'],
  Alpine:['#5398c8','#ffedbd','#8faac0','#648779','#174747','#dff7e7'],
  Nocturne:['#102340','#60769b','#466782','#244760','#0e354a','#92e2da'],
  Sorbet:['#efa7a2','#ffdfbf','#be8f9b','#805c80','#363c65','#ffd192']
};
export function rand(seed){let s=seed|0;return ()=>((s=Math.imul(1664525,s)+1013904223|0)>>>0)/4294967296}
export function landscape(c,w,h,pal='Lagoon',seed=21,orb=true){
  const p=palettes[pal]||palettes.Lagoon,r=rand(seed);
  const grad=c.createLinearGradient(0,0,0,h*.72);grad.addColorStop(0,p[0]);grad.addColorStop(1,p[1]);c.fillStyle=grad;c.fillRect(0,0,w,h);
  const sunX=w*(.58+r()*.19),sunY=h*(.23+r()*.08),sun=c.createRadialGradient(sunX,sunY,0,sunX,sunY,h*.33);sun.addColorStop(0,'#fffada');sun.addColorStop(.24,'#fffcd7dc');sun.addColorStop(1,'#fffae600');c.fillStyle=sun;c.fillRect(0,0,w,h*.66);
  c.save();c.beginPath();c.rect(0,0,w,h*.66);c.clip();
  for(let level=0;level<3;level++){
    const pts=Array.from({length:10},(_,i)=>[w*(i-1)/7,h*((.41+level*.084)+(.18-level*.03)*(r()-.5))]);
    c.beginPath();c.moveTo(-w*.1,h);c.lineTo(...pts[0]);
    for(let i=1;i<pts.length;i++)c.quadraticCurveTo(...pts[i-1],(pts[i][0]+pts[i-1][0])/2,(pts[i][1]+pts[i-1][1])/2);
    c.lineTo(w,h);c.closePath();c.fillStyle=p[2+level];c.fill();
  }
  c.restore();const water=c.createLinearGradient(0,h*.66,0,h);water.addColorStop(0,p[5]);water.addColorStop(.13,p[3]);water.addColorStop(1,p[4]);c.fillStyle=water;c.fillRect(0,h*.66,w,h*.34);
  c.save();for(let i=0;i<165;i++){
    const z=r()**1.5,yy=h*(.662+z*.337),ww=w*(.007+r()*.038)*(z+.35),xx=r()*w;
    c.strokeStyle=i%4?'#b8e4de':'#f9f8c9';c.globalAlpha=.12+.4*r();c.lineWidth=Math.max(.6,h*.002*z);
    c.beginPath();c.moveTo(xx,yy);c.bezierCurveTo(xx+ww*.32,yy-h*.003,xx+ww*.6,yy+h*.004,xx+ww,yy);c.stroke();
  }c.restore();
  if(orb)glassOrb(c,w*.35,h*.48,h*.174);
}
export function glassOrb(c,x,y,rad,tint='#8ae4e2'){
  c.save();const gl=c.createRadialGradient(x-rad*.33,y-rad*.46,0,x+rad*.04,y,rad);
  gl.addColorStop(0,'#f9ffffc0');gl.addColorStop(.22,'#ecffff59');gl.addColorStop(.58,tint+'45');gl.addColorStop(.83,'#0875938c');gl.addColorStop(.95,'#b4fff2bb');gl.addColorStop(1,'#ffffffaa');
  c.fillStyle=gl;c.beginPath();c.arc(x,y,rad,0,Math.PI*2);c.fill();c.strokeStyle='#e7ffffd4';c.lineWidth=rad*.018;c.stroke();
  c.beginPath();c.ellipse(x-rad*.24,y-rad*.65,rad*.37,rad*.095,-.38,0,Math.PI*2);c.fillStyle='#fff9';c.fill();
  c.beginPath();c.ellipse(x+rad*.28,y+rad*.61,rad*.31,rad*.039,-.36,0,Math.PI*2);c.fillStyle='#d9fffbd4';c.fill();c.restore();
}
export const escapeXML=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[ch]));
export function vectorSource(doc){
  const w=clamp(doc.w,16,4096),h=clamp(doc.h,16,4096);
  const layers=doc.layers.slice(0,64).map(l=>{
    const x=clamp(l.x,-w,w*2),y=clamp(l.y,-h,h*2),s=clamp(l.size,3,2000),fill=color(l.fill);
    if(l.kind==='text')return '<text x="'+x+'" y="'+y+'" font-family="'+(l.font==='serif'?'Georgia,serif':'Arial,sans-serif')+'" font-size="'+s+'" fill="'+fill+'">'+escapeXML(String(l.text).slice(0,140))+'</text>';
    if(l.kind==='circle')return '<circle cx="'+x+'" cy="'+y+'" r="'+s/2+'" fill="'+fill+'"/>';
    if(l.kind==='triangle')return '<polygon points="'+x+','+(y-s*.5)+' '+(x+s*.5)+','+(y+s*.5)+' '+(x-s*.5)+','+(y+s*.5)+'" fill="'+fill+'"/>';
    return '<rect x="'+(x-s*.5)+'" y="'+(y-s*.32)+'" width="'+s+'" height="'+s*.64+'" rx="'+s*.06+'" fill="'+fill+'"/>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><rect width="100%" height="100%" fill="'+color(doc.bg)+'"/>'+layers+'</svg>';
}
