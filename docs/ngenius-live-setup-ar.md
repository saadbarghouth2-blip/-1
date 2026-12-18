# تشغيل N-Genius Online في متجر ريق

**ابدأ من [قائمة التجهيز والاختبار والتفعيل](./ngenius-activation-checklist-ar.md)**. الكود جاهز للتجربة بعد استلام بيانات الشركة؛ لا يوجد اعتماد Live أو اختبار حقيقي مؤكد حتى الآن. لا تُشغّل SQL أو تغيّر قاعدة الإنتاج لإتمام نشر هذه التعديلات.

تم تجهيز التكامل على **Hosted Payment Page**: بيانات البطاقة لا تدخل موقع ريق، والعميل ينتقل لصفحة الدفع المؤمّنة لدى Network International. لا يوجد مفتاح سري في الواجهة أو GitHub.

## المتغيرات السرية في Supabase

أضف القيم التالية من: **Supabase Dashboard → Edge Functions → Secrets**:

```text
NGENIUS_API_KEY=<Service Account API key>
NGENIUS_PAYMENTS_ENABLED=false
NGENIUS_OUTLET_REFERENCE=<Outlet Reference>
NGENIUS_ENVIRONMENT=live
NGENIUS_REALM=NIARABIA
NGENIUS_SITE_URL=https://xn--wgb8axa.com
NGENIUS_WEBHOOK_HEADER_NAME=X-Riq-Webhook-Token
NGENIUS_WEBHOOK_HEADER_VALUE=<long-random-secret>
```

لا تضع أي من القيم السابقة في `VITE_*` أو في Netlify/Vercel أو GitHub.

## نشر دوال Supabase

```bash
supabase functions deploy ngenius-create-payment
supabase functions deploy ngenius-payment-status
supabase functions deploy ngenius-webhook --no-verify-jwt
```

يجب أن تبقى دالة `ngenius-create-payment` محمية بالـ JWT الافتراضي؛ العميل المسجل أو الضيف الموثّق فقط يستطيع فتح صفحة دفع لطلبه.

كذلك تبقى `ngenius-payment-status` محمية؛ تتحقق من ملكية الطلب قبل استرجاع النتيجة والفاتورة. تفعيل الواجهة يتم بمتغير عام `VITE_NGENIUS_PAYMENTS_ENABLED=true` بعد التجربة والاعتماد فقط، مع تفعيل مفتاح الخادم. لا تستخدم Live في مشروع الاختبار ولا Sandbox في سجل المبيعات الفعلي.

## إعداد Webhook في بوابة N-Genius

من N-Genius Merchant Portal → Settings → Integrations → Webhooks أنشئ Webhook بهذه القيم:

```text
Name: Riq payment events
URL: https://<YOUR_SUPABASE_PROJECT_REF>.supabase.co/functions/v1/ngenius-webhook
Header key: X-Riq-Webhook-Token
Header value: <نفس قيمة NGENIUS_WEBHOOK_HEADER_VALUE>
```

اطلب من Network International اعتماد/whitelist للـ URL في بيئة Live. يجب تفعيل أحداث: `PURCHASED`, `CAPTURED`, `AUTHORISED`, `DECLINED`, `PURCHASE_FAILED`, `CANCELLED`, `REFUNDED`, و`PARTIALLY_REFUNDED`.

## ما الذي يحدث عند الدفع

1. يسجل الموقع الطلب الحالي دون تعديل أي طلب قديم.
2. ينشئ السيرفر جلسة N-Genius بالعملة SAR ويحوّل العميل لصفحة الدفع.
3. الـWebhook يتحقق من header السري ومن المبلغ والعملة قبل اعتماد «مدفوع».
4. يسجل كل تحديث كحدث دفع append-only؛ لا يتم تعديل أو حذف سجل مبيعات.
5. عند نجاح الدفع، تستمر آلية فاتورة واتساب الموجودة في المشروع من خلال سجل الحدث.

## قبل تشغيل Live

- تأكد أن `docs/supabase-payment-whatsapp-events.sql` منفذ مسبقًا؛ ينشئ جدول أحداث append-only فقط ولا يحذف أو يعيد كتابة أي مبيعات.
- تأكد من تفعيل Mada وVisa وMastercard وApple Pay في حساب التاجر؛ ظهورها في صفحة الدفع يعتمد على ما فعّلته Network International.
- نفّذ تجربة Live بمبلغ منخفض ثم راجع `payment_events` وWebhook logs قبل الإعلان عن الدفع الإلكتروني.
