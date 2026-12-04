// Nonblocking M3 snackbar; persistent count/issue indicators remain authoritative.
let timer;
export function toast(message){
 const node=document.getElementById('snackbar');
 clearTimeout(timer);
 node.textContent=message;
 node.classList.toggle('visible',!!message);
 if(message)timer=setTimeout(()=>{node.classList.remove('visible');node.textContent=''},4000);
}
