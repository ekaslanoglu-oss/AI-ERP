import test from 'node:test';
import assert from 'node:assert/strict';
import {buttonTone} from '../src/shared/button-tones.js';
const all=(tone,labels)=>{for(const label of labels)assert.equal(buttonTone(label),tone,label);};
test('Kaydetme ve onay yeşil',()=>all('ok',['Kaydet','Kaydediliyor…','Reçeteyi kaydet','Kaydet (gelecek parça)','Siparişi onayla','Kalite onayı ver (COC)','Yeniden etkinleştir','Tamamla','Kabul edildi']));
test('Geri alınabilen işlem turuncu',()=>all('warn',['Pasife al','Rolü pasife al','İsteği geri al','Taslağa döndür','Kilitle','Kilitleniyor…']));
test('Silme, iptal ve ret kırmızı; "İmha edildi olarak kaydet" yeşil olmaz',()=>all('danger',['Sil','Rolü sil','İptal et','SEVKİYATI İPTAL ET','Reddet','Geçersiz yap','İmha edildi olarak kaydet','Hurdaya ayır']));
test('Diğerleri renk almaz',()=>all(null,['','Vazgeç','Listele','Kapat','Yeni teklif','Onaya gönder','Engeli kaldır','Aciliyeti kaldır','Kilidi aç','Adet kaydı','Uzun açıklaması olan bir kayıt satırı, sonunda kaydet']));
