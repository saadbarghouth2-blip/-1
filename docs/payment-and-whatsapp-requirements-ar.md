# متطلبات تفعيل الدفع الإلكتروني وفواتير واتساب

تم تجهيز المشروع ليستقبل إشعارات الدفع المؤكدة من **N-Genius Online – Network International** ويرسل فاتورة واتساب بعد تأكيد الدفع. لا يتم اعتبار الطلب مدفوعًا لمجرد رجوع المتصفح إلى صفحة النجاح؛ الحالة تأتي من Webhook موثّق من بوابة الدفع.

## ما تم تجهيزه في المشروع

- إنشاء جلسة دفع مؤمّنة في `supabase/functions/ngenius-create-payment` ثم نقل العميل إلى Hosted Payment Page.
- نقطة استقبال آمنة في `supabase/functions/ngenius-webhook` تتحقق من Header سري مضبوط داخل بوابة N-Genius.
- تسجيل حالات الدفع في جدول أحداث إضافي لا يعدّل الطلب الأصلي.
- تسجيل محاولات إرسال فاتورة واتساب في سجل إضافي غير قابل للتعديل أو الحذف.
- عرض آخر حالة مؤكدة للدفع داخل لوحة المبيعات، مع الرجوع للحالة القديمة إذا لم تُفعّل الجداول الجديدة بعد.
- إرسال قالب واتساب تلقائي بعد حدث دفع ناجح فقط.
- عدم حفظ بيانات البطاقة أو المفتاح السري داخل React أو GitHub.

## المطلوب من صاحب المتجر للدفع الإلكتروني

1. حساب تاجر N-Genius Online مفعّل للإنتاج لدى Network International.
2. `Service Account API Key` و`Outlet Reference` لبيئة الاختبار أولًا، ثم بيانات Live بعد الاعتماد.
3. تحديد الوسائل المفعلة: مدى، Visa، Mastercard، Apple Pay وأي وسائل أخرى متاحة بالحساب.
4. إنشاء Webhook في N-Genius Merchant Portal ووضع رابط الوظيفة المنشورة وHeader سري قوي.
5. تأكيد العملة `SAR` واسم النشاط والرقم الضريبي الذي سيظهر في الفاتورة.

مفتاح N-Genius السري وWebhook Secret يوضعان في Supabase Secrets فقط؛ لا يوضع أي مفتاح في `VITE_*` أو في محادثة عامة أو GitHub.

## المطلوب لفواتير واتساب

1. Meta Business موثّق وWhatsApp Business Account مع رقم إرسال معتمد.
2. `Phone Number ID` و`WhatsApp Business Account ID`.
3. Permanent System User Access Token بصلاحية إرسال الرسائل.
4. قالبان معتمدان من Meta، عربي وإنجليزي، وبنفس ترتيب المتغيرات التالي: اسم العميل، رقم الطلب، الإجمالي بالريال.
5. إصدار Graph API المستخدم داخل حساب Meta.
6. موافقة العميل على استقبال إشعارات الطلب على واتساب.

## خطوات التفعيل بعد استلام البيانات

1. تشغيل `docs/supabase-payment-whatsapp-events.sql` مرة واحدة في Supabase SQL Editor.
2. نشر وظيفتي `ngenius-create-payment` و`ngenius-webhook` في Supabase Edge Functions.
3. إضافة الأسرار التالية داخل Supabase فقط: `NGENIUS_API_KEY`، `NGENIUS_OUTLET_REFERENCE`، `NGENIUS_ENVIRONMENT`، `NGENIUS_SITE_URL`، `NGENIUS_WEBHOOK_HEADER_NAME`، `NGENIUS_WEBHOOK_HEADER_VALUE`، `META_WHATSAPP_TOKEN`، `META_PHONE_NUMBER_ID`، `META_GRAPH_API_VERSION`، `META_INVOICE_TEMPLATE_AR`، `META_INVOICE_TEMPLATE_EN`.
4. إضافة رابط `ngenius-webhook` إلى Webhooks في N-Genius وتحديد الـHeader السري نفسه.
5. تجربة عملية كاملة بمفاتيح الاختبار، ثم الانتقال للإنتاج.

## ملاحظة مهمة عن البيانات

الملف الجديد ينشئ جدولي `payment_events` و`invoice_events` فقط. لا يحذف ولا يحدّث أي طلب أو مبيعات موجودة، وكل سجلات الدفع والفواتير الجديدة بنظام الإضافة فقط.
