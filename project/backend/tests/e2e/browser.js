// Yüklü Chrome'u ek paket olmadan (Chrome DevTools Protocol) süren küçük yardımcı.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function until(work,label,timeout=15000) {
 const end=Date.now()+timeout;let last;
 while(Date.now()<end){try{const value=await work();if(value)return value;}catch(e){last=e;}await sleep(100);}
 throw new Error('Beklenen olmadı: '+label+(last?' ('+last.message+')':''));
}
const chromePath=()=>[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
 '/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(path=>path&&existsSync(path));
// Her test kendi geçici profiliyle ayrı bir Chrome açar; kullanıcının tarayıcısına dokunmaz.
export async function openBrowser() {
 const path=chromePath();if(!path)throw new Error('Chrome bulunamadı; CHROME_PATH ile yolunu verin.');
 const profile=await mkdtemp(join(tmpdir(),'erp-e2e-'));
 const chrome=spawn(path,['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 const exited=new Promise(resolve=>chrome.once('exit',resolve));
 async function close(){chrome.kill();await exited;await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200}).catch(()=>{});}
 try {
  const port=await until(async()=>(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0],'Chrome açılışı');
  const target=await until(async()=>(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t=>t.type==='page'),'Chrome sayfası');
  const socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let id=0;const waiting=new Map(),errors=[];
  socket.onmessage=message=>{const data=JSON.parse(message.data);
   if(data.id){waiting.get(data.id)?.(data);waiting.delete(data.id);}
   else if(data.method==='Runtime.exceptionThrown')errors.push(data.params.exceptionDetails.exception?.description??data.params.exceptionDetails.text);
   else if(data.method==='Page.javascriptDialogOpening')send('Page.handleJavaScriptDialog',{accept:true});};
  const send=(method,params={})=>new Promise(resolve=>{waiting.set(++id,resolve);socket.send(JSON.stringify({id,method,params}));});
  async function js(expression) {
   const {result}=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
   if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description??'JS hatası');return result.result.value;
  }
  await send('Runtime.enable');await send('Page.enable');
  const text=()=>js('document.body.innerText');
  const has=value=>until(()=>js(`document.body.innerText.toLocaleLowerCase('tr').includes(${JSON.stringify(value.toLocaleLowerCase('tr'))})`),'ekranda "'+value+'"').catch(async e=>{throw new Error(e.message+'\n--- ekran ---\n'+(await text()).slice(0,1500));});
  // Yazısı tam eşleşen, görünür ve etkin düğmeye basar.
  const click=value=>until(()=>js(`(()=>{const e=[...document.querySelectorAll('button,a,summary')].find(b=>b.innerText.trim().split('\\n')[0].toLocaleLowerCase('tr')===${JSON.stringify(value.toLocaleLowerCase('tr'))}&&!b.disabled&&b.offsetParent);if(!e)return false;e.click();return true;})()`),'düğme "'+value+'"')
   .catch(async e=>{throw new Error(e.message+'\n--- ekran ---\n'+(await text()).slice(0,1500));});
  // Etiketiyle bulunan alanı kullanıcı gibi doldurur (React değişikliği görür).
  const fill=(label,value)=>until(()=>js(`(()=>{const l=[...document.querySelectorAll('label')].find(l=>l.innerText.trim().startsWith(${JSON.stringify(label)}));const e=l?.querySelector('input,select,textarea')??(l?.htmlFor&&document.getElementById(l.htmlFor));if(!e||e.disabled)return false;
   Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));return e.value===${JSON.stringify(value)};})()`),'alan "'+label+'"');
  return {send,js,text,has,click,fill,errors,close,open:url=>send('Page.navigate',{url})};
 } catch(e) {await close();throw e;}
}
