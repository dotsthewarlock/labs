import {KEY,MAX_BYTES,validate} from './model.js?v=20261229-r242';
import {$} from '../shared/ui.js?v=20261229-r242';

const endpoint='https://api.github.com/repos/dotsthewarlock/labs/contents/reimbursement/workspace.json';
const metaKey=KEY+'.publication';
const shaOK=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const bytes=text=>new TextEncoder().encode(text);
async function fingerprint(raw){
 return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(raw)))));
}
function encode(data){
 const buffer=bytes(JSON.stringify(data));
 if(buffer.length>MAX_BYTES)throw Error('Over 1 MB · export JSON');
 let result='';
 for(let i=0;i<buffer.length;i+=8192)result+=String.fromCharCode(...buffer.subarray(i,i+8192));
 return btoa(result);
}
function decode(file){
 if(!shaOK(file.sha)||file.encoding!=='base64'||file.size>MAX_BYTES||file.content.length>MAX_BYTES*1.5)throw Error();
 const buffer=Uint8Array.from(atob(file.content),c=>c.charCodeAt(0));
 if(buffer.length>MAX_BYTES)throw Error();
 const {updated_at,...workspace}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buffer));
 if(!Number.isFinite(Date.parse(updated_at)))throw Error();
 return {sha:file.sha,time:updated_at,state:validate(workspace)};
}

export function connectWorkspace({snapshot,enqueue,replace}){
 let token='',busy=false,base=null,dirty=!!snapshot().state;
 try{
  const saved=JSON.parse(localStorage.getItem(metaKey));
  if(snapshot().state&&shaOK(saved?.sha)&&saved.id===snapshot().state.dataset_id)base=saved;
 }catch{/* Unknown local work always requires review. */}
 function status(message){
  const stamp=base?.time?new Date(base.time).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'}):'';
  const label=message||(dirty?'Local edits':base?'Synced':'Local');
  $('sync').textContent=label+(stamp?' · '+stamp:'');
  $('sync').title=$('sync').textContent;
  $('refresh').disabled=busy;
  $('publish').disabled=busy||!snapshot().state||snapshot().blocked;
  $('disconnect').disabled=!token;
 }
 function changed(){
  const {state}=snapshot();
  dirty=!!state;
  if(!state||state.dataset_id!==base?.id){base=null;localStorage.removeItem(metaKey);}
  status();
 }
 function disconnect(){
  token='';$('token').value='';$('disconnect').disabled=true;
 }
 addEventListener('pagehide',disconnect);
 $('disconnect').onclick=disconnect;
 $('publisher').onclose=()=>{$('token').value='';};
 function safe(){
  const current=snapshot();
  if(current.blocked||current.review||current.raw!==localStorage.getItem(KEY))throw Error('Check local edits · reload');
  return current;
 }
 async function remember(sha,time,raw){
  const hash=await fingerprint(raw);
  await navigator.locks.request(KEY,()=>{
   const current=safe();
   if(current.raw!==raw)throw Error('Local edits · refresh');
   const next={sha,time,hash,id:current.state.dataset_id};
   try{localStorage.setItem(metaKey,JSON.stringify(next));}
   catch{throw Error('Sync status unsaved · refresh');}
   base=next;dirty=false;
  });
 }
 async function request(publishing,options={}){
  let response;
  try{
   response=await fetch(endpoint+(publishing?'':'?ref=main'),{
    cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000),...options
   });
  }catch{throw Error(publishing?'Publish uncertain · refresh':'Offline · retry Refresh');}
  if(!publishing&&response.status===404)return null;
  if(publishing&&[401,403].includes(response.status)){
   disconnect();throw Error('Check token · Publish again');
  }
  if([409,422].includes(response.status))throw Error('Conflict · refresh first');
  if(!response.ok)throw Error('GitHub '+response.status+' · retry Refresh');
  try{return await response.json();}catch{throw Error('Invalid response · refresh');}
 }
 async function refresh(manual,file){
  if(!file)return base?'File missing · check GitHub':'Local · unpublished';
  let incoming;
  try{incoming=decode(file);}catch{throw Error('Invalid file · check GitHub');}
  const {raw,state}=safe();
  if(state&&state.dataset_id!==incoming.state.dataset_id)throw Error('Different dataset · export first');
  const same=JSON.stringify(state)===JSON.stringify(incoming.state);
  if(!same&&state){
   const clean=base&&base.hash===await fingerprint(raw);
   if(!clean){
    if(!manual&&base?.sha===incoming.sha)return 'Local edits';
    if(!confirm('Replace local edits with the public workspace? Cancel to keep them and export a backup.'))return 'Local edits · refresh to review';
   }
  }
  if(!same)await replace(incoming.state);
  await remember(incoming.sha,incoming.time,snapshot().raw);
 }
 async function publish(){
  const {state,raw}=safe();
  if(!token||!state)throw Error('Reconnect publisher');
  const time=new Date().toISOString();
  const content=encode({...validate(state),updated_at:time});
  // Never adopt a newer SHA just before writing. Without a base, create only.
  const result=await request(true,{method:'PUT',
   headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify({branch:'main',message:'Publish reimbursement workspace',content,sha:base?.sha})
  });
  if(!shaOK(result?.content?.sha))throw Error('Publish uncertain · refresh');
  await remember(result.content.sha,time,raw);
 }
 function run(write=false,manual=false){
  if(busy)return;
  busy=true;status(write?'Publishing…':'Checking…');
  // Allow local saves during network reads. Recheck the latest state in the write queue.
  const finish=(file,failure)=>enqueue(async()=>{
   let message;
   try{
    if(failure)throw failure;
    if(write)await publish();
    else message=await refresh(manual,file);
   }catch(e){message=e.message;}
   finally{busy=false;status(message);}
  });
  if(write)finish();else request(false).then(file=>finish(file),e=>finish(null,e));
 }
 $('refresh').onclick=()=>run(false,true);
 $('publish').onclick=()=>{
  $('workspaceDialog').close();
  if(token)run(true);
  else{$('publisher').showModal();$('token').focus();}
 };
 $('confirmPublish').onclick=()=>{
  const value=$('token').value.trim();
  if(!value){$('token').focus();return;}
  token=value;$('token').value='';$('publisher').close();run(true);
 };
 if(!snapshot().blocked)run();else status('Local recovery required');
 return {status,changed};
}
