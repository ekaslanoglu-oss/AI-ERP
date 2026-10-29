/** PLANLANDI: Müşteri iadesi.
 * Guard: source-shipment, return-quantity
 * Aynı transaction: return, quarantine-in, inspection-task, audit, outbox
 * Olay: sales.return.received
 * Eski sevk silinmez; yeni düzeltme zinciri.
 */
import { PlannedFeatureError } from '../core/planned-feature.js';
export async function execute(input, context) { throw new PlannedFeatureError('receive-customer-return henüz uygulanmadı'); }
