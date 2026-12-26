// 'Yenile' butonunun sonucu: butona basıldıktan sonra başlayan okumalar bitti mi, hata verdi mi?
const watchers=new Set();
export async function trackRead(path,method,work) {
 // Arka planda kendi kendine çalışan bildirim zili ve kayıt komutları ekran yenilemesinden sayılmaz.
 const own=method==='GET'&&!path.startsWith('/notifications')?[...watchers]:[];
 own.forEach(w=>{w.seen++;w.open++;});
 try{return await work();}
 catch(e){own.forEach(w=>{w.failed=true;});throw e;}
 finally{own.forEach(w=>{w.open--;});}
}
// done(): izlenen okumalar bitince {seen,failed}. Kısa bekleme, art arda ya da çizimden sonra başlayan istekleri de kapsar.
export function watchReads() {
 const w={seen:0,open:0,failed:false};watchers.add(w);
 const pause=()=>new Promise(resolve=>setTimeout(resolve,60));
 return {stop:()=>watchers.delete(w),
  async done() {for(let idle=0;idle<2;){await pause();idle=w.open?0:idle+1;}return {seen:w.seen,failed:w.failed};}};
}
