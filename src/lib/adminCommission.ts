import { validCostSaleVariant, saleVariantMatchesSnapshot, type CostSaleVariant } from './saleVariantCost';
import type { AdminOrder, AdminOrderItem } from '../services/adminDashboard';
import { validPurchaseSalePolicy, type PurchaseSalePolicy } from './purchaseSaleCommission';
export const COMMISSION_RATE = 0.05;
export type VatMode = 'unknown' | 'not_registered' | 'registered';
export type CostInput = { amount: number | null; basis: 'unknown' | 'net' | 'gross'; deductibleVat: number | null };
export type InvoiceCostSource = { observationId:string;invoiceRef:string;invoiceDate:string;purchaseUnitsPerSale:number;unitGrossSar:number;vatRate:number|null };
export type UnitCostVersion = CostInput & { id: string; productId: string; effectiveFrom: string; invoiceSource?:InvoiceCostSource; unitFingerprint?:string; saleVariant?:CostSaleVariant; purchaseEvidence?:{invoiceRefs:string[];observationIds:string[];unitConfirmation:string} };
export type OrderCostDraft = { delivery: CostInput; gateway: CostInput; other: CostInput; refundGross: number | null; returnedCostCredit: number | null; outputVat: number | null };
export type PeriodCostDraft = { operations: CostInput; marketing: CostInput; other: CostInput };
export type CommissionDraft = { version: 1; vatMode: VatMode; unitCosts: UnitCostVersion[]; orders: Record<string, OrderCostDraft>; periods: Record<string, PeriodCostDraft>; purchaseSalePolicy?:PurchaseSalePolicy; liveTaxPolicy?:{basis:'unknown'|'inclusive'|'exclusive';rate:number|null}; liveUnitExpenses?:Record<string,CostInput>;liveUnitExpenseFingerprints?:Record<string,string>;liveUnitApprovals?:Record<string,string> };
export const emptyCost = (): CostInput => ({ amount: null, basis: 'unknown', deductibleVat: null });
export const emptyOrderCost = (): OrderCostDraft => ({ delivery: emptyCost(), gateway: emptyCost(), other: emptyCost(), refundGross: null, returnedCostCredit: null, outputVat: null });
export const emptyPeriodCost = (): PeriodCostDraft => ({ operations: emptyCost(), marketing: emptyCost(), other: emptyCost() });
export const emptyCommissionDraft = (): CommissionDraft => ({ version: 1, vatMode: 'unknown', unitCosts: [], orders: {}, periods: {} });
const money = (value: number) => Math.round(value * 100);
const validAmount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && Number.isSafeInteger(money(value));
export function parseAmount(value: string): number | null { if (!value.trim()) return null; const number=Number(value); return validAmount(number) ? Math.round(number*100)/100 : null; }
export function saudiDay(value: string | Date): string | null {
  const date=value instanceof Date?value:new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  return `${parts.find(p=>p.type==='year')!.value}-${parts.find(p=>p.type==='month')!.value}-${parts.find(p=>p.type==='day')!.value}`;
}
export function validDay(day: string) { const parsed=new Date(`${day}T00:00:00Z`);return /^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===day; }
export function monthRange(endMonth: string, count: number) {
  const [year,month]=endMonth.split('-').map(Number);
  if(!/^\d{4}-\d{2}$/.test(endMonth)||month<1||month>12||![1,2,3].includes(count)) throw new Error('فترة غير صالحة');
  const start=new Date(Date.UTC(year,month-count,1)),end=new Date(Date.UTC(year,month,0));
  return { start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10) };
}
export function costValue(input: CostInput | undefined, vatMode: VatMode): number | null {
  if(!input||!validAmount(input.amount)||input.basis==='unknown'||vatMode==='unknown')return null;
  if(input.basis==='net'||vatMode==='not_registered')return money(input.amount)/100;
  if(!validAmount(input.deductibleVat)||money(input.deductibleVat)>money(input.amount))return null;
  return (money(input.amount)-money(input.deductibleVat))/100;
}
export function unitCostAt(versions: UnitCostVersion[], productId: string, day: string) {
  return versions.filter(v=>v.productId===productId&&v.effectiveFrom<=day).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
}
export function appendUnitCost(draft: CommissionDraft, version: UnitCostVersion): CommissionDraft {
  if(!version.productId||!validDay(version.effectiveFrom)||!validAmount(version.amount)||version.basis==='unknown')throw new Error('أكمل المنتج وتاريخ السريان وقيمة وأساس التكلفة.');
  // Capture actual gross invoice costs without inventing recoverable VAT. Reports
  // that need net accounting remain blocked until their own tax inputs are known.
  if(version.basis!=='gross'&&costValue(version,draft.vatMode)===null)throw new Error('حدد المعالجة الضريبية للتكلفة الصافية أولًا.');
  if(draft.unitCosts.some(v=>v.productId===version.productId&&v.effectiveFrom===version.effectiveFrom))throw new Error('يوجد سعر في نفس التاريخ؛ أضف تاريخ سريان جديدًا للحفاظ على النسخ السابقة.');
  return {...draft,unitCosts:[...draft.unitCosts,version]};
}
export type CommissionOrderRow = { order: AdminOrder; missing: string[]; productCost: number | null; delivery: number | null; gateway: number | null; other: number | null; refund: number | null; outputVat: number | null; netRevenue: number | null; margin: number | null };
export type CommissionProductRow = { productId: string; name: string; quantity: number; lineRevenue: number; acquisitionCost: number | null; missingUnits: number };
export function calculateCommission(orders: AdminOrder[], items: AdminOrderItem[], draft: CommissionDraft, range: {start:string;end:string}, paidOnly=true, unitVerification?:{catalogReady:boolean;currentUnitFingerprints:Record<string,string>}) {
  const rangeValid=validDay(range.start)&&validDay(range.end)&&range.start<=range.end;
  const selected=rangeValid?orders.filter(order=>{const day=saudiDay(order.createdAt);return day&&day>=range.start&&day<=range.end&&(!paidOnly||order.paymentStatus==='paid'||order.paymentEventStatus==='refunded');}):[];
  const productMap=new Map<string,CommissionProductRow>();
  const rows:CommissionOrderRow[]=selected.map(order=>{
    const missing:string[]=[...(order.financialDataIssues??[])]; const costs=draft.orders[order.id]??emptyOrderCost();
    const orderItems=items.filter(item=>item.orderId===order.id);const day=saudiDay(order.createdAt)!;
    let acquisition=0, completeProducts=orderItems.length>0, lineSubtotal=0;
    if(!orderItems.length)missing.push('بنود الطلب غير متاحة');
    for(const item of orderItems){
      missing.push(...(item.financialDataIssues??[]));
      if(!validAmount(item.lineTotal))missing.push('قيمة بند غير صالحة');
      const quantityValid=Number.isSafeInteger(item.quantity)&&item.quantity>0;
      const version=unitCostAt(draft.unitCosts,item.productId,day);
      const unit=costValue(version,draft.vatMode);
      if(version?.saleVariant&&!saleVariantMatchesSnapshot(version.saleVariant,item.name))missing.push('نسخة تكلفة تخص330مل×40 فقط؛ لقطة مقاس أو كراتين الطلب غير مطابقة');
      if(unitVerification&&version){const current=unitVerification.currentUnitFingerprints[item.productId];if(!unitVerification.catalogReady)missing.push('قراءة تعريف وحدة البيع غير مكتملة');else if(!version.unitFingerprint)missing.push('نسخة تكلفة بلا وصف وحدة تاريخي موثق');else if(!current||version.unitFingerprint!==current)missing.push('تعريف وحدة البيع تغير أو حذف؛ لقطة وحدة الطلب التاريخية غير متاحة');}
      if(!quantityValid||!item.productId||unit===null){completeProducts=false;missing.push(`تكلفة وحدة ${item.name}`);}else acquisition+=money(unit)*item.quantity;
      lineSubtotal+=money(item.lineTotal);
      const product=productMap.get(item.productId)??{productId:item.productId,name:item.name,quantity:0,lineRevenue:0,acquisitionCost:0,missingUnits:0};
      product.quantity+=quantityValid?item.quantity:0;product.lineRevenue+=item.lineTotal;
      if(unit===null||!quantityValid||!item.productId){product.acquisitionCost=null;product.missingUnits+=quantityValid?item.quantity:1;}else if(product.acquisitionCost!==null)product.acquisitionCost+=(money(unit)*item.quantity)/100;
      productMap.set(item.productId,product);
    }
    if(!validAmount(order.subtotal)||Math.abs(lineSubtotal-money(order.subtotal))>2)missing.push('مجموع البنود لا يطابق المجموع الفرعي');
    if(!validAmount(order.deliveryFee)||!validAmount(order.discount)||!validAmount(order.finalTotal)||Math.abs(money(order.subtotal)+money(order.deliveryFee)-money(order.discount)-money(order.finalTotal))>2)missing.push('إجمالي الطلب لا يطابق البنود والتوصيل والخصم');
    const delivery=costValue(costs.delivery,draft.vatMode),gateway=costValue(costs.gateway,draft.vatMode),other=costValue(costs.other,draft.vatMode);
    if(delivery===null)missing.push('التوصيل الفعلي');if(gateway===null)missing.push('رسوم الدفع الفعلية');if(other===null)missing.push('مصروفات الطلب الأخرى');
    const refund=validAmount(costs.refundGross)?costs.refundGross:null;
    if(refund===null)missing.push('المرتجعات/المبالغ المعادة');
    if(order.paymentEventStatus==='refunded'&&(refund===null||refund===0))missing.push('قيمة المرتجع المسجل غير مدخلة');
    if(!validAmount(order.finalTotal))missing.push('إجمالي طلب غير صالح');
    if(refund!==null&&refund>order.finalTotal)missing.push('المبلغ المعاد يتجاوز قيمة الطلب');
    const outputVat=draft.vatMode==='not_registered'?0:draft.vatMode==='registered'&&validAmount(costs.outputVat)?costs.outputVat:null;
    if(outputVat===null)missing.push('ضريبة المخرجات الصافية');
    if(outputVat!==null&&refund!==null&&outputVat>order.finalTotal-refund)missing.push('ضريبة المخرجات تتجاوز صافي المقبوض');
    const netRevenue=outputVat!==null&&refund!==null&&validAmount(order.finalTotal)?(money(order.finalTotal)-money(refund)-money(outputVat))/100:null;
    const productCost=completeProducts?acquisition/100:null;
    const returnedCostCredit=refund===0?0:validAmount(costs.returnedCostCredit)?costs.returnedCostCredit:null;
    if(returnedCostCredit===null)missing.push('تسوية تكلفة البضاعة المرتجعة');
    if(returnedCostCredit!==null&&productCost!==null&&returnedCostCredit>productCost)missing.push('تكلفة مستردة تتجاوز تكلفة البضاعة');
    const margin=missing.length===0&&netRevenue!==null&&productCost!==null&&delivery!==null&&gateway!==null&&other!==null?(money(netRevenue)-money(productCost)+money(returnedCostCredit!)-money(delivery)-money(gateway)-money(other))/100:null;
    return {order,missing:[...new Set(missing)],productCost,delivery,gateway,other,refund,outputVat,netRevenue,margin};
  });
  const period=draft.periods[`${range.start}:${range.end}`]??emptyPeriodCost();
  const overheads={operations:costValue(period.operations,draft.vatMode),marketing:costValue(period.marketing,draft.vatMode),other:costValue(period.other,draft.vatMode)};
  const missingPeriod:string[]=[];if(!rangeValid)missingPeriod.push('الفترة');if(draft.vatMode==='unknown')missingPeriod.push('المعالجة الضريبية');
  if(overheads.operations===null)missingPeriod.push('التشغيل');if(overheads.marketing===null)missingPeriod.push('التسويق');if(overheads.other===null)missingPeriod.push('مصروفات الفترة الأخرى');
  const complete=rows.length>0&&rows.every(row=>row.margin!==null)&&missingPeriod.length===0;
  const profit=complete?(rows.reduce((sum,row)=>sum+money(row.margin!),0)-money(overheads.operations!)-money(overheads.marketing!)-money(overheads.other!))/100:null;
  const estimatedCommission=profit===null?null:Math.round(Math.max(0,money(profit))*COMMISSION_RATE)/100;
  return {rows,products:[...productMap.values()],overheads,missingPeriod,profit,estimatedCommission,complete,readyOrders:rows.filter(row=>row.margin!==null).length,grossValue:rows.reduce((sum,row)=>sum+money(row.order.finalTotal),0)/100};
}
export function csvCell(value: unknown) { const text=String(value??'');const safe=/^[\s]*[=+\-@\t\r]/.test(text)?`'${text}`:text;return `"${safe.replaceAll('"','""')}"`; }
export function commissionCsv(rows: unknown[][]) { return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'); }
export function parseCommissionDraft(raw: string): CommissionDraft {
  const value=JSON.parse(raw) as CommissionDraft;
  const validCost=(cost:CostInput)=>cost&&['unknown','net','gross'].includes(cost.basis)&&(cost.amount===null||validAmount(cost.amount))&&(cost.deductibleVat===null||validAmount(cost.deductibleVat));
  if(!value||value.version!==1||!['unknown','not_registered','registered'].includes(value.vatMode)||!Array.isArray(value.unitCosts)||!value.orders||!value.periods)throw new Error('مسودة غير صالحة');
  if(value.unitCosts.some(v=>v.saleVariant!==undefined&&!validCostSaleVariant(v.saleVariant)))throw new Error('تعريف مقاس تكلفة غير صالح');
  if(value.purchaseSalePolicy!==undefined&&!validPurchaseSalePolicy(value.purchaseSalePolicy))throw new Error('سياسة عمولة فرق السعر غير صالحة');
  if(value.unitCosts.some(v=>v.purchaseEvidence&&(!Array.isArray(v.purchaseEvidence.invoiceRefs)||!Array.isArray(v.purchaseEvidence.observationIds)||v.purchaseEvidence.invoiceRefs.length>100||v.purchaseEvidence.observationIds.length>100||!v.purchaseEvidence.invoiceRefs.every(s=>typeof s==='string'&&s.length<=100)||!v.purchaseEvidence.observationIds.every(s=>typeof s==='string'&&s.length<=160)||typeof v.purchaseEvidence.unitConfirmation!=='string'||v.purchaseEvidence.unitConfirmation.length>1000)))throw new Error('مراجع تكلفة شراء غير صالحة');
  if(!value.unitCosts.every(v=>typeof v.id==='string'&&typeof v.productId==='string'&&validDay(v.effectiveFrom)&&validCost(v)&&(v.unitFingerprint===undefined||(typeof v.unitFingerprint==='string'&&v.unitFingerprint.length<=20000))&&(!v.invoiceSource||(typeof v.invoiceSource.observationId==='string'&&v.invoiceSource.observationId.length<=160&&typeof v.invoiceSource.invoiceRef==='string'&&v.invoiceSource.invoiceRef.length<=100&&validDay(v.invoiceSource.invoiceDate)&&typeof v.invoiceSource.purchaseUnitsPerSale==='number'&&Number.isFinite(v.invoiceSource.purchaseUnitsPerSale)&&v.invoiceSource.purchaseUnitsPerSale>0&&validAmount(v.invoiceSource.unitGrossSar)&&(v.invoiceSource.vatRate===null||(typeof v.invoiceSource.vatRate==='number'&&Number.isFinite(v.invoiceSource.vatRate)&&v.invoiceSource.vatRate>=0&&v.invoiceSource.vatRate<=100))))))throw new Error('تكلفة منتج غير صالحة');
  if(!Object.values(value.orders).every(o=>o&&validCost(o.delivery)&&validCost(o.gateway)&&validCost(o.other)&&(o.refundGross===null||validAmount(o.refundGross))&&(o.outputVat===null||validAmount(o.outputVat))&&(o.returnedCostCredit===null||validAmount(o.returnedCostCredit))))throw new Error('مسودة طلب غير صالحة');
  if(!Object.values(value.periods).every(p=>p&&validCost(p.operations)&&validCost(p.marketing)&&validCost(p.other)))throw new Error('مسودة فترة غير صالحة');
  if(value.liveTaxPolicy&&(!['unknown','inclusive','exclusive'].includes(value.liveTaxPolicy.basis)||!(value.liveTaxPolicy.rate===null||(typeof value.liveTaxPolicy.rate==='number'&&Number.isFinite(value.liveTaxPolicy.rate)&&value.liveTaxPolicy.rate>=0&&value.liveTaxPolicy.rate<=100))))throw new Error('سياسة ضريبة السيناريو غير صالحة');
  if(value.liveUnitExpenses&&(!value.liveUnitExpenses||Array.isArray(value.liveUnitExpenses)||!Object.values(value.liveUnitExpenses).every(validCost)))throw new Error('مصروفات سيناريو الوحدة غير صالحة');
  if(value.liveUnitExpenseFingerprints&&(typeof value.liveUnitExpenseFingerprints!=='object'||Array.isArray(value.liveUnitExpenseFingerprints)||!Object.values(value.liveUnitExpenseFingerprints).every(v=>typeof v==='string'&&v.length<=20000)))throw new Error('تعريف وحدات مصروفات السيناريو غير صالح');
  if(value.liveUnitApprovals&&(typeof value.liveUnitApprovals!=='object'||Array.isArray(value.liveUnitApprovals)||!Object.values(value.liveUnitApprovals).every(v=>typeof v==='string'&&v.length<=20000)))throw new Error('اعتمادات وحدات السيناريو غير صالحة');
  return value;
}
