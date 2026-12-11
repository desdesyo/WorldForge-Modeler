const DB_NAME='worldforge-reference-library',DB_VERSION=1,STORE='images';
function openDB(){
 return new Promise((resolve,reject)=>{
  if(!('indexedDB'in globalThis)){reject(new Error('Браузер не поддерживает локальное хранилище фото.'));return}
  const request=indexedDB.open(DB_NAME,DB_VERSION);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'})};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Не удалось открыть хранилище референсов.'));
 });
}
async function withStore(mode,run){
 const db=await openDB();
 try{return await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let value;try{value=run(store)}catch(e){reject(e);return}tx.oncomplete=()=>resolve(value?.result??value);tx.onerror=()=>reject(tx.error||new Error('Ошибка сохранения референса.'));tx.onabort=()=>reject(tx.error||new Error('Операция с референсами отменена.'))})}
 finally{db.close()}
}
export async function listWorldForgeReferences(){
 return withStore('readonly',store=>store.getAll());
}
export async function saveWorldForgeReferences(files,{sourceByName={}}={}){
 const valid=[...files].filter(f=>f&&f.type?.startsWith('image/'));
 if(!valid.length)throw new Error('Выбери хотя бы одну фотографию.');
 if(valid.length>20)throw new Error('За один раз можно добавить не больше 20 фотографий.');
 for(const f of valid)if(f.size>15*1024*1024)throw new Error('Файл «'+f.name+'» больше 15 МБ.');
 const existing=await listWorldForgeReferences();
 if(existing.length+valid.length>40)throw new Error('В библиотеке максимум 40 фотографий. Удали лишние референсы.');
 const added=[];
 for(const file of valid){
  const source=sourceByName[file.name]||null;
  const record={id:source?.id||globalThis.crypto?.randomUUID?.()||('ref-'+Date.now()+'-'+Math.random().toString(36).slice(2)),name:file.name||'Референс',type:file.type,size:file.size,createdAt:Date.now(),sourceUrl:source?.sourceUrl||null,sourceTitle:source?.sourceTitle||null,referenceUse:source?.referenceUse||null,blob:file};
  await withStore('readwrite',store=>store.put(record));added.push(record);
 }
 return added;
}
export function isAllowedWorldForgeDrawingUrl(value){
 try{
  const url=new URL(value);
  return url.protocol==='https:'&&url.hostname==='raw.githubusercontent.com'&&
   ((url.pathname.startsWith('/desdesyo/WorldForge-Modeler/main/logs/')&&['.png','.jpg','.jpeg','.webp'].some(extension=>url.pathname.toLowerCase().endsWith(extension)))||['/desdesyo/CSS-Bot-Community/main/logs/playside.png','/desdesyo/CSS-Bot-Community/main/logs/backside.png'].includes(url.pathname));
 }catch{return false}
}
export async function importWorldForgeReferenceFromUrl(url,{name=null,id=null,referenceUse='model-reference'}={}){
 if(!isAllowedWorldForgeDrawingUrl(url))throw new TypeError('Разрешены только изображения из logs/ репозитория WorldForge-Modeler в ветке main.');
 const filename=name||decodeURIComponent(new URL(url).pathname.split('/').pop());
 const existing=await listWorldForgeReferences();
 const duplicate=existing.find(record=>(id?record.id===id:record.name===filename)&&record.blob instanceof Blob);
 if(duplicate)return duplicate;
 const response=await fetch(url,{mode:'cors',cache:'no-cache'});
 if(!response.ok)throw new Error('GitHub вернул HTTP '+response.status+' при загрузке чертежа.');
 const blob=await response.blob();
 if(!blob.type?.startsWith('image/')||blob.size<100)throw new Error('Загруженный файл не является корректным изображением.');
 if(blob.size>15*1024*1024)throw new Error('Чертёж больше 15 МБ.');
 const file=new File([blob],filename,{type:blob.type});
 const sourceTitle=filename==='playside.png'?'Navaja reference · playside':filename==='backside.png'?'Navaja reference · backside':filename;
 const [record]=await saveWorldForgeReferences([file],{sourceByName:{[filename]:{id,sourceUrl:url,sourceTitle,referenceUse}}});
 return record;
}
export async function deleteWorldForgeReference(id){
 return withStore('readwrite',store=>store.delete(id));
}
