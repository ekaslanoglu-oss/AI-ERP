// Buton renkleri (26 Aralık 2026): renk, butonun ne yaptığını söyler ve adından bulunur. Kural yalnız buradadır, renkler index.css'te ([data-tone]).
// ok (yeşil): kaydeder, onaylar, etkinleştirir. warn (turuncu): geri alınabilen durdurma. danger (kırmızı): siler, iptal eder, reddeder. Diğerleri mavi / nötr kalır.
// Dolu buton dolu, çerçeveli buton çerçeveli kalır: ana işlem ile yardımcı işlem ayrımı ekrandadır.
const RULES=[
 ['danger',/(^|\s)(sil|iptal|iptal et|reddet|reddedildi)$|^kaldır$|satırı kaldır$|^evet, kaldır$|yürürlükten kaldır$|^geçersiz (yap|kıl)$|hurdaya ayır$|^imha edildi/],
 ['warn',/pasife al$|geri al$|^taslağa döndür$|kilitle$|^kilitleniyor/],
 ['ok',/(^|\s)kaydet( \(.*\))?$|^kaydediliyor|(^|\s)onayla( ve kapat)?$|onayı ver( \(.*\))?$|etkinleştir$|^tamamla$|^tamamlandı|^kabul edildi$/],
];
export function buttonTone(label) {
 const text=label.replace(/\s+/g,' ').trim().toLocaleLowerCase('tr-TR');
 // Uzun metin kayıt satırıdır (ör. açıklama), işlem adı değildir.
 return text&&text.length<=45?RULES.find(([,rule])=>rule.test(text))?.[0]??null:null;
}
// Kayıt numarası / adı gösteren bağlantılar, menü ve sekmeler işlem butonu değildir.
const SKIP='.nav-item,.font-mono,.text-left,[role=tab],[role=option],[aria-pressed]';
function paint(button) {
 const tone=button.matches(SKIP)?null:buttonTone(button.textContent);
 if(tone===(button.dataset.tone??null)) return;
 if(tone) button.dataset.tone=tone; else delete button.dataset.tone;
}
// Ekran değiştikçe yeni ya da adı değişen butonları işaretler (çizimden önce çalışır, renk titremez).
export function watchButtonTones(root) {
 root.querySelectorAll('button').forEach(paint);
 const observer=new MutationObserver(changes=>{
  const found=new Set();
  for(const {type,target,addedNodes} of changes) {
   const own=(type==='characterData'?target.parentElement:target)?.closest?.('button');
   if(own) {found.add(own);continue;}
   for(const node of addedNodes) if(node.nodeType===1) {if(node.matches('button')) found.add(node);node.querySelectorAll('button').forEach(b=>found.add(b));}
  }
  found.forEach(paint);
 });
 observer.observe(root,{childList:true,subtree:true,characterData:true});
 return ()=>observer.disconnect();
}
