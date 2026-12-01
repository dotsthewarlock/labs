
export function readLocal(key){const value=localStorage.getItem(key);return value?JSON.parse(value):null}
export function writeLocal(key,state){localStorage.setItem(key,JSON.stringify(state))}
export function download(name,content,type='application/json'){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
export async function backup(name,snapshot,forceDownload=false){const content=JSON.stringify(snapshot,null,2);if(!forceDownload&&'showSaveFilePicker'in window){try{const h=await window.showSaveFilePicker({suggestedName:name,types:[{description:'Workspace JSON',accept:{'application/json':['.json']}}]});const w=await h.createWritable();await w.write(content);await w.close();return 'File saved'}catch(e){if(e.name==='AbortError')return null;throw e}}download(name,content);return 'Download initiated — cloud upload not verified'}
