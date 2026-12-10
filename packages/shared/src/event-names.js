/** Sözleşme sabitleri; işleyici değildir. */
// Sistemde tanımlı tüm iş olaylarının adları (modül.nesne.olay biçiminde); değiştirilemez liste.
export const EVENT_NAMES = Object.freeze([
  // İş emri oluşturuldu.
  "production.work_order.created",
  // İş emri üretime serbest bırakıldı.
  "production.work_order.released",
  // Makinede operasyon başladı.
  "mes.operation.started",
  // Üretim miktarı bildirildi.
  "mes.production.reported",
  // Operasyon sonraki adıma aktarıldı.
  "production.operation.transferred",
  // İlk parça muayenesi (FAI) onaylandı.
  "quality.fai.approved",
  // Final muayene kabul edildi.
  "quality.final.accepted",
  // Uygunsuzluk için karar verildi.
  "quality.nonconformance.decided",
  // Satın alınan mal teslim alındı.
  "purchasing.goods.received",
  // Fason işlem için sevk oluşturuldu.
  "external.dispatch.created",
  // Fasondan dönüş kaydedildi.
  "external.receipt.recorded",
  // Fason dönüşü kabul edildi.
  "external.receipt.accepted",
  // Müşteriye sevkiyat yapıldı.
  "sales.shipment.dispatched",
  // Müşteri iadesi teslim alındı.
  "sales.return.received",
  // İş emri iptal edildi.
  "production.work_order.cancelled",
  // Muhasebe fişi kesinleşti.
  "accounting.journal.posted",
  // Muhasebe dönemi kapandı.
  "accounting.period.closed",
  // Müşteri siparişi onaylandı.
  "sales.order.confirmed",
  // Giriş kalite kontrol kararı verildi.
  "quality.incoming.decided",
  // Uygunsuzluk kaydı açıldı.
  "quality.nonconformance.opened",
  // Proses içi kontrol kararı verildi.
  "quality.in_process.decided",
  // Makine durumu değişti (çalışıyor/duruş vb.).
  "mes.machine.state_changed",
  // Makine alarm verdi.
  "mes.machine.alarm_raised",
  // Gelen e-posta bir kayıtla eşleştirildi.
  "external.mail.matched",
  // Dış sipariş termin tarihi değişti.
  "external.order.due_changed",
  // Satış faturası onaylandı.
  "accounting.invoice.approved",
  // Tedarikçi faturası onaylandı.
  "accounting.supplier_invoice.approved",
  // Stok kalemi minimum seviyenin altına düştü.
  "stock.item.below_min",
  // Ölçüm aletinin kalibrasyonu gecikti.
  "stock.calibration.overdue",
  // Dosyanın yeni sürümü hazır.
  "files.version.ready"
// Liste sonu.
]);

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Paylaşılan paket / olay sözleşmesi sabitleri (backend, worker ve edge-gateway ortak kullanır).
 * Modüller arası gecikebilen yan etkiler outbox deseniyle taşınacaktır: bir iş işlemi (ör. iş emri serbest bırakma) kendi
 * transaction'ı içinde outbox_events tablosuna olay yazar; worker bu olayları sırayla abonelere iletir. Olay adları
 * "modül.nesne.eylem" biçimindedir ve yalnız bu listeden seçilebilir (yazım hatasıyla sahipsiz olay üretilemez).
 * Ayrıntılı yük şeması ve sürümleme: docs/v3/event-contract.md. Şu an olay yayınlayan uygulama yoktur; liste sözleşmedir.
 */
