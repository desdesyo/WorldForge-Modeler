// Modeler-only GitHub upload helper. No map snapshot or cartography code.
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function uploadReportFile({fetchImpl=globalThis.fetch,apiUrl,headers,path,content,message,branch,retries=3,timeoutMs=20000,sleep=wait}){
 if(typeof fetchImpl!=='function')throw new Error('Fetch недоступен для отправки файла');
 const url=apiUrl.replace(/\/$/,'')+'/'+path.split('/').map(encodeURIComponent).join('/');
 const request=async(method,body)=>{const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);try{return await fetchImpl(url,{method,headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});}finally{clearTimeout(timer);}};
 let lastError;
 for(let attempt=0;attempt<retries;attempt++){
  try{
   let response=await request('PUT',{message,content,branch});let result=await response.json().catch(()=>({}));
   if(response.ok)return result;
   if(response.status===401||response.status===403)throw new Error('GitHub отклонил токен или права ('+response.status+'). Проверь Contents: Read and write.');
   if(response.status===409||response.status===422){const lookup=await fetchImpl(url+'?ref='+encodeURIComponent(branch),{method:'GET',headers});if(lookup.ok){const existing=await lookup.json();if(existing?.sha){response=await request('PUT',{message,content,branch,sha:existing.sha});result=await response.json().catch(()=>({}));if(response.ok)return result;}}}
   const transient=response.status===408||response.status===429||response.status>=500;
   if(!transient)throw new Error(result.message||('GitHub API HTTP '+response.status));
   lastError=new Error(result.message||('GitHub временно недоступен: HTTP '+response.status));
  }catch(error){if(/отклонил токен|Contents: Read and write/.test(String(error?.message)))throw error;lastError=error;}
  if(attempt+1<retries)await sleep(350*(2**attempt));
 }
 throw new Error('Не удалось загрузить '+path+' после '+retries+' попыток: '+String(lastError?.message||lastError));
}
