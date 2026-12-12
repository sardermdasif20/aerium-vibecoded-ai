import {el,field,select,label,bar,panel,stat,heading,grid,empty,muted,notice,button,saveButton,form,submit,val,uid,download,toolIntro} from './ui.js';
export function as64(bytes){let s='';for(let i=0;i<bytes.length;i+=16000)s+=String.fromCharCode(...bytes.subarray(i,i+16000));return btoa(s)}
export const un64=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
async function keyFor(phrase,salt){
 const data=await crypto.subtle.importKey('raw',new TextEncoder().encode(phrase),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},data,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(phrase,bytes){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await keyFor(phrase,salt);
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes);
 return {version:1,salt:as64(salt),iv:as64(iv),ciphertext:as64(new Uint8Array(encrypted))};
}
export async function unseal(phrase,record){
 if(record.version!==1)throw Error('Unsupported vault version.');
 const salt=un64(record.salt),iv=un64(record.iv),key=await keyFor(phrase,salt);
 try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,un64(record.ciphertext)))}catch{throw Error('Unable to unlock this document. Check the passphrase and file integrity.')}
}
export async function vault(root,ctx){
 const body=toolIntro(root,'Encrypted document vault','Protect individual documents with a passphrase before they reach workspace storage.');
 if(!globalThis.crypto?.subtle){body.append(panel(muted('Web Crypto needs localhost or an HTTPS connection.')));return}
 const name=field('text',{name:'label',required:true,maxlength:100}),file=field('file',{required:true}),pw=field('password',{required:true,minlength:12,maxlength:1024,autocomplete:'new-password'}),msg=notice(),items=panel();
 const f=form(async(n)=>{const source=file.files[0];if(!source||source.size>3*1024*1024)throw Error('Choose a file up to 3 MiB.');if(pw.value.length<12)throw Error('Use at least 12 characters.');const publicLabel=val(n,'label');if(!publicLabel)throw Error('Enter a label.');
 const header=new TextEncoder().encode(JSON.stringify({name:source.name,type:source.type})),buf=new Uint8Array(4+header.length+source.size);new DataView(buf.buffer).setUint32(0,header.length);buf.set(header,4);buf.set(new Uint8Array(await source.arrayBuffer()),4+header.length);
 const encrypted=await seal(pw.value,buf);await ctx.store.set(uid(),{label:publicLabel,...encrypted});buf.fill(0);n.reset();msg.textContent='Encrypted document saved.';await load()},label('Visible label',name),label('Document (up to 3 MiB)',file),label('Passphrase (12+ characters)',pw),submit('Encrypt and store'));
 body.append(el('div',{class:'lf-split'},panel(heading('Store a document'),muted('Labels remain visible. File contents and filenames use AES-256-GCM. Keep a separate copy of the passphrase for recovery.'),f,msg),items));
 async function load(){const rows=(await ctx.store.list()).filter(x=>x.value?.ciphertext);items.replaceChildren(heading('Stored documents'));if(!rows.length)items.append(empty('Vault is empty','Choose a document and passphrase to begin.'));
 for(const {key,value} of rows){const unlock=field('password',{required:true,autocomplete:'off',maxlength:1024}),control=el('details',{},el('summary',{},value.label));const f=form(async()=>{const plain=await unseal(unlock.value,value),len=new DataView(plain.buffer,plain.byteOffset,plain.byteLength).getUint32(0);
 if(len>plain.length-4)throw Error('Invalid vault payload.');const meta=JSON.parse(new TextDecoder().decode(plain.slice(4,4+len)));download(String(meta.name).replace(/[\\/\x00-\x1F]/g,'_'),new Blob([plain.subarray(4+len)],{type:'application/octet-stream'}));plain.fill(0);unlock.value='';ctx.notify('Document decrypted for download')},label('Document passphrase',unlock),submit('Unlock and download'));
 const actions=bar(button('Delete document',()=>actions.replaceChildren(muted('Permanently delete this encrypted file?'),saveButton('Confirm delete',async()=>{await ctx.store.del(key);await load()},ctx),button('Keep',load))));
 control.append(f,actions);items.append(control)}}
 await load();return ()=>{pw.value='';items.querySelectorAll('input[type=password]').forEach(x=>x.value='')};
}
function randomIndex(max){const bound=0x100000000-(0x100000000%max),r=new Uint32Array(1);do{crypto.getRandomValues(r)}while(r[0]>=bound);return r[0]%max}
export async function safety(root,ctx){
 const body=toolIntro(root,'Digital safety centre','Generate a random password, verify a local file fingerprint and inspect browser permissions.');
 const len=field('number',{min:12,max:128,value:24}),alphabet='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_+=?',pass=field('password',{readonly:true,'aria-label':'Generated password',autocomplete:'off'}),show=button('Show',()=>{pass.type=pass.type==='password'?'text':'password';show.textContent=pass.type==='text'?'Hide':'Show'}),out=notice();
 body.append(grid(panel(heading('Password generator'),label('Length (12–128)',len),pass,bar(button('Generate',()=>{const n=len.valueAsNumber;if(!Number.isInteger(n)||n<12||n>128){out.textContent='Choose a length from 12 to 128.';return}pass.value=Array.from({length:n},()=>alphabet[randomIndex(alphabet.length)]).join('');out.textContent='Generated on this device.'},'lf-primary'),show,saveButton('Copy',async()=>{if(!pass.value)throw Error('Generate a password first.');await navigator.clipboard.writeText(pass.value);out.textContent='Copied to clipboard.'},ctx)),out),fingerprint()));
 const perm=el('div',{class:'lf-list'}),refresh=async()=>{perm.replaceChildren();for(const name of ['camera','microphone','geolocation','notifications']){let state='Status unavailable';try{state=(await navigator.permissions.query({name})).state}catch{}perm.append(el('div',{},el('strong',{},name+' · '),state))}};body.append(panel(heading('Browser permissions'),muted('Permission state for this site. Use your browser’s site controls to change access.'),perm,button('Refresh permissions',refresh),button('Open Privacy Centre',()=>ctx.open('privacy-centre'))));await refresh();return ()=>{pass.value=''};
}
function fingerprint(){const file=field('file',{}),expected=field('text',{maxlength:64,placeholder:'Optional reference SHA-256'}),out=notice();return panel(heading('SHA-256 file fingerprint'),label('Local file (up to 32 MiB)',file),label('Compare with known checksum',expected),button('Calculate digest',async()=>{out.textContent='';try{const f=file.files[0];if(!f||f.size>32*1024*1024)throw Error('Choose a file up to 32 MiB.');const ref=expected.value.trim().toLowerCase();if(ref&&!/^[a-f0-9]{64}$/.test(ref))throw Error('A SHA-256 checksum has 64 hexadecimal characters.');const buf=await crypto.subtle.digest('SHA-256',await f.arrayBuffer()),hash=[...new Uint8Array(buf)].map(x=>x.toString(16).padStart(2,'0')).join('');out.textContent=(ref?(hash===ref?'Matches. ':'Mismatch. '):'')+hash}catch(e){out.textContent=e.message}}),out)}
