export async function blobToBase64(blob){
 if(!(blob instanceof Blob))throw new TypeError('A Blob is required.');
 const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 return btoa(binary);
}
export function base64ToBlob(encoded,mimeType='model/gltf-binary'){
 if(typeof encoded!=='string'||!encoded)throw new TypeError('A base64 payload is required.');
 const binary=atob(encoded),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 return new Blob([bytes],{type:mimeType});
}
