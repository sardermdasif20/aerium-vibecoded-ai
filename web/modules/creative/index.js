import {loadStyle} from './ui.js';
const groups={
  visual:['image-studio','pixel-art-studio','design-studio','wallpaper-studio','icon-studio'],
  music:['music-laboratory','virtual-piano','atmosphere-studio'],
  sound:['audio-studio','voice-studio','podcast-studio','live-multimodal-assistant'],
  motion:['animation-studio','video-studio'],
  scene:['3d-studio']
};
export async function mount(root,ctx){
  loadStyle();const key=Object.keys(groups).find(k=>groups[k].includes(ctx.id));
  if(!key)throw Error('Unknown creative studio.');
  const mod=await import('./'+key+'.js');if(ctx.signal?.aborted)return;
  return mod.mount(root,ctx);
}
