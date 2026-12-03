// Decathlon-local, cooperative single-writer lease. No persisted coordination metadata.
export function createWorkspaceStore(storage,locks,key,legacy){
 let owned=false,started=false,closed=false,releaseLease=null,expected=null,version=0,reason='Workspace is loading.';
 const snapshot=()=>[storage.getItem(key),storage.getItem(legacy)];
 const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
 const invalidate=(message)=>{owned=false;closed=true;reason=message;version++;releaseLease?.()};
 const ensure=(ticket=version)=>{
  if(!owned)throw Error(reason);
  if(ticket!==version)throw Error('Workspace changed during this operation. Retry from the current workspace.');
  let actual;try{actual=snapshot()}catch(e){invalidate('Storage cannot be read. Reload before editing.');throw Error(reason)}
  if(!same(expected,actual)){invalidate('Workspace changed outside this tab. Reload before editing.');throw Error(reason)}
 };
 async function open(){
  if(started)throw Error('Workspace store already opened');started=true;
  if(!locks||typeof locks.request!=='function'){reason='Write coordination unavailable. Read-only; use a supported browser.';closed=true;expected=snapshot();return expected.slice()}
  return new Promise((resolve,reject)=>{
   let ready=false;
   const finish=()=>{expected=snapshot();ready=true;resolve(expected.slice())};
   const fail=e=>{invalidate('Write coordination unavailable. Read-only; reload to retry.');if(!ready){try{finish()}catch(readError){reject(readError)}}};
   try{Promise.resolve(locks.request('labs.decathlon.workspace',{mode:'exclusive',ifAvailable:true},lock=>{
    if(!lock||closed){reason='Another tab owns writes, or this tab has been closed. Read-only; close the writer and reload.';closed=true;finish();return}
    owned=true;reason='';
    const hold=new Promise(resolveHold=>{releaseLease=resolveHold});
    try{finish()}catch(e){invalidate('Storage cannot be read. Reload before editing.');reject(e)}
    return hold;
   })).then(()=>{if(owned)invalidate('Workspace write ownership ended. Reload before editing.');if(!ready){try{finish()}catch(e){reject(e)}}},fail)}catch(e){fail(e)}
  })
 }
 function write(next,ticket=version){
  ensure(ticket);const raw=JSON.stringify(next);
  try{storage.setItem(key,raw)}catch(e){invalidate('Workspace write failed. Saved data was not replaced; reload before editing.');throw Error(reason)}
  expected=[raw,expected[1]];version++;
 }
 function clear(ticket=version){
  ensure(ticket);
  // Remove legacy first: a failed second removal cannot resurrect legacy data.
  try{storage.removeItem(legacy);storage.removeItem(key)}catch(e){invalidate('Clear incomplete. Reload and inspect stored data before editing.');throw Error(reason)}
  expected=[null,null];version++;
 }
 function observe(){
  if(!owned)return;
  try{ensure()}catch(e){/* ensure has already invalidated a changed or unreadable store */}
 }
 return {open,ensure,write,clear,observe,release:()=>invalidate('Workspace write ownership ended. Reload before editing.'),get writable(){return owned},get reason(){return reason},get version(){return version}};
}
