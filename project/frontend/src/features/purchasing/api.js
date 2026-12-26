// Backend'e istek atan ortak yardımcı.
import { api } from '../../lib/api.js';
// Sorgu metni: boş alanlar gönderilmez.
const queryString=values=>{
 const params=new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&String(value).trim()!=='').map(([key,value])=>[key,String(value).trim()]));
 return params.size?'?'+params:'';
};
// Tedarikçiler (K-038, K-075).
export const listSuppliers=filters=>api('/purchasing/suppliers'+queryString(filters));
export const supplierCodePreview=legalName=>api('/purchasing/suppliers/code-preview'+queryString({legal_name:legalName}));
export const getSupplier=id=>api('/purchasing/suppliers/'+encodeURIComponent(id));
export const createSupplier=(body,key)=>api('/purchasing/suppliers',{method:'POST',body,idempotencyKey:key});
// Satın alma talepleri (K-087).
export const listPurchaseRequests=filters=>api('/purchasing/requests'+queryString(filters));
export const purchaseRequestAction=(id,action,body,key)=>api('/purchasing/requests/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
// Satın alma siparişleri (K-099).
export const listPurchaseOrders=filters=>api('/purchasing/orders'+queryString(filters));
export const getPurchaseOrder=id=>api('/purchasing/orders/'+encodeURIComponent(id));
// Fason / dış proses kalemine bağlanabilecek iş emri adımları (K-111).
export const listOrderStepOptions=q=>api('/purchasing/orders/step-options'+queryString({q}));
export const getPurchaseOrderDocument=id=>api('/purchasing/orders/'+encodeURIComponent(id)+'/document');
// Kalite şartları listesi (K-144).
export const listQualityRequirements=()=>api('/purchasing/quality-requirements');
export const createPurchaseOrder=(body,key)=>api('/purchasing/orders',{method:'POST',body,idempotencyKey:key});
export const purchaseOrderAction=(id,action,body,key)=>api('/purchasing/orders/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
// Tedarikçi teklifleri (K-112): istek → cevap (fiyat) → karşılaştırma → seçilen teklif taslak siparişe.
export const listSupplierQuotes=filters=>api('/purchasing/supplier-quotes'+queryString(filters));
export const getSupplierQuote=id=>api('/purchasing/supplier-quotes/'+encodeURIComponent(id));
export const compareSupplierQuotes=group=>api('/purchasing/supplier-quotes/compare'+queryString({group}));
export const getSupplierQuoteDocument=id=>api('/purchasing/supplier-quotes/'+encodeURIComponent(id)+'/document');
export const createSupplierQuote=(body,key)=>api('/purchasing/supplier-quotes',{method:'POST',body,idempotencyKey:key});
export const supplierQuoteAction=(id,action,body,key)=>api('/purchasing/supplier-quotes/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
// Tedarikçi proses onay kayıtları (K-113).
export const listSupplierApprovals=filters=>api('/purchasing/supplier-approvals'+queryString(filters));
export const createSupplierApproval=(body,key)=>api('/purchasing/supplier-approvals',{method:'POST',body,idempotencyKey:key});
export const supplierApprovalAction=(id,action,body,key)=>api('/purchasing/supplier-approvals/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
// Sipariş kalemi için malzeme kartları ve açık talepler (izin yoksa boş liste gösterilir).
export const listStockItems=(filters={limit:100})=>api('/stock/items'+queryString(filters));
// Tedarikçi sertifikaları (K-100).
export const addCertificate=(supplierId,body,key)=>api('/purchasing/suppliers/'+encodeURIComponent(supplierId)+'/certificates',{method:'POST',body,idempotencyKey:key});
export const certificateAction=(supplierId,id,action,body,key)=>api('/purchasing/suppliers/'+encodeURIComponent(supplierId)+'/certificates/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
// Tedarikçi değerlendirme (K-100).
export const listEvaluations=filters=>api('/purchasing/evaluations'+queryString(filters));
export const getEvaluation=id=>api('/purchasing/evaluations/'+encodeURIComponent(id));
export const evaluationMetrics=(supplierId,year)=>api('/purchasing/evaluations/metrics'+queryString({supplier_id:supplierId,year}));
export const createEvaluation=(body,key)=>api('/purchasing/evaluations',{method:'POST',body,idempotencyKey:key});
export const evaluationAction=(id,action,body,key)=>api('/purchasing/evaluations/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});
export const supplierAction=(id,action,body,key)=>api('/purchasing/suppliers/'+encodeURIComponent(id)+'/actions/'+action,{method:'POST',body,idempotencyKey:key});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — HTTP çağrıları. Yetki ve doğrulama backend'dedir; komutlar Idempotency-Key ile gider.
 */
