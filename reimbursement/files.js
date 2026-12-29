// Only construct links to known Drive destinations. Never follow a supplied origin.
const token=/^[A-Za-z0-9_-]{1,256}$/;
function drive(value,folder=false){
 if(typeof value!=='string'||value.length>1024||!value.startsWith('https://drive.google.com/'))return null;
 try{
  const u=new URL(value);
  const match=folder?u.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)\/?$/):
    u.pathname.match(/^\/file\/d\/([\w-]+)\/view\/?$/);
  const id=match?.[1],key=u.searchParams.get('resourcekey');
  if(!id||!token.test(id)||(key!==null&&!token.test(key)))return null;
  return {id,key};
 }catch{return null;}
}
export function folderLink(value){
 const f=drive(value,true);
 return f?'https://drive.google.com/drive/folders/'+f.id+(f.key?'?resourcekey='+f.key:''):null;
}
export function fileFields(record){
 const out={};
 if(record.event_folder_url!==undefined){
  if(!folderLink(record.event_folder_url))throw Error('Invalid event folder');
  out.event_folder_url=folderLink(record.event_folder_url);
 }
 if(record.files===undefined)return out;
 if(!Array.isArray(record.files)||record.files.length>120)throw Error('Invalid attachment list');
 out.files=record.files.map(f=>{
  if(!f||Object.keys(f).some(k=>!['name','type','drive_file_id','url','resourcekey'].includes(k))||
    typeof f.name!=='string'||!f.name.trim()||f.name.length>240||/https?:\/\//i.test(f.name)||
    (f.type!==undefined&&(typeof f.type!=='string'||f.type.length>80)))throw Error('Invalid attachment');
  const parsed=drive(f.url),id=f.drive_file_id??parsed?.id,key=f.resourcekey??parsed?.key;
  if(typeof id!=='string'||!token.test(id)||(f.url!==undefined&&parsed?.id!==id)||
    (key!=null&&(typeof key!=='string'||!token.test(key)))||(parsed?.key&&parsed.key!==key))throw Error('Invalid Drive file');
  return {name:f.name.trim(),drive_file_id:id,...(f.type?{type:f.type}:{}),...(key?{resourcekey:key}:{})};
 });
 return out;
}
export function attachments(records,packages=false){
 const seen=new Map();
 function add(id,name,key,record,type=''){
  const existing=seen.get(id);
  if(!existing)seen.set(id,{id,name,key,record,type});
  else if(!existing.key&&key)existing.key=key;
 }
 for(const r of records)for(const f of r.files||[])add(f.drive_file_id,f.name,f.resourcekey,r,f.type);
 for(const r of records)for(const ref of r.references){
  const f=drive(ref);
  if(f)add(f.id,'',f.key,r);
 }
 return [...seen.values()].filter(f=>/\.zip$/i.test(f.name)===packages).map(({id,name,key,record,type})=>({
  name,record,type,id,
  open:'https://drive.google.com/file/d/'+id+'/view'+(key?'?resourcekey='+key:''),
  download:'https://drive.google.com/uc?export=download&id='+id+(key?'&resourcekey='+key:'')
 }));
}

// The staging tool signs off a specific set of sources using a content digest.
// A changed amount, source link, file label or assessment date hides the ZIP.
export async function packageType(rows){
 const fields=rows.map(r=>[r.id,r.event,r.location,r.category,r.travel_start,r.travel_end,r.purchase_date,
  r.amount,r.currency,r.amount_basis,r.fx?.rate_date,r.fx?.rate,r.fx?.usd_amount,r.confirmation,
  r.booking_identifiers.map(x=>[x.kind,x.value]),r.references,
  attachments([r]).map(f=>[f.id,f.name,f.type])]).sort((a,b)=>a[0].localeCompare(b[0]));
 const bytes=new TextEncoder().encode(JSON.stringify(fields));
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 return 'submission_zip:'+Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
}
