import {inspect,MAX_FILE} from './core.js?v=20261203-bfc-r11';

export const REQUEST_MS=30000,BATCH_MS=300000;
export async function acquire(url,index,remaining,signal,deadline){
 if(new URL(url).protocol!=='https:')throw Error('Direct mode requires HTTPS');
 const limit=Math.min(MAX_FILE,remaining),duration=Math.min(REQUEST_MS,deadline-performance.now());
 if(limit<=0||duration<=0)throw Error('Session limit reached');
 const controller=new AbortController(),cancel=()=>controller.abort();
 if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(cancel,duration);
 let reader,complete=false;
 try{
  const response=await fetch(url,{method:'GET',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
  if(!response.ok)throw Error('HTTP response unsuccessful');
  const declared=response.headers.get('content-length');
  if(declared!==null&&Number(declared)>limit)throw Error('Image exceeds byte limit');
  if(!response.body)throw Error('Empty response');
  reader=response.body.getReader();let size=0;const chunks=[];
  while(true){
   const {done,value}=await reader.read();if(done){complete=true;break}
   size+=value.byteLength;if(size>limit)throw Error('Image exceeds byte limit');
   chunks.push(value);
  }
  if(controller.signal.aborted)throw Error('Acquisition cancelled or timed out');
  const f=await inspect(new File(chunks,'Image '+String(index+1).padStart(2,'0')));
  if(controller.signal.aborted||performance.now()>=deadline)throw Error('Acquisition cancelled or timed out');
  return f;
 }catch(e){
  if(controller.signal.aborted)throw Error('Acquisition cancelled or timed out; request outcome uncertain');
  // Fetch rejection cannot distinguish CORS, redirects and network errors.
  if(e instanceof TypeError)throw Error('Direct access unavailable; request outcome uncertain');
  throw Error(['HTTP response unsuccessful','Image exceeds byte limit','Empty response','Unsupported image format','Empty or exceeds 25 MB','Image exceeds dimension limit'].includes(e.message)?e.message:'Image could not be acquired or decoded');
 }finally{
  if(reader&&!complete){try{await reader.cancel()}catch{}}
  controller.abort();clearTimeout(timer);signal.removeEventListener('abort',cancel);
 }
}
