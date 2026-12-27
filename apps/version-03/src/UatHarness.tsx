import {useState} from 'react';
import {useCart} from './context/CartContext';
import {getSupabaseClient} from './lib/supabase';
import type {Product} from './data/products';
export default function UatHarness(){
 const [email,setEmail]=useState(''); const [password,setPassword]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 const {addToCart}=useCart();
 const prepare=async()=>{setBusy(true);try{
  if(import.meta.env.VITE_RIQ_UAT!=='true'||import.meta.env.VITE_SUPABASE_URL!=='https://your-project.supabase.co')throw Error('UAT-only guard failed');
  const {error}=await getSupabaseClient().auth.signInWithPassword({email,password});if(error)throw error;
  const product:Product={id:'offer-sandbox-uat',brandId:'sandbox',brand:'Sandbox',brandAr:'اختبار فقط',name:{ar:'عرض اختبار وهمي — غير مخصص للبيع',en:'Sandbox test offer — not for sale'},category:'offer',catalogGroup:'330ml',size:'330ml',quantity:50,price:1,pricingMode:'fixed',isPurchasable:true,description:{ar:'اختبار وهمي',en:'Synthetic UAT only'},features:[],benefits:[],specifications:{},inStock:true,rating:0,reviews:0,catalogOrder:0,imageType:'offer'};
  addToCart(product,1);
  localStorage.setItem('riq.delivery-city.v1','riyadh');localStorage.setItem('i18nextLng','ar');
  localStorage.setItem('reeq_checkout_data',JSON.stringify({name:'عميل اختبار وهمي',phone:'0500000000',email,address:'عنوان اختبار وهمي الرياض لا يتم التوصيل',city:'riyadh',floorLevel:'ground',lat:24.7136,lng:46.6753,locationConfirmed:true}));
  window.location.assign('/cart');
 }catch(e){setError(e instanceof Error?e.message:'Test login failed');setBusy(false);}};
 return <main dir="rtl" className="mx-auto max-w-xl p-10"><h1 className="text-2xl font-bold">اختبار Sandbox المعزول</h1><p>حساب وهمي ومنتج وهمي بقيمة ريال واحد لا يمثلان بيعًا حقيقيًا</p><label className="mt-6 block">بريد حساب الاختبار<input aria-label="Test email" className="block w-full border p-3" value={email} onChange={e=>setEmail(e.target.value)} /></label><label className="mt-4 block">كلمة مرور حساب الاختبار<input aria-label="Test password" className="block w-full border p-3" type="password" value={password} onChange={e=>setPassword(e.target.value)} /></label><button disabled={busy} onClick={()=>void prepare()} className="mt-6 rounded bg-blue-900 p-4 text-white">تسجيل الدخول وتجهيز سلة الاختبار</button>{error&&<p role="alert">{error}</p>}</main>;
}
