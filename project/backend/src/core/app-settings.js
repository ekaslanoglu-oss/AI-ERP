// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Sistem ayarları (K-139): ekrandan değiştirilebilen sayılar. Kayıt yoksa varsayılan geçerlidir. Yeni ayar yalnız buraya eklenir (ekran adı frontend'de).
// PIN üst sınırı 8: tablet oturumunun kendi sınırı 10 yanlış denemedir (K-071); kişi kilidi ondan önce devreye girmelidir.
export const APP_SETTINGS=Object.freeze({
 work_order_due_days:{default:7,min:1,max:90},
 maintenance_due_days:{default:7,min:1,max:90},
 calibration_due_days:{default:7,min:1,max:90},
 supplier_document_days:{default:30,min:1,max:180},
 skill_due_days:{default:30,min:1,max:180},
 training_due_days:{default:30,min:1,max:180},
 training_evaluation_days:{default:30,min:1,max:180},
 audit_due_days:{default:30,min:1,max:180},
 complaint_response_days:{default:7,min:1,max:90},
 complaint_due_days:{default:3,min:1,max:30},
 critical_measure_interval:{default:5,min:1,max:1000},
 staff_pin_attempts:{default:5,min:3,max:8},
});
function definition(key) {
 if(!Object.hasOwn(APP_SETTINGS,key)) throw new TypeError('Bilinmeyen sistem ayarı: '+key);
 return APP_SETTINGS[key];
}
// Sorgu içinde kullanılacak ifade (tamsayı). Anahtar yalnız yukarıdaki listeden gelir; kullanıcı girdisi değildir.
export const settingSql=key=>`COALESCE((SELECT (cs.value #>> '{}')::int FROM core.settings cs WHERE cs.key='${definition(key)&&key}'),${definition(key).default})`;
// Tek ayarın geçerli değeri. Önbellek yoktur: değişiklik hemen geçerli olur.
export async function readSetting(db,key,transaction) {
 const [row]=await db.query(`SELECT ${settingSql(key)} AS value`,{transaction,type:QueryTypes.SELECT});
 return row.value;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / sistem ayarları okuyucusu (K-139; tablo core.settings). Ayarları her modül kullandığı için çekirdektedir;
 * değiştiren uç settings modülündedir (app-settings.service.js).
 */
