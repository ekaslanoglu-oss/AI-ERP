// Ortak uyarı yardımcıları.
import { alertQuery,joinText,todayIso,trDate } from '../../core/alerts.js';
import { settingSql } from '../../core/app-settings.js';
import { certificateState } from './supplier-certificates.js';
const KIND_NAMES={as9100:'AS9100',iso9001:'ISO 9001',nadcap:'NADCAP',iso14001:'ISO 14001'};
// Satın alma uyarıları (K-134): süresi dolan / dolacak tedarikçi sertifikaları ve proses onayları (yalnız etkin tedarikçiler).
export function createPurchasingAlerts(db) {
 const query=alertQuery(db);
 const alert=(type,noun,row,today)=>{
  const expired=certificateState(row.valid_until,today)==='expired';
  return {key:`${type.replace('_','-')}-${expired?'expired':'expiring'}:${row.id}:${row.valid_until}`,type,severity:expired?'danger':'warning',
   title:expired?`${noun} süresi doldu`:`${noun} süresi doluyor`,text:joinText(`${row.supplier_code} ${row.supplier_name}`,row.name,row.document_no,'geçerlilik '+trDate(row.valid_until)),date:row.valid_until};
 };
 return Object.freeze({
  async certificates() {
   const today=todayIso();
   const rows=await query(`SELECT c.id::text AS id,c.kind,c.name,c.document_no,to_char(c.valid_until,'YYYY-MM-DD') AS valid_until,s.code AS supplier_code,p.legal_name AS supplier_name
    FROM purchasing.supplier_certificates c JOIN purchasing.suppliers s ON s.id=c.supplier_id JOIN accounting.parties p ON p.id=s.party_id
    WHERE c.active AND s.active AND c.valid_until<=CAST(:today AS date)+${settingSql('supplier_document_days')} ORDER BY c.valid_until,c.id`,{today});
   return rows.map(row=>alert('supplier_certificate','Tedarikçi sertifikasının',{...row,name:KIND_NAMES[row.kind]??row.name},today));
  },
  // Aynı tedarikçi + proses için daha uzun süreli onay varsa eskisi haber verilmez.
  async processApprovals() {
   const today=todayIso();
   const rows=await query(`SELECT a.id::text AS id,a.document_no,to_char(a.valid_until,'YYYY-MM-DD') AS valid_until,pt.name,s.code AS supplier_code,p.legal_name AS supplier_name
    FROM purchasing.supplier_approvals a JOIN purchasing.suppliers s ON s.id=a.supplier_id JOIN accounting.parties p ON p.id=s.party_id JOIN external.process_types pt ON pt.id=a.process_type_id
    WHERE a.status='approved' AND s.active AND a.valid_until<=CAST(:today AS date)+${settingSql('supplier_document_days')}
     AND NOT EXISTS (SELECT 1 FROM purchasing.supplier_approvals b WHERE b.supplier_id=a.supplier_id AND b.process_type_id=a.process_type_id AND b.status='approved'
      AND (b.valid_until,b.id)>(a.valid_until,a.id)) ORDER BY a.valid_until,a.id`,{today});
   return rows.map(row=>alert('supplier_approval','Tedarikçi proses onayının',row,today));
  },
 });
}
