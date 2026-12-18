# تفعيل الدفع الإلكتروني الحقيقي — N-Genius Online

متجر ريق يستخدم **N-Genius Online من Network International** عبر Hosted Payment Page. لا تدخل بيانات البطاقة إلى الموقع؛ تتم عملية الدفع والتحقق الثلاثي داخل بوابة الدفع نفسها.

## مسار الدفع

1. يختار العميل «دفع إلكتروني آمن» من صفحة إتمام الطلب.
2. يُسجَّل الطلب كسجل جديد فقط، دون تعديل أي طلب أو مبيعات قائمة.
3. تنشئ Supabase Edge Function جلسة دفع ثم تحوّل العميل إلى صفحة N-Genius المؤمنة.
4. يرسل N-Genius Webhook للخادم؛ الخادم يتحقق من الـHeader السري والمبلغ والعملة قبل عرض حالة «مدفوع».
5. يبقى سجل الدفع append-only، وترسل فاتورة واتساب بعد تأكيد عملية الدفع.

## الإعداد المطلوب

اتبع التعليمات التفصيلية في [ngenius-live-setup-ar.md](./ngenius-live-setup-ar.md). المطلوب من حساب التاجر:

قائمة التنفيذ الحالية: [ngenius-activation-checklist-ar.md](./ngenius-activation-checklist-ar.md). الدفع مقفول افتراضيًا، ولم تُجرَ عمليات بوابة فعلية حتى وصول بيانات الشركة.

- Service Account API Key
- Outlet Reference
- تفعيل Mada وVisa وMastercard وApple Pay حسب العقد
- إعداد Webhook مع Header سري داخل Merchant Portal
- نشر دوال `ngenius-create-payment` و`ngenius-payment-status` و`ngenius-webhook` في Supabase، دون أي SQL أو إعادة إنشاء قاعدة البيانات

لا تضف المفتاح السري في `VITE_*` أو GitHub أو أي متغير متاح للمتصفح.
