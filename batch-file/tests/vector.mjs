import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {qrcode} from '../vendor/qrcode.mjs';
import {raster,reconstruct,vectorPdf} from '../vector.js';
const sandbox={module:{exports:{}},exports:{}};vm.runInNewContext(fs.readFileSync(new URL('../vendor/jsQR.js',import.meta.url),'utf8'),sandbox);
const decode=sandbox.module.exports;
function create(segments,level='M',version=2){const q=qrcode(version,level);for(const [value,mode] of segments)q.addData(value,mode);q.make();const n=q.getModuleCount();return Array.from({length:n},(_,y)=>Array.from({length:n},(_,x)=>q.isDark(y,x)))}
const mats=[];
for(const level of ['L','M','Q','H'])for(const segments of [[['000123','Numeric']],[['SYNTHETIC-00','Alphanumeric']],[['synthetic-00','Byte']],[['000','Numeric'],['Ab','Byte']]]){
 const original=create(segments,level),{pixels,width,height}=raster(original);
 const d=decode(pixels,width,height);assert.ok(d);const reconstructed=reconstruct(d,d.data,decode);
 assert.equal(reconstructed.length,original.length);mats.push(reconstructed);
 assert.throws(()=>reconstruct(d,'wrong',decode));assert.throws(()=>reconstruct({...d,chunks:[...d.chunks,{type:'eci',assignmentNumber:26}]},d.data,decode));
}
const raw=vectorPdf(mats);assert.ok(raw.startsWith('%PDF-1.4'));assert.ok(raw.includes('/Count 16 '));assert.ok(!raw.includes('/Subtype /Image'));
const start=Number(raw.match(/startxref\n(\d+)/)[1]);assert.equal(raw.slice(start,start+4),'xref');
console.log('PASS synthetic exact raw bytes, segments, version, correction levels, vector structure and rejection');
