// Ortak HTTP yardımcıları (core/http.js): async hata iletimi, komut bağlamı, komut yanıtı.
import { asyncHandler,commandContext as context,sendCommand as send } from '../../core/http.js';
// Tedarikçi uçlarının işleyicileri.
export function createPurchasingController(suppliers) {
 return {
  listSuppliers:asyncHandler(async(req,res)=>res.json(await suppliers.list(req.query))),
  supplierCodePreview:asyncHandler(async(req,res)=>res.json(await suppliers.codePreview(req.query))),
  getSupplier:asyncHandler(async(req,res)=>res.json(await suppliers.detail(context(req),req.params.id))),
  createSupplier:asyncHandler(async(req,res)=>send(res,await suppliers.create(context(req),req.body))),
  updateSupplier:asyncHandler(async(req,res)=>send(res,await suppliers.update(context(req),req.params.id,req.body))),
  setSupplierApproval:asyncHandler(async(req,res)=>send(res,await suppliers.setApproval(context(req),req.params.id,req.body))),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: purchasing modülü / controller. req/res dönüşümü; iş kuralları suppliers.js'te.
 */
