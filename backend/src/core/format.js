// Tarih değeri ISO metnine çevrilir; tarih değilse olduğu gibi, boşsa null (yanıt alanlarında ortak biçim).
export const iso=value=>value instanceof Date?value.toISOString():value??null;
// NUMERIC metnindeki gereksiz ondalık sıfırlar atılır ('10.5000' → '10.5', '20.0000' → '20'); boşsa null. Karşılaştırma için.
export const trimDecimal=value=>{
 if(value===null || value===undefined) return null;
 const text=String(value);
 return text.includes('.')?text.replace(/0+$/,'').replace(/\.$/,''):text;
};
// Kesin ondalık adet: '280.0000' → 2800000n (4 basamak ölçekli BigInt). Kayan nokta hatası olmadan toplama/karşılaştırma.
export function units(value) {
 const text=String(value??'0'), negative=text.startsWith('-'), [whole,fraction='']=text.replace('-','').split('.');
 return BigInt((whole||'0')+(fraction+'0000').slice(0,4))*(negative?-1n:1n);
}
// units'in tersi: 2800000n → '280', 5000n → '0.5', -12500n → '-1.25'.
export function unitsText(value) {
 const negative=value<0n, digits=(negative?-value:value).toString().padStart(5,'0');
 const result=(digits.slice(0,-4)+'.'+digits.slice(-4)).replace(/\.?0+$/,'');
 return (negative?'-':'')+(result||'0');
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / ortak biçim ve kesin ondalık yardımcıları. Önceden presenter/servis dosyalarında ayrı ayrı
 * kopyalanıyordu (iso 15 dosyada, adet yardımcıları sevkiyat ve atölyede farklı davranışla). NUMERIC değerler metin olarak
 * taşınır; hesap gerektiğinde units/unitsText ile 4 basamak ölçekli BigInt'e çevrilir.
 */
