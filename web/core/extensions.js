const fields=new Set(['format','id','name','permissions','items']);
export function validExtension(e){
 return e&&e.format==='aerium.checklist.v1'&&/^ext-[a-z0-9-]{1,48}$/.test(e.id)&&typeof e.name==='string'&&e.name.length<=50&&e.name.trim().length>0&&Array.isArray(e.permissions)&&e.permissions.length===1&&e.permissions[0]==='own-storage'&&Array.isArray(e.items)&&e.items.length>0&&e.items.length<=80&&e.items.every(x=>typeof x==='string'&&x.length<=180)&&Object.keys(e).every(k=>fields.has(k));
}
