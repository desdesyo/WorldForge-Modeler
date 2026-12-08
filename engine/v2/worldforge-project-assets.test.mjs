import test from 'node:test';
import assert from 'node:assert/strict';
import {blobToBase64,base64ToBlob} from './worldforge-project-assets.mjs';

test('WorldForge project GLB payload survives base64 save and restore byte-for-byte',async()=>{
 const bytes=Uint8Array.from([0,1,2,3,255,71,76,66,0,42,17,128]);
 const source=new Blob([bytes],{type:'model/gltf-binary'});
 const encoded=await blobToBase64(source);
 const restored=base64ToBlob(encoded,source.type);
 assert.equal(restored.type,source.type);
 assert.deepEqual([...new Uint8Array(await restored.arrayBuffer())],[...bytes]);
});
test('WorldForge project asset decoder rejects missing payloads',()=>{
 assert.throws(()=>base64ToBlob(''),/base64 payload/);
});
