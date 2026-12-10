// Express'in route grubu sınıfı.
import { Router } from 'express';
// Ortak HTTP hata sınıfı.
import { HttpError } from '../../core/http-error.js';
// Uç izinleri.
import { ACCOUNTING_PERMISSIONS as P } from './policies.js';
// /api/v1/accounting altındaki route'lar; CSRF, oturum ve izin ara katmanları auth modülünden gelir.
export function createAccountingRouter(controller,{guard,authenticate,requirePermission}) {
 // Yeni route grubu.
 const router=Router();
 // Cari verisi önbelleğe alınmaz.
 router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
 // CSRF, sonra oturum.
 router.use(guard,authenticate);
 // Cari: liste, ayrıntı, oluşturma, güncelleme.
 router.get('/parties',requirePermission(P.partiesRead),controller.listParties);
 router.get('/parties/:id',requirePermission(P.partiesRead),controller.getParty);
 router.post('/parties',requirePermission(P.partiesCreate),controller.createParty);
 router.post('/parties/:id/actions/update',requirePermission(P.partiesUpdate),controller.updateParty);
 // Diğer muhasebe kaynakları henüz uygulanmadı (sahte başarı yok).
 for(const path of ['/accounts','/periods','/journals','/account-mappings','/opening-balances','/invoices','/payments','/bank-accounts','/bank-transactions',
  '/cheques-notes','/reconciliations','/costs','/cost-rates','/fixed-assets','/depreciation','/vat-reports','/e-documents']) router.use(path,(_req,_res,next)=>next(new HttpError(501,'NOT_IMPLEMENTED')));
 // Diğer her şey 404 (cari silinmez, pasife alınır).
 router.use((_req,_res,next)=>next(new HttpError(404,'NOT_FOUND')));
 // Hazır route grubu.
 return router;
// createAccountingRouter sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / route tanımları. app.js bunu /api/v1/accounting altına bağlar.
 * Sıra: no-store → CSRF → oturum (401) → izin + zorunlu parola değişikliği (403) → işleyici. Yalnız parties uygulandı;
 * diğer muhasebe kaynakları 501, DELETE dahil tanımsız her şey 404.
 */
