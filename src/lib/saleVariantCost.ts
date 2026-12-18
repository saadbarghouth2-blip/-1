export type CostSaleVariant={sizeMl:330;bottlesPerCarton:40;cartonsPerSaleUnit:number};
export function validCostSaleVariant(v:unknown):v is CostSaleVariant{if(!v||typeof v!=='object')return false;const value=v as CostSaleVariant;return value.sizeMl===330&&value.bottlesPerCarton===40&&Number.isSafeInteger(value.cartonsPerSaleUnit)&&value.cartonsPerSaleUnit>0&&value.cartonsPerSaleUnit<=10000;}
const digits=(s:string)=>s.replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
// Only the chosen-size snapshot counts; a generic offer title mentioning 330
// cannot override a customer's explicit 200ml selection.
export function saleVariantMatchesSnapshot(variant:CostSaleVariant,name:string):boolean{const text=digits(name);const selected=text.match(/(?:الحجم|size)\s*[:：]\s*(\d+)\s*(?:ml|مل)(?!\w)/i);if(!selected||Number(selected[1])!==variant.sizeMl)return false;const counts=[...text.matchAll(/(\d+)\s*(?:كرتون|cartons?)/gi)].map(m=>Number(m[1]));return counts.length>0&&counts.every(n=>n===variant.cartonsPerSaleUnit);}
