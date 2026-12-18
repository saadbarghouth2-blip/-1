import { appendUnitCost, costValue, validDay, type CommissionDraft, type UnitCostVersion } from './adminCommission';
export type InvoiceCostObservation={id:string;invoiceRef:string;date:string;description:string;supplierCode:string|null;quantity:number;unitGrossSar:number;lineGrossSar:number;mappedProductId:string|null;mappingStatus:'needs-confirmation'|'verified';documentKind:'invoice'|'credit_note';vatRate:number|null};
export type InvoiceCostBundle={kind:'invoice-cost-review';version:1;currency:'SAR';observations:InvoiceCostObservation[]};
export type InvoiceRowMapping={selected:boolean;productId:string;effectiveFrom:string;purchaseUnitsPerSale:number|null;deductibleVat:number|null};
export type InvoiceImportPreview={observation:InvoiceCostObservation;mapping:InvoiceRowMapping;grossSaleUnitCost:number|null;referenceVat:number|null;issues:string[];version:UnitCostVersion|null};
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const text=(value:unknown,max=300):value is string=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const nonnegative=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100_000_000;
function keys(value:Record<string,unknown>,allowed:string[]){if(Object.keys(value).some(key=>!allowed.includes(key)))throw new Error('يحتوي الملف حقولًا غير مدعومة. استخدم ملف مراجعة التكاليف المختصر دون بيانات شخصية أو صفحات الفواتير.');}
export function parseInvoiceCostBundle(raw:string):InvoiceCostBundle{
  if(raw.length>2_000_000)throw new Error('ملف المراجعة أكبر من الحد المسموح (2 ميجابايت).');
  const data:unknown=JSON.parse(raw);
  if(!object(data))throw new Error('صيغة الملف غير صالحة.');
  keys(data,['kind','version','currency','observations']);
  if(data.kind!=='invoice-cost-review'||data.version!==1||data.currency!=='SAR'||!Array.isArray(data.observations)||!data.observations.length||data.observations.length>1000)throw new Error('استخدم ملف invoice-cost-review بالإصدار 1 والعملة SAR.');
  const ids=new Set<string>();
  for(const value of data.observations){
    if(!object(value))throw new Error('بند فاتورة غير صالح.');
    keys(value,['id','invoiceRef','date','description','supplierCode','quantity','unitGrossSar','lineGrossSar','mappedProductId','mappingStatus','documentKind','vatRate']);
    if(!text(value.id,160)||ids.has(value.id)||!text(value.invoiceRef,100)||!text(value.date,10)||!validDay(value.date)||!text(value.description)||!(value.supplierCode===null||text(value.supplierCode,100))||!nonnegative(value.quantity)||value.quantity<=0||!nonnegative(value.unitGrossSar)||!nonnegative(value.lineGrossSar)||!(value.mappedProductId===null||text(value.mappedProductId,160))||!['needs-confirmation','verified'].includes(String(value.mappingStatus))||!['invoice','credit_note'].includes(String(value.documentKind))||!(value.vatRate===null||(nonnegative(value.vatRate)&&value.vatRate<=100)))throw new Error('حقول بند فاتورة ناقصة أو مكررة أو غير صالحة. لم تُستورد أي تكلفة.');
    if(Math.abs(Math.round(value.quantity*value.unitGrossSar*100)-Math.round(value.lineGrossSar*100))>2)throw new Error('الكمية وسعر الوحدة لا يطابقان إجمالي أحد البنود؛ راجع الملف.');
    ids.add(value.id);
  }
  return data as unknown as InvoiceCostBundle;
}
export function initialInvoiceMapping(observation:InvoiceCostObservation):InvoiceRowMapping{
  // A supplier code is not a SKU. Even a proposed product mapping needs explicit review.
  return {selected:false,productId:'',effectiveFrom:observation.date,purchaseUnitsPerSale:null,deductibleVat:null};
}
export function previewInvoiceCostImport(bundle:InvoiceCostBundle,mappings:Record<string,InvoiceRowMapping>,draft:CommissionDraft,knownProductIds:Set<string>):InvoiceImportPreview[]{
  const candidates=bundle.observations.map(observation=>{
    const mapping=mappings[observation.id]??initialInvoiceMapping(observation);const issues:string[]=[];
    if(observation.documentKind==='credit_note')issues.push('إشعار دائن: مراجعة منفصلة، لا يُخفض كل التكاليف تلقائيًا');
    if(!knownProductIds.has(mapping.productId))issues.push('اختر منتجًا أو عرضًا محددًا؛ رمز المورد لا يكفي');
    if(!validDay(mapping.effectiveFrom))issues.push('راجع تاريخ السريان');
    if(!nonnegative(mapping.purchaseUnitsPerSale)||mapping.purchaseUnitsPerSale<=0)issues.push('حدد عدد وحدات الشراء في وحدة البيع / حزمة العرض');
    const grossSaleUnitCost=nonnegative(mapping.purchaseUnitsPerSale)&&mapping.purchaseUnitsPerSale>0?Math.round(observation.unitGrossSar*mapping.purchaseUnitsPerSale*100)/100:null;
    if(grossSaleUnitCost!==null&&!nonnegative(grossSaleUnitCost))issues.push('تكلفة وحدة البيع تتجاوز النطاق');
    const version:UnitCostVersion|null=grossSaleUnitCost!==null&&nonnegative(grossSaleUnitCost)?{id:`invoice:${observation.id}:${mapping.productId}:${mapping.effectiveFrom}`,productId:mapping.productId,effectiveFrom:mapping.effectiveFrom,amount:grossSaleUnitCost,basis:'gross',deductibleVat:mapping.deductibleVat,invoiceSource:{observationId:observation.id,invoiceRef:observation.invoiceRef,invoiceDate:observation.date,purchaseUnitsPerSale:mapping.purchaseUnitsPerSale!,unitGrossSar:observation.unitGrossSar,vatRate:observation.vatRate}}:null;
    if(!version||costValue(version,draft.vatMode)===null)issues.push(draft.vatMode==='unknown'?'حدد المعالجة الضريبية أولًا':'أدخل ضريبة المدخلات القابلة للاسترداد فعلًا، أو صفرًا إن لم يُسمح باستردادها');
    if(draft.unitCosts.some(v=>v.productId===mapping.productId&&v.effectiveFrom===mapping.effectiveFrom))issues.push('توجد نسخة لنفس المنتج والتاريخ؛ لن تُستبدل');
    const referenceVat=grossSaleUnitCost!==null&&observation.vatRate!==null?Math.round(grossSaleUnitCost*observation.vatRate/(100+observation.vatRate)*100)/100:null;
    return {observation,mapping,grossSaleUnitCost,referenceVat,issues,version};
  });
  const selectedCounts=new Map<string,number>();for(const row of candidates)if(row.mapping.selected){const key=`${row.mapping.productId}:${row.mapping.effectiveFrom}`;selectedCounts.set(key,(selectedCounts.get(key)??0)+1);}
  for(const row of candidates)if(row.mapping.selected&&(selectedCounts.get(`${row.mapping.productId}:${row.mapping.effectiveFrom}`)??0)>1)row.issues.push('أكثر من بند محدد لنفس المنتج والتاريخ؛ اختر مرجعًا واحدًا ولا نفترض متوسطًا');
  return candidates;
}
export function applyInvoiceCostImport(bundle:InvoiceCostBundle,mappings:Record<string,InvoiceRowMapping>,draft:CommissionDraft,knownProductIds:Set<string>,purchaseOriginConfirmed:boolean):CommissionDraft{
  if(!purchaseOriginConfirmed)throw new Error('أكد أن المستندات فواتير شراء تخص المتجر، وليست فواتير بيع لعملاء.');
  const selected=previewInvoiceCostImport(bundle,mappings,draft,knownProductIds).filter(row=>row.mapping.selected);
  if(!selected.length)throw new Error('حدد بنود الشراء المطلوب استيرادها بعد مراجعة المطابقة.');
  if(selected.some(row=>row.issues.length||!row.version))throw new Error('استكمل مراجعة كل البنود المحددة أولًا؛ لم تتغير أي تكلفة.');
  let next=draft;for(const row of selected)next=appendUnitCost(next,row.version!);
  return next;
}
