import {createServer} from "node:http";
import {Readable} from "node:stream";
import {readFile} from "node:fs/promises";
const source=(await readFile(new URL("../giftcash/worker.js",import.meta.url),"utf8")).replace('import { site } from "./site.js";','const site={};');
const {default:worker}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const cache=new Map();
globalThis.caches={default:{match:async k=>cache.get(k.url)?.clone(),put:async(k,v)=>cache.set(k.url,v.clone()),delete:async k=>cache.delete(k.url)}};
globalThis.fetch=async()=>{throw Error("Unexpected upstream network call")};
const server=createServer(async(req,res)=>{
 try{
 const origin="http://127.0.0.1:"+server.address().port;
 const env={PRIVATE_ORIGIN:origin,OWNER_EMAIL:"owner@example.invalid",PRIVATE_RATES_ENABLED:"true",GIFTCASH_API_KEY:"synthetic",RATE_LIMITER:{limit:async()=>({success:false})}};
 const ctx={access:{getIdentity:async()=>({email:env.OWNER_EMAIL})}};
 const request=new Request(origin+req.url,{method:req.method,headers:req.headers,...(req.method==="POST"?{body:Readable.toWeb(req),duplex:"half"}:{})});
 const response=await worker.fetch(request,env,ctx);
 res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end("fixture error")}
});
server.listen(0,"127.0.0.1",()=>console.log(server.address().port));
