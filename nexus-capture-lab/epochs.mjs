// Reviewed release metadata, not inferred from newest revision or imported files.
export const EPOCHS=Object.freeze([
 Object.freeze({id:'E0',label:'Historical baseline',status:'historical',start:null}),
 Object.freeze({id:'E1',label:'Recovery baseline',status:'verified',start:'2026-12-10T17:31:14.000Z',run:'48605106685',revision:'fcaac36560b7e38744b16c91e89a6e9d61248be0',policy:'Recovered 21-minute backup rotation; native 10-minute schedule',verified_at:'2026-12-10T17:31:59.000Z'}),
 Object.freeze({id:'E2',label:'Consolidated operation',status:'verified',start:'2026-12-11T03:52:31.835Z',run:'48709013199',revision:'08572e549a5aab2d40948bed0c9b42c76c6bfd14',reservation:'16485083183',verified_at:'2026-12-11T03:53:00.396Z',policy:'Phase inactive; 10-minute native schedule, 6-minute admission floor, 12-minute overdue recovery, 1-minute watchdog',aliases:Object.freeze([Object.freeze({revision:'6146729102be310765631ee36d7f0f2d043690fa',from:'2026-12-11T05:17:12.000Z',evidence:'48708734570 / 48719524200; test and checkpoint changes only'})])}),
 Object.freeze({id:'E3',label:'11-minute phase discovery',status:'planned',start:null}),
 Object.freeze({id:'N21',label:'N2.1 native collector (activation boundary)',status:'verified',start:'2026-12-14T08:49:01.595Z',run:'26',revision:'adb9b778d81300c4a3969721d3cae6d6d51165bf',verified_at:'2026-12-14T13:36:19.102Z',policy:'Verified runtime activation; first completed capture not inferred; G6/G7 outstanding'})
]);
export const CURRENT_EPOCH=EPOCHS.filter(x=>x.status==='verified').at(-1).id;
export const epochName=id=>EPOCHS.find(x=>x.id===id)?.label??'Unclassified';
export function epochOf(r){
 const at=Date.parse(r?.assembled);
 if(!Number.isFinite(at))return 'unknown';
 const verified=EPOCHS.filter(x=>x.status==='verified'),first=Date.parse(verified[0].start);
 if(at<first)return 'E0';
 const m=verified.filter(x=>Date.parse(x.start)<=at).at(-1);
 if(!m||!(r.revision===m.revision||m.aliases?.some(a=>a.revision===r.revision&&at>=Date.parse(a.from))))return 'unknown';
 return m.id;
}
export const epochMatches=(r,id)=>!id||epochOf(r)===id;
export function epochContext(rows,selection){
 const counts={};
 for(const r of rows){const k=epochOf(r);counts[k]=(counts[k]||0)+1}
 return {schema:'nexus-evidence-epochs-v1',selected:selection||'all',current:CURRENT_EPOCH,markers:EPOCHS,counts,
   captures:rows.map(r=>({run:r.run,attempt:r.attempt,revision:r.revision,assembled:r.assembled,epoch:epochOf(r)}))};
}
