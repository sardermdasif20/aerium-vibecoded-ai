/* All location palettes, fictional wildlife, progression and game rules are original. */
export const waters = [
  ['Sunny Green Lake','Freshwater','lake','#5aadce','#ecf6c7','#537e72','#7caf72','#58b7ae','#096073'],
  ['Crystal Bay','Coastal','bay','#82bde0','#fff2c5','#6096a1','#84b19a','#52cbbb','#087996'],
  ['Tropical Paradise','Ocean','palms','#55c4d2','#f8f2bf','#65a5a0','#94c87d','#54dec0','#077e9c'],
  ['Rainy Forest Pond','Freshwater','rain','#79969d','#dce9d7','#577975','#638578','#7faf96','#2e696c'],
  ['Sunset Beach','Coastal','sunset','#b08caa','#ffcc91','#ac8c9a','#9a8b7b','#f4bd99','#62688c'],
  ['Aurora Lake','Freshwater','aurora','#122e54','#4b9b99','#284960','#366d6c','#378b89','#193d5e'],
  ['Winter Wonderland','Freshwater','snow','#91b3c9','#f7f3e7','#86a7ba','#e3edf0','#a2d4d8','#5184a3'],
  ['Midnight Ocean','Ocean','night','#12203e','#708a9e','#374964','#435979','#486e8d','#1b3654'],
  ['Waterfall Valley','Freshwater','falls','#8ab7d1','#f5eace','#56858b','#7c9e6d','#78c7b5','#217e80'],
  ['Secret Island','Ocean','island','#709bbb','#fae2ad','#659398','#76a479','#66cdb1','#287b86']
];
export const fish = [
  ['Pearl dace','Common','Freshwater','#b7d0ac','A small freshwater minnow that prefers clear streams.'],
  ['European perch','Common','Freshwater','#b3bd5c','Dark vertical bars break up its outline among submerged plants.'],
  ['Brook trout','Uncommon','Freshwater','#b58774','Pale speckles and a marbled back mark this cold-water fish.'],
  ['Golden tench','Rare','Freshwater','#e9ba62','A golden color variety of the bottom-feeding tench.'],
  ['Moonveil koi','Legendary','Freshwater','#b3abe4','An imagined visitor with fins that glimmer in moonlight.'],
  ['Atlantic herring','Common','Coastal','#a7c7d0','Travels in large schools, feeding on plankton.'],
  ['European seabass','Common','Coastal','#96b5ae','A silvery predator that often enters estuaries.'],
  ['Lined seahorse','Uncommon','Coastal','#deae74','Uses its prehensile tail to hold onto vegetation.'],
  ['Blue tang','Rare','Ocean','#709ee2','A reef fish with a yellow tail and striking blue body.'],
  ['Suncrest ray','Legendary','Ocean','#f2ca78','An imagined ray whose golden fins trace circles in the surf.'],
  ['Ocellaris clownfish','Common','Ocean','#ed9365','Shelters among the tentacles of sea anemones.'],
  ['Threadfin butterflyfish','Uncommon','Ocean','#f3d171','A reef-dwelling butterflyfish with a trailing dorsal fin.'],
  ['Glassfin lantern','Rare','Coastal','#8fd6cc','An imagined coastal fish with translucent scales.'],
  ['Tidelight dragonet','Legendary','Coastal','#b69acc','An imagined jewel-colored dragonet of the quiet shallows.']
];
export const baits=['Garden worm','Silver spoon','Glow grub'];
export const defaultSave = () => ({
  version:1, location:0, bait:0, rod:1, coins:0, xp:0, total:0, released:0,
  ledger:{}, trophy:{}, aquarium:{}, pending:null, relaxed:true, boat:false,
  cat:{name:'Miso',breed:'Tabby',color:'Ginger',hat:'Straw',scarf:'Teal',face:'Content',home:'Willow',pets:0,meals:0},
  tank:{light:'Lagoon',decor:'Kelp',gravel:'Pearl'}, garden:{}, terrarium:{}, cafe:0, records:{}, route:null
});
export const level=s=>1+Math.floor(Math.sqrt(s.xp/25));
export const rank=['Common','Uncommon','Rare','Legendary'];
export const achievements=s=>[
  ['First ripple',s.total>=1,'Land a fish'],
  ['Open water',s.released>=3,'Release three fish'],
  ['Naturalist',Object.keys(s.ledger).length>=5,'Discover five species'],
  ['Master angler',s.rod>=3,'Reach rod level three'],
  ['Golden scales',Object.keys(s.ledger).some(id=>fish[id]?.[1]==='Legendary'),'Find a legendary fish'],
  ['Green thumb',Object.values(s.garden).some(p=>p.harvests>0),'Harvest your garden']
];
export function pickCatch(state,rng=Math.random) {
  const habitat=waters[state.location][1], pool=fish.map((f,id)=>({id,f})).filter(({f})=>f[2]===habitat);
  const weights=pool.map(({f})=>[56,26+state.bait*3,11+state.rod*2,1.8+state.rod+state.bait][rank.indexOf(f[1])]);
  let value=rng()*weights.reduce((x,y)=>x+y,0), i=0;
  while(i<weights.length-1 && (value-=weights[i])>=0)i++;
  const id=pool[i].id,r=rank.indexOf(fish[id][1]);
  return {id,cm:Math.round((6+8*r+(rng()**1.5)*32)*10)/10,coins:5+r*5,xp:8+r*6};
}
export function land(s,catchData) {
  if(s.pending) return false;
  const {id,cm,coins,xp}=catchData;
  s.pending=catchData; s.coins+=coins;s.xp+=xp;s.total++;
  s.ledger[id]=(s.ledger[id]||0)+1;s.trophy[id]=Math.max(s.trophy[id]||0,cm);
  return true;
}
export function settle(s,keep) {
  if(!s.pending) return false;
  if(keep)s.aquarium[s.pending.id]=(s.aquarium[s.pending.id]||0)+1;else s.released++;
  s.pending=null;return true;
}
export const rodCost=s=>s.rod*18;
export function upgrade(s){
  if(s.rod>=5||s.coins<rodCost(s))return false;
  s.coins-=rodCost(s);s.rod++;return true;
}
const locks=new Map();
export function session(ctx){
  const store=ctx.shared('wonderland');
  const get=async()=>{
    const init=defaultSave(),read=await store.get('save',null);
    if(!read||read.version!==1)return init;
    return {...init,...read,cat:{...init.cat,...read.cat},tank:{...init.tank,...read.tank}};
  };
  return {get,change:fn=>{
    const run=async()=>{const s=await get();fn(s);await store.set('save',s);return s;};
    if(globalThis.navigator?.locks)return navigator.locks.request('aerium-wonderland-save',run);
    const next=(locks.get('save')||Promise.resolve()).catch(()=>{}).then(run);
    locks.set('save',next);return next;
  }};
}
export function matchingTiles(rng=Math.random) {
  const cards=[0,1,2,3,4,5,0,1,2,3,4,5];
  for(let i=cards.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];}
  return cards;
}
export const seedKinds=['Fern','Marigold','Lavender','Mint'];
export const cropStage=(p,now=Date.now())=>p&&p.kind?Math.min(3,Math.max(0,Math.floor((now-p.planted)/30000)+p.water)):0;
export function tend(plot,kind,now=Date.now()){
  const p=plot||{};
  if(!p.kind)return {kind,planted:now,water:0,last:0,harvests:p.harvests||0};
  if(cropStage(p,now)>=3)return {kind:null,harvests:(p.harvests||0)+1};
  if(now-p.last>=5000)return {...p,water:p.water+1,last:now};
  return p;
}
