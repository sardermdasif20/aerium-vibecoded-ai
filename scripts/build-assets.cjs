const fs = require('node:fs');
const {icons} = require('lucide');
const registry = require('../web/registry.json');
const names = new Set([...registry.map(a=>a.icon), ...('House LayoutGrid FolderOpen Compass Sparkles Headphones Gamepad2 PanelLeftOpen PanelLeftClose Menu Search Bell ChevronRight ChevronDown ArrowRight ArrowUpRight Plus Minus X Maximize2 Minimize2 PanelLeft PanelRight Columns2 Monitor Smartphone Volume2 VolumeX Sun Moon CloudSun CircleHelp Settings Check CheckCheck Circle Dot Laptop Layers List Filter Grid2X2 FolderClosed CircleUserRound SlidersHorizontal Flower2 BookOpen Dna Cpu CircuitBoard Code2 Waves Keyboard Zap CloudDownload Clock3 ExternalLink Star Pin PinOff RotateCcw Download Upload Trash2 GripHorizontal MoreHorizontal LayoutDashboard Image Palette Mountain Command Activity MapPin Save ListMusic Wind File Archive ArrowLeft ShieldCheck CirclePlay Snowflake Leaf Eclipse CloudRain Droplets Atom Binary Book OpenAI AudioLines Play Pause LaptopMinimal Copy Terminal Settings2 Headset Gauge Power Tablet DraftingCompass Boxes Satellite Radio CircleDot Cloud Sparkle Square Grid3X3 Newspaper Fish SearchX ArrowDown CheckCircle2 Paintbrush LayoutList Navigation TabletSmartphone PanelTop Library LibraryBig AppWindow Brain CircuitBoard NotebookText SquareTerminal Hammer Rows3 ClipboardList PanelBottom Trees Inbox MonitorCog ScanLine DatabaseBackup UserRound Layers3 WifiOff MessageSquare Paperclip ArrowUp RefreshCw Ellipsis').split(' ')]);
const sprite = [];
for(const name of names) {
  const shape=icons[name];
  if(!shape){if(registry.some(a=>a.icon===name)) throw Error('Unknown icon '+name);continue;}
  const child=shape.map(([tag,attr])=>'<'+tag+' '+Object.entries(attr).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('');
  sprite.push('<symbol id="'+name+'" viewBox="0 0 24 24">'+child+'</symbol>');
}
fs.writeFileSync('web/assets/icons.svg','<svg xmlns="http://www.w3.org/2000/svg"><defs>'+sprite.join('')+'</defs></svg>');
fs.copyFileSync('node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2','web/assets/dm-sans.woff2');
fs.mkdirSync('docs/licenses',{recursive:true});
for (const [source,name] of [['lucide','Lucide'],['@fontsource-variable/dm-sans','DM-Sans']]) fs.copyFileSync('node_modules/'+source+'/LICENSE','docs/licenses/'+name+'.txt');
for (const [slug, name] of [['space-grotesk','Space-Grotesk'],['cormorant-garamond','Cormorant-Garamond'],['fraunces','Fraunces'],['instrument-sans','Instrument-Sans']]) {
  const pkg='node_modules/@fontsource-variable/'+slug;
  fs.copyFileSync(pkg+'/files/'+slug+'-latin-wght-normal.woff2','web/assets/'+slug+'.woff2');
  fs.copyFileSync(pkg+'/LICENSE','docs/licenses/'+name+'.txt');
}
console.log(registry.length+' manifest entries; '+sprite.length+' bundled interface symbols.');
