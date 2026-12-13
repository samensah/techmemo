import test from 'node:test';
import assert from 'node:assert/strict';
import {zipFiles} from '../assets/zip.mjs';

test('ZIP preserves Unicode filenames, bytes, checksums and directory offsets for multiple files',async()=>{
 const files=[{name:'Sermon/notes.md',blob:new Blob(['hello'])},{name:'Sermon/音声.webm',blob:new Blob([new Uint8Array([0,1,128,255])])}];
 const zip=await zipFiles(files),bytes=new Uint8Array(await zip.arrayBuffer()),view=new DataView(bytes.buffer),encoder=new TextEncoder();
 assert.equal(zip.type,'application/zip');
 const end=bytes.length-22;
 assert.equal(view.getUint32(end,true),0x06054b50);
 assert.equal(view.getUint16(end+10,true),2);
 let central=view.getUint32(end+16,true);
 for(const [index,file] of files.entries()){
  assert.equal(view.getUint32(central,true),0x02014b50);
  const local=view.getUint32(central+42,true),nameLength=view.getUint16(local+26,true),size=view.getUint32(local+18,true);
  assert.equal(view.getUint32(local,true),0x04034b50);
  assert.equal(view.getUint16(local+6,true),0x800);
  assert.deepEqual(bytes.slice(local+30,local+30+nameLength),encoder.encode(file.name));
  assert.deepEqual(bytes.slice(local+30+nameLength,local+30+nameLength+size),new Uint8Array(await file.blob.arrayBuffer()));
  if(index===0)assert.equal(view.getUint32(local+14,true),0x3610a686);
  assert.equal(view.getUint32(local+14,true),view.getUint32(central+16,true));
  central+=46+view.getUint16(central+28,true);
 }
 assert.equal(central,end);
});
