// Nonblocking M3 snackbar; persistent count/issue indicators remain authoritative.
let timer,clear;
export function toast(message){
 const node=document.getElementById('snackbar');
 clearTimeout(timer);clearTimeout(clear);
 node.textContent=message;
 node.classList.toggle('visible',!!message);
 if(message)timer=setTimeout(()=>{node.classList.remove('visible');clear=setTimeout(()=>{node.textContent=''},200)},4000);
}
