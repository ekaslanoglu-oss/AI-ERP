// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Sayaç penceresi (dakika): bu süreden eski denemeler sayılmaz.
export const ATTEMPT_WINDOW_MINUTES=15;
// Giriş: aynı hesap + aynı IP 10, aynı hesap (bütün IP'ler) 100, aynı IP (bütün hesaplar) 50 başarısız/süren deneme.
// Hesap başına sınır IP ile birlikte sayılır: başkasının e-postasını bilen biri kendi IP'sinden o kişinin girişini kapatamaz;
// dağıtık tahmine karşı hesabın toplam sınırı (100) ayrıca vardır.
export const LOGIN_LIMITS=Object.freeze({pairLimit:10,subjectLimit:100,ipLimit:50});
// Kendi parolasını değiştirme: istek zaten oturumlu kişiden gelir; mevcut parola tahmini hesap başına 10 ile sınırlanır.
export const PASSWORD_CHANGE_LIMITS=Object.freeze({subjectLimit:10,ipLimit:50});
// Deneme sınırı: system.login_attempts üzerinde, danışma kilidiyle (çok instance'ta da tutarlı) sayılır.
export function createAttemptGuard(db) {
 // Parametreli sorgu yardımcısı.
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 // Dışa açılan fonksiyonlar.
 return Object.freeze({
  // Deneme hakkı ayırır: sınırlardan biri dolmuşsa false; değilse denemeyi kendi transaction'ında kaydedip true.
  // subject/ip çağıranın ürettiği 64 karakterlik özetlerdir (kişisel veri düz yazılmaz). limits: {subjectLimit, ipLimit, pairLimit};
  // null olan boyut sayılmaz.
  async reserve(subject,ip,{subjectLimit=null,ipLimit=null,pairLimit=null}={}) {
   // Deneme kaydı işlemin transaction'ından bağımsızdır (başarısız deneme de sayılır).
   return db.transaction(async transaction=>{
    // Aynı anahtarlar için farklı API instance'ları da aynı danışma kilidini alır; kilitler hep aynı sırada alınır (deadlock yok).
    for(const key of [...new Set([subject,ip])].sort()) await query('SELECT pg_advisory_xact_lock(hashtextextended(:key,0))',{key},transaction);
    // Sayılan deneme = 'attempt' − 'success' (pencere içinde): başarısız ve henüz sonuçlanmamış denemeler sayılır, başarılı deneme
    // kendi kaydını düşürür (vardiya başında ortak IP'den giren tabletler sınırı doldurmaz). Sonuçlanmamış deneme sayıldığı için
    // eşzamanlı istek seli de sınıra takılır. GREATEST sayacın eksiye inmesini önler.
    const [row]=await query(`SELECT
     GREATEST(count(*) FILTER(WHERE subject_hash=:subject AND outcome='attempt')-count(*) FILTER(WHERE subject_hash=:subject AND outcome='success'),0)::int AS subject_count,
     GREATEST(count(*) FILTER(WHERE ip_hash=:ip AND outcome='attempt')-count(*) FILTER(WHERE ip_hash=:ip AND outcome='success'),0)::int AS ip_count,
     GREATEST(count(*) FILTER(WHERE subject_hash=:subject AND ip_hash=:ip AND outcome='attempt')
      -count(*) FILTER(WHERE subject_hash=:subject AND ip_hash=:ip AND outcome='success'),0)::int AS pair_count
     FROM system.login_attempts
     WHERE outcome IN ('attempt','success') AND occurred_at>now()-make_interval(mins=>:window) AND (subject_hash=:subject OR ip_hash=:ip)`,
     {subject,ip,window:ATTEMPT_WINDOW_MINUTES},transaction);
    // Sınır verilmiş ve dolmuşsa hak yok.
    const full=(limit,count)=>limit!==null && count>=limit;
    if(full(subjectLimit,row.subject_count) || full(ipLimit,row.ip_count) || full(pairLimit,row.pair_count)) return false;
    // Deneme kaydedilir (sayaçlar bunu sayar).
    await query(`INSERT INTO system.login_attempts(subject_hash,ip_hash,outcome) VALUES(:subject,:ip,'attempt') RETURNING id`,{subject,ip},transaction);
    // Hak verildi.
    return true;
   // Transaction sonu.
   });
  // reserve sonu.
  },
  // Denemenin sonucunu (success/failure) çağıranın transaction'ında kaydeder.
  async record(subject,ip,outcome,transaction) {
   // Sonuç satırı eklenir.
   await query('INSERT INTO system.login_attempts(subject_hash,ip_hash,outcome) VALUES(:subject,:ip,:outcome) RETURNING id',{subject,ip,outcome},transaction);
  // record sonu.
  },
 // Dışa açılan nesne sonu.
 });
// createAttemptGuard sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: auth modülü / deneme sınırı (giriş, parola değiştirme; users modülünün atölye PIN'i de public index üzerinden kullanır).
 * Kayıtlar system.login_attempts'tedir; kimlik ve IP düz yazılmaz, çağıran önekli HMAC özeti verir ('email:', 'ip:',
 * 'password:', 'pin-session:', 'pin-ip:' önekleri birbirini etkilemez). Sayaç: son 15 dakikadaki 'attempt' − 'success'.
 * Üç boyut ayrı ayrı sınırlanabilir: kimlik (subject), IP ve kimlik+IP çifti. Giriş için çift sınırı (10) kullanılır; böylece
 * başkasının e-postasını bilen biri kendi IP'sinden 10 yanlış denemeyle o kişinin girişini kapatamaz (hesap kilitleme kötüye
 * kullanımı). Dağıtık tahmine karşı hesap başına toplam 100, tek IP'den tarama karşı IP başına 50 sınırı vardır.
 */
