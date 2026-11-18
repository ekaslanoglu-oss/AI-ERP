// Netlify yerel build eklentisi: /api/* yönlendirmesinin hedefini sitenin API_PROXY_TARGET ortam değişkeninden alır.
// Aynı repodan deploy edilen her Netlify sitesi (her geliştiricinin kendi ortamı) kendi Render backend'ine gider.
// Değişken yoksa netlify.toml'daki adres aynen kalır.

// /api/* kuralının yolu (netlify.toml ile aynı).
const API_PATH='/api/*';

// Değişkeni doğrular: yalnız https kökü (yol, sorgu, kullanıcı bilgisi yok); sondaki / kabul edilir.
function parseTarget(value) {
 // Boş değer: değişiklik yok.
 if(typeof value!=='string' || !value.trim()) return null;
 // Geçersiz URL hata verir.
 let url; try { url=new URL(value.trim()); } catch { throw new Error('API_PROXY_TARGET geçerli bir URL değil.'); }
 // Yalnız https kökü kabul edilir.
 if(url.protocol!=='https:' || url.username || url.password || url.search || url.hash || (url.pathname!=='/' && url.pathname!==''))
  throw new Error('API_PROXY_TARGET yalnız https kök adresi olmalı (ör. https://ornek.onrender.com).');
 // Yönlendirme hedefi.
 return `${url.origin}/api/:splat`;
// parseTarget sonu.
}

// Netlify yalnız olay adlarının (onPreBuild vb.) dışa aktarılmasına izin verir; yardımcılar dışa aktarılmaz.
// Derleme öncesi: netlify.toml'dan okunan yönlendirme kuralı güncellenir (signed, status, force korunur).
export const onPreBuild=({netlifyConfig,utils})=>{
 // Değişken okunur ve doğrulanır.
 let target; try { target=parseTarget(process.env.API_PROXY_TARGET); } catch(error) { return utils.build.failBuild(error.message); }
 // /api/* kuralı bulunur.
 const rule=netlifyConfig.redirects.find(item=>item.from===API_PATH);
 // Kural yoksa yapılandırma bozulmuştur; sessiz geçilmez.
 if(!rule) return utils.build.failBuild('netlify.toml içinde /api/* yönlendirmesi bulunamadı.');
 // Değişken yoksa varsayılan adres kalır.
 if(!target) { console.log(`API proxy hedefi (varsayılan): ${rule.to}`); return; }
 // Hedef değiştirilir.
 rule.to=target; console.log(`API proxy hedefi (API_PROXY_TARGET): ${target}`);
// onPreBuild sonu.
};

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend dağıtımı (Netlify build eklentisi). Ortak repo, her geliştiricinin ayrı Netlify + Render + Neon ortamı.
 * netlify.toml ortam değişkeni okuyamadığı için /api/* hedefi derleme sırasında netlifyConfig.redirects üzerinden değiştirilir.
 * İmza (signed = API_PROXY_SIGNING_SECRET) aynı kuralda kalır; backend PROXY_SIGNING_SECRET ve CLIENT_URL ile doğrular.
 * API_PROXY_TARGET değişince Netlify'da yeniden deploy gerekir (yönlendirme derleme anında yazılır).
 */
