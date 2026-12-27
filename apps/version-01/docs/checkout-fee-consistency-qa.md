# Checkout and floor-charge consistency

The combined `delivery_fee` remains unchanged. New checkout submissions also record
`floorDeliveryFee` in existing order metadata. WhatsApp, email receipt, customer
confirmation, admin details, and invoice export subtract that included floor charge
from the delivery line and show it separately. No database migration is required.

WhatsApp opens only after order persistence succeeds. Email dispatch also follows
persistence. Retrying an immutable reference with changed totals, items, customer
details, payment method, city, or floor metadata is rejected before item writes or
external dispatch. Identical retries can recover an incomplete item write.

Historical orders without valid floor-charge metadata retain their stored totals;
their floor charges are not guessed. Existing floor tariffs are unchanged. The
25 SAR regression fixture does not introduce a new tariff.

## Validation

- 42 tests passed across checkout attempts, location validation, delivery policies,
  fee breakdown, immutable persistence, admin loading, and email/WhatsApp receipts.
- TypeScript project build and Vite production build passed.
- Isolated browser QA used actual checkout/admin components and persistence/loading
  services with a localStorage-only database adapter. No production credentials,
  production writes, real payments, emails, or WhatsApp messages were used.
- At 390 and 360 CSS pixels the admin drawer showed subtotal 215, ordinary delivery
  0, floor charge 25, and total 240 without horizontal document overflow. The
  generated WhatsApp message showed the same breakdown and reference.
- A real checkout interaction using the existing second-floor tariff produced
  subtotal 215 + floor charge 20 = total 235. The captured WhatsApp URL, persisted
  local fixture, confirmation receipt, and loaded admin drawer agreed.
- Reusing that reference after changing to ground-floor delivery kept one saved
  order at 235, displayed an error, and did not open WhatsApp.
- Existing lint violations remain in unchanged code: two Leaflet `useRef<any>`
  declarations in Checkout and a state-setting effect in the admin fulfillment
  control. The other changed files passed targeted ESLint checks.

This records local emulation, not a physical-phone or production-order test.
