import { monthRange, validDay } from './adminCommission';
import type { calculatePurchaseSaleCommission } from './purchaseSaleCommission';
export type CommissionPreset='day'|'1'|'2'|'3'|'custom';
export function commissionDateRange(preset:CommissionPreset,dates:{day:string;month:string;start:string;end:string}){if(preset==='day')return {start:dates.day,end:dates.day};if(preset==='custom')return {start:dates.start,end:dates.end};try{return monthRange(dates.month,Number(preset));}catch{return {start:'',end:''};}}
export function validCommissionRange(range:{start:string;end:string}){return validDay(range.start)&&validDay(range.end)&&range.start<=range.end;}
type Result=ReturnType<typeof calculatePurchaseSaleCommission>;
export function commissionOverview(result:Result,fresh:boolean){
  const completed=result.rows.filter(row=>!row.issues.length);
  const missingOrders=result.rows.length-completed.length;
  const available=fresh&&result.policy.enabled&&result.rangeValid;
  let grossCents=0;
  for(const row of completed)for(const line of row.lines)grossCents+=Math.round(line.saleGross*100)-Math.round(line.discountGross*100)-Math.round(line.purchaseGross!*100);
  // Keep the full result incomplete; the subtotal has a separate, explicit name.
  const knownCommission=available&&completed.length>0?Math.round(Math.max(0,grossCents/1.15)*.05)/100:null;
  const knownMargin=available&&completed.length>0?Math.round(grossCents/1.15)/100:null;
  const state=!available?'unavailable':!result.rows.length?'empty':missingOrders?'partial':'ready';
  const headline=state==='empty'?0:state==='ready'?result.commission:state==='partial'?knownCommission:null;
  const basis=state==='empty'?0:state==='ready'?result.margin:state==='partial'?knownMargin:null;
  return {state,headline,basis,knownCommission,knownMargin,completedOrders:completed.length,missingOrders,totalOrders:result.rows.length} as const;
}
