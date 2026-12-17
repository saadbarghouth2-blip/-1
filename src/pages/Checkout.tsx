import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { 
  ArrowLeft, Banknote, CheckCircle2, CreditCard, Download, FileText, Image as ImageIcon, Landmark, Mail, MapPin, Locate, Search, Navigation, ShieldCheck, Printer
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useWebAuth } from '../features/auth/WebAuthProvider';
import { saveWebCheckoutDraft } from '../lib/webCheckoutDraft';
import { clearCheckoutAttempt, getCheckoutAttempt, saveCheckoutAttempt } from '../lib/checkoutAttempt';
import { loadExternalScript, loadExternalStylesheet } from '../lib/externalAssets';
import {
  BANK_TRANSFER_DETAILS,
  MANUAL_PAYMENT_METHODS,
  NGENIUS_ONLINE_PAYMENT_METHOD,
  buildOrderWhatsAppLink,
  getManualPaymentMethodLabel,
  openWhatsAppLink,
  sendOrderEmail,
  sendOrderConfirmationEmail,
  type CheckoutPaymentMethod,
  type OrderEmailPayload,
} from '../lib/contact';
import { formatSarPrice } from '../lib/utils';
import {
  DELIVERY_CITY_OPTIONS,
  DELIVERY_DURATION_AR,
  DELIVERY_DURATION_EN,
  DELIVERY_FLOOR_OPTIONS,
  getCartDeliveryRuleState,
  getDeliveryPolicySummary,
  getFloorDeliveryFee,
  requiresFloorFeeAgreement,
  SERVICE_CITY_AR,
  SERVICE_CITY_EN,
  type DeliveryCity,
  type DeliveryFloorLevel,
} from '../lib/deliveryRules';
import ProductImage from '../components/ProductImage';
import { isOfferProduct } from '../data/products';
import { downloadInvoice, printInvoice, formatShortOrderReference, type InvoiceData, type InvoiceDownloadFormat } from '../lib/invoice';
import OrderReceiptSummary from '../components/OrderReceiptSummary';
import { getProductCityDeliveryRule, isProductAvailableInCity } from '../lib/cityDelivery';
import { useProductCatalog } from '../features/catalog/ProductCatalogProvider';

const LEAFLET_SCRIPT_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_STYLES_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';

type CheckoutFormData = {
  name: string;
  phone: string;
  email: string;
  address: string;
  city: DeliveryCity;
  floorLevel: DeliveryFloorLevel;
  lat: number;
  lng: number;
  locationConfirmed: boolean;
};

const DEFAULT_MAP_LAT = 24.7136;
const DEFAULT_MAP_LNG = 46.6753;
const MAX_ACCEPTABLE_LOCATION_ACCURACY_METERS = 150;

export default function Checkout() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const { items, totalPrice, totalItems, totalCartons, clearCart } = useCart();
  const { isConfigured, session, profile, openAccountDialog, saveProfile } = useWebAuth();
  const { selectedCity } = useProductCatalog();
  const isRTL = i18n.language === 'ar';
  const reduceConfirmationMotion = useReducedMotion();

  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const reverseGeocodeRequestRef = useRef(0);

  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<CheckoutFormData>(() => {
    const saved = localStorage.getItem('reeq_checkout_data');
    const savedData = saved ? JSON.parse(saved) : null;

    return savedData ? {
      ...savedData,
      email: savedData.email ?? '',
      city: DELIVERY_CITY_OPTIONS.some((city) => city.id === savedData.city) ? savedData.city : (selectedCity ?? 'riyadh'),
      floorLevel: savedData.floorLevel ?? 'ground',
      locationConfirmed: savedData.locationConfirmed === true,
    } : {
      name: '',
      phone: '',
      email: '',
      address: '',
      city: selectedCity ?? 'riyadh',
      floorLevel: 'ground',
      lat: DEFAULT_MAP_LAT,
      lng: DEFAULT_MAP_LNG,
      locationConfirmed: false,
    };
  });

  // Persist form data to localStorage
  useEffect(() => {
    localStorage.setItem('reeq_checkout_data', JSON.stringify(formData));
  }, [formData]);

  // Keep checkout aligned with the city selected while browsing the catalog.
  // This only stores the selected city; it never stores device coordinates.
  useEffect(() => {
    if (!selectedCity) return;
    setFormData((current) => current.city === selectedCity ? current : { ...current, city: selectedCity });
  }, [selectedCity]);

  const [showMap, setShowMap] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [isLeafletReady, setIsLeafletReady] = useState(false);
  const [mapLoadError, setMapLoadError] = useState('');

  const [orderRecordNotice, setOrderRecordNotice] = useState('');
  const [checkoutAttempt] = useState(() => getCheckoutAttempt(JSON.stringify(
    items.map((item) => [item.product.id, item.quantity, item.selectedSize ?? null, item.product.price]),
  )));
  const [confirmedOrderChannel, setConfirmedOrderChannel] = useState<'whatsapp' | 'email' | null>(checkoutAttempt.confirmedChannel ?? null);
  const [confirmedInvoice, setConfirmedInvoice] = useState<InvoiceData | null>(checkoutAttempt.invoiceSnapshot ?? null);
  const [isPrintingInvoice, setIsPrintingInvoice] = useState(false);
  const [isRecordingOrder, setIsRecordingOrder] = useState(false);
  const [invoiceDownloadFormat, setInvoiceDownloadFormat] = useState<InvoiceDownloadFormat | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('cash_on_delivery');
  const [isAwaitingNgeniusConfirmation] = useState(
    () => new URLSearchParams(window.location.search).get('payment') === 'ngenius',
  );
  const orderReference = checkoutAttempt.reference;
  // A synchronous guard also covers clicks before React renders disabled buttons.
  const submissionInFlightRef = useRef(false);
  const submittedOrderRef = useRef(Boolean(checkoutAttempt.confirmedChannel));
  const recordedOrderRef = useRef(false);
  const orderEmailSentRef = useRef(false);
  const customerEmailSentRef = useRef<boolean | null>(null);

  const finishConfirmedOrder = () => {
    clearCheckoutAttempt();
    clearCart();
    navigate('/', { replace: true });
  };

  const confirmSubmittedOrder = (channel: 'email' | 'whatsapp') => {
    submittedOrderRef.current = true;
    const invoiceSnapshot = buildCurrentInvoiceData();
    saveCheckoutAttempt({ ...checkoutAttempt, confirmedChannel: channel, invoiceSnapshot });
    setConfirmedInvoice(invoiceSnapshot);
    setConfirmedOrderChannel(channel);
  };

  useEffect(() => {
    if (!confirmedOrderChannel) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [confirmedOrderChannel]);

  const deliveryRule = getCartDeliveryRuleState(items);
  const unavailableCityItems = items.filter((item) => !isProductAvailableInCity(item.product, formData.city));
  const hasUnavailableCityItems = unavailableCityItems.length > 0;
  const usesCustomCityDelivery = items.some((item) => (item.product.cityDeliveryRules?.length ?? 0) > 0);
  const cityDeliveryFee = usesCustomCityDelivery && !hasUnavailableCityItems
    ? items.reduce((highestFee, item) => {
      const rule = getProductCityDeliveryRule(item.product, formData.city);
      return rule.deliveryMode === 'free' || rule.deliveryFee === 0 ? highestFee : Math.max(highestFee, rule.deliveryFee ?? 25);
    }, 0)
    : null;
  const deliveryFee = cityDeliveryFee ?? deliveryRule.deliveryFee;
  const hasFreeDelivery = deliveryFee === 0;
  const floorDeliveryFee = getFloorDeliveryFee(formData.floorLevel);
  const needsFloorAgreement = requiresFloorFeeAgreement(formData.floorLevel);
  const totalDeliveryFee = deliveryFee + floorDeliveryFee;
  const finalTotal = totalPrice + totalDeliveryFee;
  const deliveryPolicy = getDeliveryPolicySummary(isRTL);
  const normalizedCustomerEmail = formData.email.trim().toLowerCase();
  const hasValidOptionalEmail = !normalizedCustomerEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedCustomerEmail);
  const canSubmitCustomerDetails = Boolean(
    formData.name.trim()
      && formData.phone.trim()
      && formData.address.trim()
      && DELIVERY_CITY_OPTIONS.some((city) => city.id === formData.city)
      && !hasUnavailableCityItems
      && hasValidOptionalEmail
  );
  const selectedPaymentMethodLabel = getManualPaymentMethodLabel(paymentMethod, isRTL);
  const deliveryAddress = formData.address.trim();
  const paymentMethodIcons = {
    cash_on_delivery: Banknote,
    bank_transfer: Landmark,
    pos_on_delivery: CreditCard,
    ngenius_online: ShieldCheck,
  } satisfies Record<CheckoutPaymentMethod, typeof Banknote>;

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (!isAwaitingNgeniusConfirmation || query.get('payment') !== 'ngenius') return;

    setStep(2);
    setOrderRecordNotice(isRTL
      ? 'تم الرجوع من صفحة الدفع. جارٍ تأكيد حالة العملية بشكل آمن؛ لا تكرر الدفع أو ترسل الطلب مرة أخرى.'
      : 'You have returned from the payment page. The final status is being confirmed securely; please do not pay or submit the order again.');
  }, [isAwaitingNgeniusConfirmation, isRTL]);

  useEffect(() => {
    if (!profile) {
      return;
    }

    setFormData((current) => ({
      ...current,
      name: current.name || profile.fullName || '',
      phone: current.phone || profile.phone || '',
      email: current.email || session?.email || profile.email || '',
      address: current.address || profile.defaultAddress || '',
      lat: current.address ? current.lat : (profile.defaultLat ?? current.lat),
      lng: current.address ? current.lng : (profile.defaultLng ?? current.lng),
      locationConfirmed: current.locationConfirmed || Boolean(
        !current.address && Number.isFinite(profile.defaultLat) && Number.isFinite(profile.defaultLng)
      ),
    }));
  }, [profile, session?.email]);

  useEffect(() => {
    if (!showMap) {
      return;
    }

    let isCancelled = false;
    setMapLoadError('');

    Promise.all([
      loadExternalStylesheet(LEAFLET_STYLES_URL),
      loadExternalScript(LEAFLET_SCRIPT_URL),
    ])
      .then(() => {
        if (!isCancelled) {
          setIsLeafletReady(true);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setMapLoadError(
            isRTL
              ? 'تعذر تحميل الخريطة الآن. يمكنك كتابة العنوان يدويًا والمتابعة.'
              : 'Unable to load the map right now. You can enter the address manually and continue.'
          );
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [isRTL, showMap]);

  // Leaflet Map Initialization & Rendering Fix
  useEffect(() => {
    if (showMap && isLeafletReady && mapContainerRef.current && !mapRef.current) {
      const L = (window as any).L;
      if (!L) return;

      mapRef.current = L.map(mapContainerRef.current).setView([formData.lat, formData.lng], 12);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(mapRef.current);

      const icon = L.divIcon({
        className: 'riq-location-marker',
        html: '<span aria-hidden="true" style="display:grid;place-items:center;width:42px;height:42px;border-radius:50% 50% 50% 0;background:#153b66;border:4px solid #fff;box-shadow:0 8px 20px rgba(15,59,102,.32);transform:rotate(-45deg)"><span style="display:block;width:11px;height:11px;border-radius:999px;background:#60c7e8;box-shadow:0 0 0 4px rgba(96,199,232,.22)"></span></span>',
        iconSize: [42, 42],
        iconAnchor: [21, 39],
      });

      markerRef.current = L.marker([formData.lat, formData.lng], {
        draggable: true,
        icon: icon
      }).addTo(mapRef.current);

      markerRef.current.on('dragend', async () => {
        const position = markerRef.current.getLatLng();
        updateLocationData(position.lat, position.lng);
      });

      mapRef.current.on('click', (e: any) => {
        const { lat, lng } = e.latlng;
        markerRef.current.setLatLng([lat, lng]);
        updateLocationData(lat, lng);
      });

      setTimeout(() => {
        if (mapRef.current) mapRef.current.invalidateSize();
      }, 300);
    }

    return () => {
      if (!showMap && mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, [formData.lat, formData.lng, isLeafletReady, showMap]);

  useEffect(() => {
    if (!showMap || !mapRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize();
      }
    }, 100);

    return () => {
      window.clearTimeout(timer);
    };
  }, [showMap]);

  const updateLocationData = async (lat: number, lng: number) => {
    const requestId = reverseGeocodeRequestRef.current + 1;
    reverseGeocodeRequestRef.current = requestId;
    setFormData((prev) => ({ ...prev, lat, lng, locationConfirmed: true }));
    
    // Reverse Geocoding (Free Nominatim API)
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=${isRTL ? 'ar' : 'en'}`);
      if (!response.ok) return;
      const data = await response.json();
      if (requestId === reverseGeocodeRequestRef.current && data.display_name) {
        setFormData((prev) => ({ ...prev, address: data.display_name }));
      }
    } catch (error) {
      console.error("Reverse geocoding error:", error);
    }
  };

  const getUserLocation = () => {
    setIsLocating(true);
    if (!navigator.geolocation) {
      setIsLocating(false);
      setShowMap(true);
      alert(isRTL ? 'هذا الجهاز لا يدعم تحديد الموقع. اختر موقعك من الخريطة.' : 'Location is not supported on this device. Choose your location on the map.');
      return;
    }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          setLocationAccuracy(Math.round(accuracy));
          if (accuracy > MAX_ACCEPTABLE_LOCATION_ACCURACY_METERS) {
            setIsLocating(false);
            setShowMap(true);
            alert(isRTL
              ? `دقة الموقع الحالية ضعيفة (حوالي ${Math.round(accuracy)} متر). حرّك العلامة على الخريطة للمكان الصحيح.`
              : `Current location accuracy is low (about ${Math.round(accuracy)}m). Move the marker to the exact place.`);
            return;
          }
          
          if (mapRef.current && markerRef.current) {
            mapRef.current.setView([latitude, longitude], 16);
            markerRef.current.setLatLng([latitude, longitude]);
          }
          
          updateLocationData(latitude, longitude);
          setIsLocating(false);
          setShowMap(true);
        },
        () => {
          setIsLocating(false);
          setShowMap(true);
          alert(isRTL ? "عفواً، لا يمكن الوصول لموقعك الحالي. يرجى تفعيله من الإعدادات." : "Unable to retrieve your location. Please enable GPS.");
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
      );
    }
  };

  const saveCurrentOrderDraft = () => saveWebCheckoutDraft({
    reference: orderReference,
    customerName: formData.name,
    customerPhone: formData.phone,
    customerAddress: deliveryAddress,
    customerLat: formData.locationConfirmed ? formData.lat : undefined,
    customerLng: formData.locationConfirmed ? formData.lng : undefined,
    subtotal: totalPrice,
    deliveryFee: totalDeliveryFee,
    discount: 0,
    finalTotal,
    locale: isRTL ? 'ar' : 'en',
    items: items.map((item) => ({
      productId: item.product.id,
      name: `${isRTL ? item.product.name.ar : item.product.name.en}${item.selectedSize ? ` (${isRTL ? 'الحجم' : 'size'}: ${item.selectedSize})` : ''}`,
      quantity: item.quantity,
      cartonQuantity: isOfferProduct(item.product) ? item.product.quantity * item.quantity : item.quantity,
      unitPrice: item.product.price ?? 0,
      lineTotal: (item.product.price ?? 0) * item.quantity,
      image: item.product.image ?? '',
    })),
  });

  const buildCurrentOrderPayload = (): OrderEmailPayload => ({
      orderReference,
      customerName: formData.name.trim(),
      phone: formData.phone.trim(),
      address: deliveryAddress,
      lat: formData.locationConfirmed ? formData.lat : undefined,
      lng: formData.locationConfirmed ? formData.lng : undefined,
      email: normalizedCustomerEmail || session?.email || undefined,
      items: items.map((item) => ({
        name: `${isRTL ? item.product.name.ar : item.product.name.en}${item.selectedSize ? ` (${isRTL ? 'الحجم' : 'size'}: ${item.selectedSize})` : ''}`,
        quantity: item.quantity,
        unitPrice: item.product.price ?? 0,
        lineTotal: (item.product.price ?? 0) * item.quantity,
      })),
      totalItems: totalCartons,
      subtotal: totalPrice,
      deliveryFee: totalDeliveryFee,
      discount: 0,
      finalTotal,
      paymentMethod,
      paymentStatus: paymentMethod === 'bank_transfer' ? 'pending_verification' : 'unpaid',
      isRTL,
    });

  const buildCurrentInvoiceData = (): InvoiceData => ({
    invoiceNumber: `INV-${orderReference}`,
    orderNumber: orderReference,
    issuedAt: new Date(),
    customerName: formData.name.trim(),
    customerPhone: formData.phone.trim(),
    customerEmail: normalizedCustomerEmail || session?.email || null,
    customerAddress: deliveryAddress,
    paymentMethod: selectedPaymentMethodLabel,
    paymentStatus: paymentMethod === 'bank_transfer' ? 'pending_verification' : 'unpaid',
    items: items.map((item) => ({
      name: `${isRTL ? item.product.name.ar : item.product.name.en}${item.selectedSize ? ` (${isRTL ? 'الحجم' : 'size'}: ${item.selectedSize})` : ''}`,
      quantity: item.quantity,
      unitPrice: item.product.price ?? 0,
      lineTotal: (item.product.price ?? 0) * item.quantity,
    })),
    subtotal: totalPrice,
    deliveryFee: totalDeliveryFee,
    discount: 0,
    total: finalTotal,
  });

  const handleInvoiceDownload = async (format: InvoiceDownloadFormat) => {
    if (!confirmedInvoice && !canSubmitCustomerDetails) return;
    setInvoiceDownloadFormat(format);
    setOrderRecordNotice('');
    try {
      await downloadInvoice(confirmedInvoice ?? buildCurrentInvoiceData(), format);
      setOrderRecordNotice(
        isRTL
          ? `تم تنزيل الفاتورة ${format === 'pdf' ? 'PDF' : 'كصورة'} بنجاح.`
          : `The invoice was downloaded successfully as ${format === 'pdf' ? 'PDF' : 'an image'}.`,
      );
    } catch (error) {
      console.error('Unable to generate the order invoice.', error);
      setOrderRecordNotice(isRTL ? 'تعذر تجهيز الفاتورة الآن. حاول مرة أخرى.' : 'The invoice could not be generated. Please try again.');
    } finally {
      setInvoiceDownloadFormat(null);
    }
  };

  const handleInvoicePrint = async () => {
    setIsPrintingInvoice(true);
    try {
      await printInvoice(confirmedInvoice ?? buildCurrentInvoiceData());
    } catch {
      setOrderRecordNotice(isRTL ? 'تعذر فتح الطباعة. يمكنك تنزيل نسخة PDF بدلًا منها.' : 'Printing could not open. Please download the PDF instead.');
    } finally {
      setIsPrintingInvoice(false);
    }
  };

  const recordSubmittedOrder = async (channel: 'whatsapp' | 'email' | 'online') => {
    if (recordedOrderRef.current) return;
    const draft = saveCurrentOrderDraft();

    if (!isConfigured) {
      throw new Error('Supabase connection is not configured.');
    }

    const { persistSubmittedWebOrder } = await import('../services/webAccount');
    await persistSubmittedWebOrder(
      normalizedCustomerEmail || session?.email || null,
      draft,
      {
        channel,
        paymentMethod,
        paymentStatus: paymentMethod === 'bank_transfer' ? 'pending_verification' : 'unpaid',
      },
    );
    recordedOrderRef.current = true;
    if (session?.email) {
      try {
        await saveProfile({
          fullName: formData.name.trim(), phone: formData.phone.trim(),
          defaultAddress: deliveryAddress,
          defaultLat: formData.locationConfirmed ? formData.lat : null,
          defaultLng: formData.locationConfirmed ? formData.lng : null,
          locale: isRTL ? 'ar' : 'en',
        });
      } catch (profileError) {
        // A saved order remains successful even if optional account details fail.
        console.error('Unable to save checkout contact details.', profileError);
      }
    }
  };

  const handleOnlinePayment = async () => {
    if (submissionInFlightRef.current || submittedOrderRef.current) return;
    if (!deliveryRule.canDeliver) {
      navigate('/cart');
      return;
    }
    if (!canSubmitCustomerDetails) {
      setStep(1);
      return;
    }
    if (!isConfigured) {
      setOrderRecordNotice(isRTL
        ? 'الدفع الإلكتروني يحتاج تفعيل اتصال المتجر الآمن قبل المتابعة.'
        : 'Secure online payment requires the store connection to be configured first.');
      return;
    }

    submissionInFlightRef.current = true;
    setIsRecordingOrder(true);
    setOrderRecordNotice('');
    try {
      await recordSubmittedOrder('online');
      const { startNgeniusHostedPayment } = await import('../services/nGenius');
      const payment = await startNgeniusHostedPayment(orderReference);
      window.location.assign(payment.paymentUrl);
    } catch (error) {
      console.error('Unable to start N-Genius payment.', error);
      setOrderRecordNotice(isRTL
        ? 'تعذر فتح صفحة الدفع الآمن الآن. لم يتم خصم أي مبلغ؛ جرّب مرة أخرى أو اختر طريقة دفع أخرى.'
        : 'The secure payment page could not be opened. No amount has been charged; please try again or choose another payment method.');
      setIsRecordingOrder(false);
      submissionInFlightRef.current = false;
    }
  };

  const handleWhatsAppOrder = () => {
    if (submissionInFlightRef.current || submittedOrderRef.current) return;
    if (!deliveryRule.canDeliver) {
      navigate('/cart');
      return;
    }

    if (!canSubmitCustomerDetails) {
      setStep(1);
      return;
    }

    const submittedPayload = buildCurrentOrderPayload();
    const whatsappLink = buildOrderWhatsAppLink(submittedPayload);
    saveCurrentOrderDraft();

    submissionInFlightRef.current = true;
    setIsRecordingOrder(true);
    setOrderRecordNotice('');
    if (isConfigured) {
      void recordSubmittedOrder('whatsapp')
        .then(() => {
          setOrderRecordNotice(isRTL ? 'تم تأكيد طلبك بنجاح.' : 'Your order was confirmed successfully.');
          confirmSubmittedOrder('whatsapp');
          if (submittedPayload.email?.trim()) {
            void sendOrderConfirmationEmail(submittedPayload)
              .then(() => {
                customerEmailSentRef.current = true;
                setOrderRecordNotice(isRTL ? 'تم تأكيد طلبك وإرسال نسخة الفاتورة إلى بريدك الإلكتروني.' : 'Your order is confirmed and an invoice copy was sent to your email.');
              })
              .catch((error) => {
                customerEmailSentRef.current = false;
                console.error('Unable to send the optional WhatsApp order email confirmation.', error);
                setOrderRecordNotice(isRTL ? 'تم تأكيد طلبك بنجاح. تعذر إرسال نسخة البريد؛ يمكنك تنزيل الفاتورة من هنا.' : 'Your order is confirmed. Email delivery failed; download your invoice here.');
              });
          }
        })
        .catch((error) => {
          console.error('Unable to record the submitted website order.', error);
          setOrderRecordNotice(
            isRTL
              ? 'تم فتح واتساب، لكن تعذر تأكيد الطلب على الموقع. راجع خدمة العملاء قبل المحاولة مجددًا.'
              : 'WhatsApp opened, but your order could not be confirmed on the website. Please contact customer service before trying again.',
          );
        })
        .finally(() => {
          submissionInFlightRef.current = false;
          setIsRecordingOrder(false);
        });
    } else {
      setIsRecordingOrder(false);
      submissionInFlightRef.current = false;
      setOrderRecordNotice(
        isRTL
          ? 'تم فتح واتساب، لكن تعذر تأكيد الطلب على الموقع. راجع خدمة العملاء قبل المحاولة مجددًا.'
          : 'WhatsApp opened, but your order could not be confirmed on the website. Please contact customer service before trying again.',
      );
    }

    openWhatsAppLink(whatsappLink);
  };

  const handleEmailOrder = async () => {
    if (submissionInFlightRef.current || submittedOrderRef.current) return;
    if (!deliveryRule.canDeliver) {
      navigate('/cart');
      return;
    }

    if (!canSubmitCustomerDetails) {
      setStep(1);
      return;
    }

    submissionInFlightRef.current = true;
    setIsRecordingOrder(true);
    setOrderRecordNotice('');

    try {
      if (!orderEmailSentRef.current) {
        const emailResult = await sendOrderEmail(buildCurrentOrderPayload());
        customerEmailSentRef.current = emailResult.customerConfirmationSent;
        orderEmailSentRef.current = true;
      }

      setOrderRecordNotice(
        isRTL
          ? customerEmailSentRef.current === false
            ? 'تم تأكيد طلبك بنجاح. تعذر إرسال نسخة البريد؛ يمكنك تنزيل الفاتورة من هنا.'
            : customerEmailSentRef.current
            ? 'تم تأكيد طلبك وإرساله بنجاح، وبعتنالك رسالة تأكيد على بريدك الإلكتروني.'
            : 'تم تأكيد طلبك وإرساله بنجاح.'
          : customerEmailSentRef.current === false
            ? 'Your order is confirmed. Email delivery failed; download your invoice here.'
            : customerEmailSentRef.current
            ? 'Your order was confirmed successfully. We also sent a confirmation to your email.'
            : 'Your order was confirmed and sent successfully.',
      );

      await recordSubmittedOrder('email');
      confirmSubmittedOrder('email');
    } catch (error) {
      console.error('Unable to send the order with EmailJS.', error);
      setOrderRecordNotice(
        isRTL
          ? 'تعذر تأكيد الطلب كاملًا. جرّب مرة أخرى أو أرسله عبر واتساب.'
          : 'The order could not be confirmed completely. Try again or send it through WhatsApp.',
      );
    } finally {
      submissionInFlightRef.current = false;
      setIsRecordingOrder(false);
    }
  };

  if (!confirmedOrderChannel && (items.length === 0 || !deliveryRule.canDeliver || hasUnavailableCityItems)) {
    return (
      <main className="relative z-10 flex min-h-screen items-center justify-center bg-gray-50/50 px-4 py-20">
        <div className="w-full max-w-lg rounded-[2.5rem] border border-amber-100 bg-white p-8 text-center shadow-xl shadow-gray-200/40">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-amber-50 text-amber-600">
            <MapPin className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-black text-gray-900">
            {isRTL ? 'الطلب غير جاهز للتوصيل' : 'Order is not ready for delivery'}
          </h1>
          <p className="mt-3 text-sm font-semibold leading-7 text-gray-500">
            {items.length === 0
              ? (isRTL ? 'السلة فارغة الآن. اختر المنتجات أولًا قبل إتمام الطلب.' : 'Your cart is empty. Choose products before checkout.')
              : hasUnavailableCityItems
                ? (isRTL
                    ? `بعض منتجات السلة غير متاحة للتوصيل إلى ${DELIVERY_CITY_OPTIONS.find((city) => city.id === formData.city)?.labelAr ?? 'المدينة المختارة'}. عدّل المدينة أو ارجع للسلة.`
                    : 'Some cart items are not available in the selected delivery city. Change the city or return to your cart.')
                : isRTL
                  ? `الطلب لم يصل للحد الأدنى. أضف ${deliveryRule.getMinimumShortfall(true)} لإتمام الطلب.`
                  : `The order is below the minimum. Add ${deliveryRule.getMinimumShortfall(false)} to check out.`}
          </p>
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="mt-6 w-full rounded-3xl bg-[#153b66] px-5 py-4 text-base font-black text-white transition hover:bg-[#0f2f53]"
          >
            {isRTL ? 'الرجوع للسلة' : 'Back to cart'}
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen py-16 sm:py-24 bg-gray-50/50 relative z-10">
      <div className="w-full px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Main Delivery Flow */}
          <div className="lg:col-span-7">
            <div className="flex items-center gap-4 mb-10">
              <button 
                onClick={() => step === 1 ? navigate('/cart') : setStep(1)}
                className="w-10 h-10 rounded-2xl bg-white shadow-sm border border-gray-100 flex items-center justify-center text-gray-400 hover:text-[#153b66] transition-all sm:w-12 sm:h-12"
              >
                <ArrowLeft className={`w-5 h-5 sm:w-6 sm:h-6 ${isRTL ? 'rotate-180' : ''}`} />
              </button>
              <div>
                <h1 className="text-3xl font-black text-gray-900">{isRTL ? 'تحديد الموقع والتوصيل' : 'Delivery & Location'}</h1>
                <p className="text-gray-400 mt-1 text-sm font-medium">{isRTL ? (step === 1 ? 'حدّد موقعك بدقة عالية' : 'تأكيد الطلب') : (step === 1 ? 'Set your location accurately' : 'Order confirmation')}</p>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div key="step1" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -30 }} className="space-y-6">
                  <div className={`rounded-3xl border p-4 sm:p-5 ${session ? 'border-emerald-200 bg-emerald-50/90' : 'border-[#153b66]/10 bg-[#153b66]/5'}`}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-black text-gray-900">
                          {session
                            ? (isRTL ? 'أنت مسجل الآن داخل الحساب' : 'You are signed in now')
                            : (isRTL ? 'التسجيل اختياري لحفظ بياناتك وطلباتك' : 'Signing in is optional to save your details and orders')}
                        </p>
                        <p className="mt-1 text-sm leading-7 text-gray-600">
                          {session
                            ? (isRTL
                                ? `سيتم استخدام ${session.email ?? 'حسابك'} لحفظ بيانات هذا الطلب داخل حسابك.`
                                : `${session.email ?? 'Your account'} will be used to save this order and your details.`)
                            : (isRTL
                                ? 'يمكنك إكمال الطلب كضيف، أو تسجيل الدخول بالإيميل لحفظ الاسم والجوال والعنوان والطلبات الناجحة.'
                                : 'You can continue as a guest, or sign in with email to save your name, phone, address, and successful orders.')}
                        </p>
                        {!session && !isConfigured ? (
                          <p className="mt-2 text-sm font-semibold text-[#153b66]">
                            {isRTL
                              ? 'يمكنك المتابعة الآن كضيف بشكل طبيعي. خيار حفظ البيانات داخل الحساب سيظهر هنا عند تفعيله.'
                              : 'You can continue right now as a guest normally. The option to save your details in an account will appear here once it is enabled.'}
                          </p>
                        ) : null}
                      </div>
                      {!session ? (
                        isConfigured ? (
                        <button
                          type="button"
                          onClick={openAccountDialog}
                          className="inline-flex items-center justify-center rounded-full bg-[#153b66] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#0f2f53]"
                        >
                          {isRTL ? 'سجّل بالإيميل' : 'Sign in with email'}
                        </button>
                        ) : (
                          <span className="inline-flex items-center justify-center rounded-full border border-[#153b66]/15 bg-white px-5 py-3 text-sm font-bold text-[#153b66]">
                            {isRTL ? 'الطلب كضيف مفعّل الآن' : 'Guest checkout is active now'}
                          </span>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={openAccountDialog}
                          className="inline-flex items-center justify-center rounded-full border border-emerald-200 bg-white px-5 py-3 text-sm font-bold text-emerald-700 transition hover:bg-emerald-100/60"
                        >
                          {isRTL ? 'فتح الحساب' : 'Open account'}
                        </button>
                      )}
                    </div>
                  </div>
                  
                  <div className="rounded-3xl border border-[#153b66]/10 bg-[linear-gradient(145deg,#f8fbff,#eef4f9)] p-4 sm:p-5">
                    <div className="mb-3 flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-sm">
                        <MapPin className="h-5 w-5 text-[#153b66]" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-gray-900">{isRTL ? 'مدينة التوصيل' : 'Delivery city'}</p>
                        <p className="text-xs text-gray-500">
                          {isRTL ? `التوصيل متاح في ${SERVICE_CITY_AR} خلال ${DELIVERY_DURATION_AR}.` : `Delivery is available ${SERVICE_CITY_EN} within ${DELIVERY_DURATION_EN}.`}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {DELIVERY_CITY_OPTIONS.map((city) => {
                        const selected = formData.city === city.id;
                        const cityAvailableForCart = items.length > 0 && items.every((item) => isProductAvailableInCity(item.product, city.id));
                        return (
                          <button
                            key={city.id}
                            type="button"
                            disabled={!cityAvailableForCart}
                            onClick={() => setFormData((current) => ({ ...current, city: city.id }))}
                            className={`min-h-[5.4rem] rounded-2xl border px-3 py-3 text-center text-sm font-black transition sm:px-4 ${
                              selected
                                ? 'border-[#153b66] bg-[#153b66] text-white'
                                : cityAvailableForCart
                                  ? 'border-white bg-white text-[#153b66] hover:border-[#153b66]/30'
                                  : 'cursor-not-allowed border-amber-200 bg-amber-50 text-amber-700 opacity-80'
                            }`}
                          >
                            <span className="block">{isRTL ? city.labelAr : city.labelEn}</span>
                            {!cityAvailableForCart ? (
                              <span className="mt-1 block text-[0.68rem] font-bold opacity-85">
                                {isRTL ? 'قريبًا في مدينتك' : 'Coming soon in your city'}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-3 text-xs font-bold leading-6 text-[#153b66]">
                      {hasFreeDelivery
                        ? (isRTL ? 'هذا الطلب مؤهل للتوصيل المجاني.' : 'This order qualifies for free delivery.')
                        : (isRTL
                            ? `رسوم التوصيل 25 ريال. المتبقي للمجاني: ${deliveryRule.getFreeDeliveryShortfall(true)}.`
                            : `Delivery costs 25 SAR. Remaining for free delivery: ${deliveryRule.getFreeDeliveryShortfall(false)}.`)}
                    </p>
                  </div>
                  <div className="rounded-[2rem] border-2 border-emerald-200 bg-emerald-50/90 p-5 shadow-lg shadow-emerald-100/40">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-black text-emerald-700">
                          {isRTL ? '\u0637\u0631\u0642 \u0627\u0644\u062f\u0641\u0639 \u0627\u0644\u0645\u062a\u0627\u062d\u0629' : 'Available payment methods'}
                        </p>
                        <h2 className="mt-1 text-xl font-black text-gray-900">
                          {selectedPaymentMethodLabel}
                        </h2>
                        <p className="mt-2 text-sm font-semibold leading-7 text-gray-600">
                          {isRTL
                            ? '\u0627\u062e\u062a\u0631 \u0643\u0627\u0634 \u0639\u0646\u062f \u0627\u0644\u0627\u0633\u062a\u0644\u0627\u0645\u060c \u0623\u0648 \u062a\u062d\u0648\u064a\u0644 \u0628\u0646\u0643\u064a\u060c \u0623\u0648 \u0634\u0628\u0643\u0629 \u0645\u0639 \u0627\u0644\u0645\u0646\u062f\u0648\u0628. \u0627\u0644\u0627\u062e\u062a\u064a\u0627\u0631 \u0633\u064a\u0635\u0644 \u0644\u0646\u0627 \u0641\u064a \u0631\u0633\u0627\u0644\u0629 \u0648\u0627\u062a\u0633\u0627\u0628.'
                            : 'Choose cash on delivery, bank transfer, or a card machine with the delivery representative. The choice will be sent in WhatsApp.'}
                        </p>
                      </div>
                      {paymentMethod === 'bank_transfer' ? (
                        <div className="rounded-2xl bg-white p-4 text-sm shadow-sm sm:min-w-[17rem]">
                          <p className="font-black text-[#153b66]">
                            {isRTL ? BANK_TRANSFER_DETAILS.bankNameAr : BANK_TRANSFER_DETAILS.bankNameEn}
                          </p>
                          <p className="mt-2 text-xs font-bold text-gray-500">IBAN</p>
                          <p dir="ltr" className="mt-1 break-all text-base font-black text-gray-900">
                            {BANK_TRANSFER_DETAILS.iban}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="bg-white rounded-[2.5rem] p-6 sm:p-10 shadow-xl shadow-gray-200/30 border border-gray-100 space-y-10">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-3">
                        <label className="text-sm font-bold text-gray-500">{isRTL ? 'الاسم بالكامل' : 'Full Name'}</label>
                        <input type="text" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} className="w-full h-16 rounded-2xl bg-gray-50 border border-gray-100 px-6 text-lg font-bold focus:border-[#153b66] outline-none transition-all" />
                      </div>
                      <div className="space-y-3">
                        <label className="text-sm font-bold text-gray-500">{isRTL ? 'رقم الهاتف (واتساب)' : 'Phone (WhatsApp)'}</label>
                        <input type="tel" dir="ltr" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} placeholder="966 50 000 0000" className="w-full h-16 rounded-2xl bg-gray-50 border border-gray-100 px-6 text-lg font-bold focus:border-[#153b66] outline-none transition-all" />
                      </div>
                      <div className="space-y-3 md:col-span-2">
                        <label className="text-sm font-bold text-gray-500">
                          {isRTL ? 'البريد الإلكتروني (اختياري)' : 'Email address (optional)'}
                        </label>
                        <input
                          type="email"
                          dir="ltr"
                          inputMode="email"
                          autoComplete="email"
                          value={formData.email}
                          onChange={(event) => setFormData({ ...formData, email: event.target.value })}
                          placeholder="name@example.com"
                          className={`h-16 w-full rounded-2xl border bg-gray-50 px-6 text-lg font-bold outline-none transition-all ${
                            hasValidOptionalEmail
                              ? 'border-gray-100 focus:border-[#153b66]'
                              : 'border-red-300 focus:border-red-500'
                          }`}
                        />
                        <p className={`text-xs font-semibold ${hasValidOptionalEmail ? 'text-gray-500' : 'text-red-600'}`}>
                          {hasValidOptionalEmail
                            ? (isRTL
                                ? 'لو كتبته، هنبعتلك عليه تأكيد استلام الطلب تلقائيًا.'
                                : 'If provided, we will automatically email your order confirmation.')
                            : (isRTL ? 'اكتب بريدًا إلكترونيًا صحيحًا أو سيبه فاضي.' : 'Enter a valid email address or leave it empty.')}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row items-center gap-4">
                         <h3 className="text-lg font-bold text-gray-800">{isRTL ? 'عنوان التوصيل' : 'Delivery Address'}</h3>
                         <div className="flex gap-2 w-full sm:w-auto">
                            <button onClick={getUserLocation} className="flex-1 sm:flex-none h-12 px-4 bg-sky-50 text-[#153b66] rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-sky-100 transition-all">
                               {isLocating ? <div className="w-4 h-4 border-2 border-[#153b66] border-t-transparent rounded-full animate-spin" /> : <Locate className="w-4 h-4" />}
                               {isRTL ? 'موقعي الحالي' : 'Current Location'}
                            </button>
                            <button onClick={() => setShowMap(!showMap)} className={`flex-1 sm:flex-none h-12 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${showMap ? 'bg-[#153b66] text-white' : 'bg-gray-100 text-gray-600'}`}>
                               <Navigation className="w-4 h-4" />
                               {isRTL ? 'اكتشف الخريطة' : 'Explore Map'}
                            </button>
                         </div>
                      </div>

                      {showMap && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 350, opacity: 1 }} className="w-full rounded-3xl overflow-hidden shadow-inner bg-gray-100 relative group">
                          <div ref={mapContainerRef} className="w-full h-full z-0" />
                          {!isLeafletReady && !mapLoadError && (
                            <div className="absolute inset-0 flex items-center justify-center bg-white/65 backdrop-blur-sm">
                              <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-lg">
                                <div className="h-5 w-5 rounded-full border-2 border-[#153b66] border-t-transparent animate-spin" />
                                <span className="text-sm font-bold text-gray-700">
                                  {isRTL ? 'جارٍ تحميل الخريطة...' : 'Loading map...'}
                                </span>
                              </div>
                            </div>
                          )}
                          {mapLoadError && (
                            <div className="absolute inset-0 flex items-center justify-center bg-white/75 backdrop-blur-sm px-6 text-center">
                              <p className="max-w-sm text-sm font-semibold text-red-600">{mapLoadError}</p>
                            </div>
                          )}
                          <div className="absolute top-4 left-4 right-4 z-10 pointer-events-none">
                             <div className="bg-white/90 backdrop-blur-md p-3 rounded-2xl shadow-lg border border-white/20 flex items-center gap-3">
                                <Search className="w-4 h-4 text-[#153b66]" />
                                <span className="text-xs font-bold text-gray-600">{isRTL ? 'حرك العلامة لتحديد الموقع بدقة' : 'Drag marker to set exact location'}</span>
                             </div>
                          </div>
                          {locationAccuracy !== null && (
                            <div className="absolute bottom-4 right-4 z-10 rounded-xl border border-white/70 bg-white/95 px-3 py-2 text-xs font-bold text-[#153b66] shadow-md backdrop-blur">
                              {isRTL ? `دقة موقعك الحالية: حوالي ${locationAccuracy} متر` : `Current location accuracy: about ${locationAccuracy}m`}
                            </div>
                          )}
                        </motion.div>
                      )}

                      <div className={`rounded-2xl border px-4 py-3 text-sm font-bold ${
                        formData.locationConfirmed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-700'
                      }`}>
                        {formData.locationConfirmed
                          ? (isRTL ? 'تم تثبيت نقطة التوصيل بدقة وسيتم إرسالها للمندوب.' : 'The delivery pin is confirmed and will be sent to the driver.')
                          : (isRTL ? 'لم يتم تثبيت نقطة على الخريطة؛ لن نرسل موقعًا افتراضيًا للمندوب. اكتب العنوان أو حدّد النقطة.' : 'No map pin is confirmed. We will not send a default location to the driver; enter the address or set the pin.')}
                      </div>

                      <textarea value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} placeholder={isRTL ? 'يرجى كتابة العنوان بالتفصيل (الحي، الشارع، رقم الشقة)' : 'Detailed address (District, Street, Villa/Apt num)'} className="w-full h-32 p-6 rounded-2xl bg-gray-50 border border-gray-100 text-lg font-medium focus:border-[#153b66] outline-none transition-all resize-none shadow-sm" />
                    </div>

                    <div className="space-y-3">
                      <label className="text-sm font-bold text-gray-500">
                        {isRTL ? 'الدور ورسوم التوصيل الإضافية' : 'Floor and extra delivery fee'}
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {DELIVERY_FLOOR_OPTIONS.map((option) => {
                          const selected = formData.floorLevel === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => setFormData({ ...formData, floorLevel: option.id })}
                              className={`rounded-2xl border px-4 py-3 text-start transition-all ${
                                selected
                                  ? 'border-[#153b66] bg-[#153b66] text-white shadow-lg shadow-[#153b66]/15'
                                  : 'border-gray-100 bg-gray-50 text-gray-700 hover:border-[#153b66]/30 hover:bg-[#edf4fa]'
                              }`}
                            >
                              <span className="block text-sm font-black">
                                {isRTL ? option.labelAr : option.labelEn}
                              </span>
                              <span className={`mt-1 block text-xs font-bold ${selected ? 'text-white/75' : 'text-gray-500'}`}>
                                {option.fee === null
                                  ? (isRTL ? 'يتم الاتفاق حسب حالة الموقع' : 'Quoted by site conditions')
                                  : option.fee === 0
                                    ? (isRTL ? 'بدون رسوم إضافية' : 'No extra fee')
                                    : formatSarPrice(option.fee, isRTL)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {needsFloorAgreement ? (
                        <p className="rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm font-semibold leading-7 text-amber-700">
                          {isRTL
                            ? 'للأدوار الأعلى من الثاني يتم الاتفاق على الرسوم حسب حالة الموقع قبل تأكيد التوصيل.'
                            : 'For floors above the second, the extra fee is agreed according to site conditions before delivery confirmation.'}
                        </p>
                      ) : null}
                    </div>

                    <div className="rounded-[1.7rem] border border-[#153b66]/10 bg-[#edf4fa]/70 p-4">
                      <h3 className="mb-3 text-sm font-black text-[#153b66]">
                        {isRTL ? 'سياسة الطلب والتوصيل' : 'Order and delivery policy'}
                      </h3>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {deliveryPolicy.map((item) => (
                          <div key={item} className="flex gap-2 text-xs leading-6 text-gray-600">
                            <CheckCircle2 className="mt-1 h-3.5 w-3.5 flex-shrink-0 text-[#153b66]" />
                            <span>{item}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="text-sm font-bold text-gray-500">
                        {isRTL ? '\u0637\u0631\u064a\u0642\u0629 \u0627\u0644\u062f\u0641\u0639' : 'Payment method'}
                      </label>
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {[...MANUAL_PAYMENT_METHODS, NGENIUS_ONLINE_PAYMENT_METHOD].map((option) => {
                          const selected = paymentMethod === option.id;
                          const Icon = paymentMethodIcons[option.id];

                          return (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => setPaymentMethod(option.id)}
                              className={`min-h-[9.5rem] rounded-2xl border px-4 py-4 text-start transition-all ${
                                selected
                                  ? 'border-[#153b66] bg-[#153b66] text-white shadow-lg shadow-[#153b66]/15'
                                  : 'border-gray-100 bg-gray-50 text-gray-700 hover:border-[#153b66]/30 hover:bg-[#edf4fa]'
                              }`}
                            >
                              <span className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${selected ? 'bg-white/15 text-white' : 'bg-white text-[#153b66]'}`}>
                                <Icon className="h-5 w-5" />
                              </span>
                              <span className="block text-sm font-black">
                                {isRTL ? option.labelAr : option.labelEn}
                              </span>
                              <span className={`mt-2 block text-xs font-semibold leading-6 ${selected ? 'text-white/75' : 'text-gray-500'}`}>
                                {isRTL ? option.descriptionAr : option.descriptionEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {paymentMethod === 'bank_transfer' ? (
                        <div className="grid gap-3 rounded-[1.5rem] border border-emerald-100 bg-emerald-50 p-4 sm:grid-cols-2">
                          <div>
                            <p className="text-xs font-bold text-emerald-700">
                              {isRTL ? '\u0627\u0644\u0628\u0646\u0643' : 'Bank'}
                            </p>
                            <p className="mt-1 text-sm font-black text-gray-900">
                              {isRTL ? BANK_TRANSFER_DETAILS.bankNameAr : BANK_TRANSFER_DETAILS.bankNameEn}
                            </p>
                          </div>
                          <div dir="ltr">
                            <p className="text-xs font-bold text-emerald-700">
                              {isRTL ? '\u0631\u0642\u0645 \u0627\u0644\u062d\u0633\u0627\u0628' : 'Account number'}
                            </p>
                            <p className="mt-1 break-all text-sm font-black text-gray-900">
                              {BANK_TRANSFER_DETAILS.accountNumber}
                            </p>
                          </div>
                          <div className="sm:col-span-2" dir="ltr">
                            <p className="text-xs font-bold text-emerald-700">IBAN</p>
                            <p className="mt-1 break-all text-base font-black text-[#153b66]">
                              {BANK_TRANSFER_DETAILS.iban}
                            </p>
                          </div>
                          <p className="rounded-2xl bg-white/80 px-4 py-3 text-sm font-black leading-7 text-emerald-800 sm:col-span-2">
                            {isRTL
                              ? '\u0628\u0631\u062c\u0627\u0621 \u0625\u0631\u0633\u0627\u0644 \u0635\u0648\u0631\u0629 \u0625\u064a\u0635\u0627\u0644 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 \u0639\u0644\u0649 \u0648\u0627\u062a\u0633\u0627\u0628 \u0628\u0639\u062f \u0625\u062a\u0645\u0627\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644.'
                              : 'Please send a receipt photo on WhatsApp after completing the transfer.'}
                          </p>
                        </div>
                      ) : null}
                    </div>

                    <div className="rounded-[1.7rem] border border-[#153b66]/10 bg-[#edf4fa]/70 px-4 py-4 text-center">
                      <p className="text-base font-black text-[#153b66]">
                        {paymentMethod === 'ngenius_online'
                          ? (isRTL ? 'تأكيد الطلب والدفع الآمن' : 'Confirm order and pay securely')
                          : (isRTL ? 'اختار طريقة إرسال طلبك' : 'Choose how to send your order')}
                      </p>
                      <p className="mt-1 text-xs font-semibold leading-6 text-gray-500">
                        {paymentMethod === 'ngenius_online'
                          ? (isRTL
                              ? 'سيتم فتح صفحة دفع مؤمّنة من Network International. لا تمر بيانات البطاقة داخل المتجر.'
                              : 'A secure Network International page will open. Card data never passes through the store.')
                          : isRTL
                          ? 'الطريقتين بيرسلوا بيانات العميل والعنوان وكل تفاصيل السلة.'
                          : 'Both options include the customer, address, and complete cart details.'}
                      </p>
                    </div>

                    {paymentMethod === 'ngenius_online' ? (
                      <button
                        type="button"
                        onClick={() => void handleOnlinePayment()}
                        disabled={!canSubmitCustomerDetails || isRecordingOrder}
                        className="group flex min-h-24 w-full items-center justify-center gap-3 rounded-[1.8rem] bg-[#153b66] px-6 py-5 text-lg font-black text-white shadow-xl shadow-[#153b66]/20 transition hover:-translate-y-0.5 hover:bg-[#0f2f53] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ShieldCheck className="h-6 w-6" />
                        {isRecordingOrder
                          ? (isRTL ? 'جارٍ فتح صفحة الدفع الآمن...' : 'Opening secure payment...')
                          : (isRTL ? 'المتابعة للدفع الإلكتروني الآمن' : 'Continue to secure online payment')}
                      </button>
                    ) : (
                    <div className="grid gap-4 sm:grid-cols-3">
                      <button
                        type="button"
                        onClick={handleWhatsAppOrder}
                        disabled={!canSubmitCustomerDetails || isRecordingOrder}
                        className="group min-h-44 rounded-[1.8rem] border-2 border-green-200 bg-green-50 p-5 text-start transition-all hover:-translate-y-1 hover:border-green-400 hover:bg-green-100 hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-green-600 text-xl font-black text-white shadow-lg shadow-green-600/20">
                          W
                        </span>
                        <span className="block text-lg font-black text-green-800">
                          {isRTL ? 'إرسال ومتابعة على واتساب' : 'Send and follow up on WhatsApp'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleEmailOrder}
                        disabled={!canSubmitCustomerDetails || isRecordingOrder}
                        className="group min-h-44 rounded-[1.8rem] border-2 border-[#153b66]/15 bg-white p-5 text-start transition-all hover:-translate-y-1 hover:border-[#153b66]/40 hover:bg-[#edf4fa] hover:shadow-xl disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#153b66] text-white shadow-lg shadow-[#153b66]/20">
                          <CheckCircle2 className="h-6 w-6" />
                        </span>
                        <span className="block text-lg font-black text-[#153b66]">
                          {isRTL ? 'تأكيد طلبك بضغطة واحدة' : 'Confirm your order in one click'}
                        </span>
                      </button>

                      <div className="min-h-44 rounded-[1.8rem] border-2 border-sky-200 bg-sky-50 p-5 text-start transition-all hover:-translate-y-1 hover:border-sky-400 hover:shadow-xl">
                        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-lg shadow-sky-600/20">
                          <FileText className="h-6 w-6" />
                        </span>
                        <span className="block text-lg font-black text-sky-900">
                          {isRTL ? 'تنزيل فاتورة الطلب' : 'Download order invoice'}
                        </span>
                        <div className="mt-4 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => void handleInvoiceDownload('pdf')}
                            disabled={!canSubmitCustomerDetails || invoiceDownloadFormat !== null}
                            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#153b66] px-3 py-2.5 text-xs font-black text-white transition hover:bg-[#0f2f53] disabled:cursor-wait disabled:opacity-40"
                          >
                            <Download className="h-4 w-4" /> PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleInvoiceDownload('png')}
                            disabled={!canSubmitCustomerDetails || invoiceDownloadFormat !== null}
                            className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-xs font-black text-sky-800 ring-1 ring-sky-200 transition hover:bg-sky-100 disabled:cursor-wait disabled:opacity-40"
                          >
                            <ImageIcon className="h-4 w-4" /> PNG
                          </button>
                        </div>
                      </div>
                    </div>
                    )}
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div key="step2" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-6">
                  <div className="rounded-[2rem] border border-[#153b66]/10 bg-white p-5 shadow-lg shadow-gray-200/30 sm:p-6">
                    <div className="mb-4">
                      <p className="text-sm font-black text-[#153b66]">
                        {isRTL ? '\u0637\u0631\u064a\u0642\u0629 \u0627\u0644\u062f\u0641\u0639 \u0627\u0644\u0645\u062e\u062a\u0627\u0631\u0629' : 'Selected payment method'}
                      </p>
                      <h2 className="mt-1 text-xl font-black text-gray-900">
                        {selectedPaymentMethodLabel}
                      </h2>
                    </div>
                    <div className={paymentMethod === 'bank_transfer' ? 'grid gap-3 sm:grid-cols-2' : 'hidden'}>
                      <div className="rounded-2xl bg-gray-50 p-4">
                        <p className="text-xs font-bold text-gray-500">{isRTL ? 'اسم صاحب الحساب' : 'Account holder'}</p>
                        <p className="mt-2 text-sm font-black leading-6 text-gray-900">
                          {isRTL ? BANK_TRANSFER_DETAILS.accountNameAr : BANK_TRANSFER_DETAILS.accountNameEn}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-gray-50 p-4" dir="ltr">
                        <p className="text-xs font-bold text-gray-500">{isRTL ? 'رقم الحساب' : 'Account number'}</p>
                        <p className="mt-2 break-all text-sm font-black text-gray-900">{BANK_TRANSFER_DETAILS.accountNumber}</p>
                      </div>
                      <div className="rounded-2xl bg-gray-50 p-4 sm:col-span-2" dir="ltr">
                        <p className="text-xs font-bold text-gray-500">IBAN</p>
                        <p className="mt-2 break-all text-base font-black text-[#153b66]">{BANK_TRANSFER_DETAILS.iban}</p>
                      </div>
                      <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-black leading-7 text-emerald-800 sm:col-span-2">
                        {isRTL
                          ? '\u0628\u0631\u062c\u0627\u0621 \u0625\u0631\u0633\u0627\u0644 \u0635\u0648\u0631\u0629 \u0625\u064a\u0635\u0627\u0644 \u0627\u0644\u062a\u062d\u0648\u064a\u0644 \u0639\u0644\u0649 \u0648\u0627\u062a\u0633\u0627\u0628 \u0628\u0639\u062f \u0625\u062a\u0645\u0627\u0645 \u0627\u0644\u062a\u062d\u0648\u064a\u0644.'
                          : 'Please send a receipt photo on WhatsApp after completing the transfer.'}
                      </p>
                    </div>
                    {paymentMethod !== 'bank_transfer' && paymentMethod !== 'ngenius_online' ? (
                      <div className="rounded-2xl bg-gray-50 p-4 text-sm font-semibold leading-7 text-gray-600">
                        {paymentMethod === 'pos_on_delivery'
                          ? (isRTL
                              ? '\u0633\u064a\u062a\u0645 \u062a\u062c\u0647\u064a\u0632 \u0645\u0646\u062f\u0648\u0628 \u0627\u0644\u062a\u0648\u0635\u064a\u0644 \u0628\u0645\u0643\u064a\u0646\u0629 \u0634\u0628\u0643\u0629 \u0644\u0644\u062f\u0641\u0639 \u0639\u0646\u062f \u0648\u0635\u0648\u0644 \u0627\u0644\u0637\u0644\u0628.'
                              : 'The delivery representative will bring a card machine when the order arrives.')
                          : (isRTL
                              ? '\u0633\u064a\u062a\u0645 \u0627\u0644\u062f\u0641\u0639 \u0643\u0627\u0634 \u0644\u0645\u0646\u062f\u0648\u0628 \u0627\u0644\u062a\u0648\u0635\u064a\u0644 \u0639\u0646\u062f \u0648\u0635\u0648\u0644 \u0627\u0644\u0637\u0644\u0628.'
                              : 'Payment will be collected in cash by the delivery representative when the order arrives.')}
                      </div>
                    ) : null}
                    {paymentMethod !== 'ngenius_online' ? <p className="mt-4 text-sm font-semibold leading-7 text-gray-500">
                      {isRTL
                        ? 'اختار إرسال الطلب على إيميل الإدارة مباشرة أو فتحه في واتساب. في الحالتين هتوصل كل بيانات العميل والمنتجات وطريقة الدفع.'
                        : 'Choose to send the order directly to the admin email or open it in WhatsApp. Both options include the customer, cart, and payment details.'}
                    </p> : null}
                  </div>
                  <div className="bg-white rounded-[2.5rem] p-6 sm:p-10 shadow-xl shadow-gray-200/30 border border-gray-100 overflow-hidden">
                    {paymentMethod === 'ngenius_online' ? (
                      <div className="rounded-[1.7rem] border border-emerald-100 bg-emerald-50 px-5 py-4 text-sm font-semibold leading-7 text-emerald-800">
                        {isRTL
                          ? 'سيتم تحويلك لصفحة الدفع الآمن من Network International. حالة الدفع النهائية تتحدث تلقائيًا بعد تأكيد البوابة.'
                          : 'You will be redirected to Network International’s secure payment page. The final payment state updates automatically after gateway confirmation.'}
                      </div>
                    ) : null}
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={handleEmailOrder}
                        disabled={isRecordingOrder || isAwaitingNgeniusConfirmation}
                        className="flex min-h-20 items-center justify-center gap-3 rounded-[1.7rem] bg-[#153b66] px-5 py-5 text-lg font-black text-white transition hover:bg-[#0f2f53] hover:shadow-2xl disabled:cursor-wait disabled:opacity-60"
                      >
                        <Mail className="h-5 w-5" />
                        {isRTL ? 'إرسال على الإيميل' : 'Send by email'}
                      </button>
                      <button
                        type="button"
                        onClick={handleWhatsAppOrder}
                        disabled={isRecordingOrder || isAwaitingNgeniusConfirmation}
                        className="min-h-20 rounded-[1.7rem] bg-green-600 px-5 py-5 text-lg font-black text-white transition hover:bg-green-700 hover:shadow-2xl disabled:cursor-wait disabled:opacity-60"
                      >
                        {isRTL ? 'إرسال عبر واتساب' : 'Send on WhatsApp'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="mt-3 w-full rounded-[1.4rem] border-2 border-[#153b66]/10 bg-white px-5 py-4 font-black text-[#153b66] transition hover:bg-[#edf4fa]"
                    >
                      {isRTL ? '\u062a\u0639\u062f\u064a\u0644 \u0628\u064a\u0627\u0646\u0627\u062a \u0627\u0644\u062a\u0648\u0635\u064a\u0644' : 'Edit delivery details'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {(isRecordingOrder || orderRecordNotice) ? (
              <div className={`mt-4 rounded-2xl border px-4 py-3 text-sm font-bold leading-7 ${
                orderRecordNotice.includes('تعذر') || orderRecordNotice.includes('could not') || orderRecordNotice.includes('يحتاج') || orderRecordNotice.includes('requires')
                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}>
                {isRecordingOrder
                  ? (isRTL ? 'جاري إرسال الطلب وتسجيله…' : 'Sending and saving the order…')
                  : orderRecordNotice}
              </div>
            ) : null}
          </div>

          {/* Sidebar Summary */}
          <div className="lg:col-span-5 sticky top-24">
            <div className="bg-gray-900 rounded-[2.5rem] p-8 text-white shadow-2xl overflow-hidden">
               <h3 className="text-xl font-black mb-8 border-b border-white/10 pb-4">
                 {isRTL
                   ? `ملخص الطلب (${totalItems} منتج / ${totalCartons} كرتون)`
                   : `Order Summary (${totalItems} items / ${totalCartons} cartons)`}
               </h3>
               <div className="space-y-4 max-h-[40vh] overflow-y-auto mb-8 pr-2 custom-scrollbar">
                  {items.map((item) => (
                    <div key={item.product.id} className="flex gap-4 items-center">
                      <div className="w-14 h-14 rounded-2xl bg-white/5 p-1 border border-white/10 flex-shrink-0">
                        <ProductImage product={item.product} isRTL={isRTL} size="thumb" />
                      </div>
                      <div className="flex-1"><h4 className="text-sm font-bold line-clamp-1">{isRTL ? item.product.name.ar : item.product.name.en}</h4>{item.selectedSize ? <p className="mt-1 text-xs font-bold text-sky-300">{isRTL ? 'الحجم المختار' : 'Selected size'}: {item.selectedSize}</p> : null}<p className="text-xs text-white/40 mt-1">{item.quantity} x {formatSarPrice(item.product.price, isRTL)}</p></div>
                      <div className="font-bold text-[#2b648c]">{formatSarPrice((item.product.price ?? 0) * item.quantity, isRTL)}</div>
                    </div>
                  ))}
               </div>
               <div className="space-y-4 pt-6 mt-6 border-t border-white/10">
                  <div className="flex justify-between text-white/50 text-sm"><span>{isRTL ? 'المجموع' : 'Subtotal'}</span><span>{formatSarPrice(totalPrice, isRTL)}</span></div>
                  <div className="flex justify-between text-white/50 text-sm"><span>{isRTL ? 'التوصيل' : 'Delivery'}</span><span className={deliveryFee === 0 ? 'text-green-400' : ''}>{deliveryFee === 0 ? isRTL ? 'مجاني' : 'Free' : formatSarPrice(deliveryFee, isRTL)}</span></div>
                  <div className="flex justify-between text-white/50 text-sm">
                    <span>{isRTL ? 'رسوم الدور' : 'Floor fee'}</span>
                    <span className={floorDeliveryFee === 0 && !needsFloorAgreement ? 'text-green-400' : ''}>
                      {needsFloorAgreement
                        ? (isRTL ? 'بالاتفاق' : 'By agreement')
                        : floorDeliveryFee === 0
                          ? (isRTL ? 'بدون رسوم' : 'No fee')
                          : formatSarPrice(floorDeliveryFee, isRTL)}
                    </span>
                  </div>
                  {!hasFreeDelivery && (
                    <div className="rounded-2xl bg-white/5 px-3 py-2 text-xs leading-6 text-white/55">
                      {isRTL
                        ? `المتبقي للتوصيل المجاني: ${deliveryRule.getFreeDeliveryShortfall(true)}.`
                        : `Remaining for free delivery: ${deliveryRule.getFreeDeliveryShortfall(false)}.`}
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-4 border-t border-white/10"><span className="text-2xl font-black">{isRTL ? 'الإجمالي' : 'Total'}</span><span className="text-3xl font-black text-[#2b648c]">{formatSarPrice(finalTotal, isRTL)}</span></div>
               </div>
            </div>
          </div>

        </div>
      </div>
      <AnimatePresence>
        {confirmedOrderChannel && (
          <motion.div
            className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-[#071c32]/65 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduceConfirmationMotion ? 0 : 0.2 }}
            role="dialog" aria-modal="true" aria-labelledby="order-confirmed-title" aria-describedby="order-confirmed-description"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && invoiceDownloadFormat === null && !isPrintingInvoice) {
                event.preventDefault();
                finishConfirmedOrder();
                return;
              }
              if (event.key !== 'Tab') return;
              const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
              const first = buttons[0];
              const last = buttons[buttons.length - 1];
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault(); last?.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault(); first?.focus();
              }
            }}
          >
            <motion.section
              initial={{ opacity: 0, scale: reduceConfirmationMotion ? 1 : 0.96, y: reduceConfirmationMotion ? 0 : 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: reduceConfirmationMotion ? 1 : 0.98 }}
              transition={{ duration: reduceConfirmationMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-[1.75rem] border border-white/60 bg-white text-center shadow-[0_28px_100px_-20px_rgba(0,0,0,0.5)]"
              dir={isRTL ? 'rtl' : 'ltr'}
            >
              <div className="border-b border-sky-100 bg-[#f0f9fc] px-5 pb-6 pt-7 sm:px-7">
                <motion.div
                  className="mx-auto grid h-20 w-20 place-items-center rounded-full border border-emerald-200 bg-white shadow-[0_8px_24px_-14px_rgba(5,150,105,0.5)]"
                  initial={{ scale: reduceConfirmationMotion ? 1 : 0.75, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: reduceConfirmationMotion ? 0 : 0.12, duration: reduceConfirmationMotion ? 0 : 0.35 }}
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 48 48" className="h-11 w-11 fill-none text-emerald-600">
                    <motion.path d="M11 25l9 9 18-20" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: reduceConfirmationMotion ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ delay: reduceConfirmationMotion ? 0 : 0.28, duration: reduceConfirmationMotion ? 0 : 0.4, ease: 'easeOut' }} />
                  </svg>
                </motion.div>
                <h2 id="order-confirmed-title" className="mt-5 text-[1.4rem] font-black leading-relaxed text-[#153b66] sm:text-2xl">{isRTL ? 'تم تأكيد طلبك بنجاح' : 'Your order was confirmed'}</h2>
                <p className="mt-1 text-sm text-slate-600">{isRTL ? 'شكرًا لاختيارك متجر ريق' : 'Thank you for choosing Riq Store'}</p>
              </div>
              <motion.div className="px-5 py-5 sm:px-7 sm:py-6" initial={{ opacity: 0, y: reduceConfirmationMotion ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduceConfirmationMotion ? 0 : 0.2, duration: reduceConfirmationMotion ? 0 : 0.3 }}>
                <div className="rounded-2xl border border-sky-100 bg-sky-50/60 px-4 py-4">
                  <p className="text-xs font-bold text-slate-500">{isRTL ? 'رقم طلبك' : 'Your order number'}</p>
                  <p dir="ltr" className="mt-2 font-mono text-2xl font-black tracking-wider text-[#153b66]">#{formatShortOrderReference(orderReference)}</p>
                  <p className="mt-2 text-xs leading-6 text-slate-600">{isRTL ? 'احتفظ بهذا الرقم لمتابعة طلبك معنا.' : 'Keep this reference to follow up with our team.'}</p>
                </div>
                <p id="order-confirmed-description" className="mt-4 text-sm leading-7 text-slate-600">
                  {confirmedOrderChannel === 'whatsapp'
                    ? (isRTL ? 'تم فتح واتساب لإرسال تفاصيل الطلب ومتابعته مع خدمة العملاء.' : 'WhatsApp has been opened to send and follow up on your order.')
                    : (isRTL ? 'تم إرسال الطلب، وسنراجع التفاصيل ونتواصل معك عند الحاجة.' : 'Your order was sent. We will review the details and contact you if needed.')}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3">
                  <button type="button" disabled={invoiceDownloadFormat !== null || isPrintingInvoice} onClick={() => void handleInvoiceDownload('pdf')} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#153b66] px-3 text-sm font-bold text-white transition hover:bg-[#0f2f53] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 disabled:opacity-50"><FileText className="h-4 w-4 shrink-0" />{invoiceDownloadFormat === 'pdf' ? (isRTL ? 'جارٍ التجهيز…' : 'Preparing…') : (isRTL ? 'تنزيل PDF' : 'Download PDF')}</button>
                  <button type="button" disabled={invoiceDownloadFormat !== null || isPrintingInvoice} onClick={() => void handleInvoiceDownload('png')} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 text-sm font-bold text-[#153b66] transition hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 disabled:opacity-50"><ImageIcon className="h-4 w-4 shrink-0" />{invoiceDownloadFormat === 'png' ? (isRTL ? 'جارٍ التجهيز…' : 'Preparing…') : (isRTL ? 'حفظ صورة' : 'Save image')}</button>
                  <button type="button" disabled={invoiceDownloadFormat !== null || isPrintingInvoice} onClick={() => void handleInvoicePrint()} className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#153b66] transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 disabled:opacity-50 sm:col-span-1"><Printer className="h-4 w-4 shrink-0" />{isPrintingInvoice ? (isRTL ? 'جارٍ فتح الطباعة…' : 'Opening…') : (isRTL ? 'طباعة الفاتورة' : 'Print invoice')}</button>
                </div>
                <p aria-live="polite" className="mt-3 break-words text-xs leading-6 text-slate-600">{orderRecordNotice}</p>
                {confirmedInvoice && <OrderReceiptSummary invoice={confirmedInvoice} isRTL={isRTL} />}
                <div className="sticky -bottom-6 mt-4 border-t border-slate-100 bg-white pb-1 pt-3">
                  <button autoFocus type="button" disabled={invoiceDownloadFormat !== null || isPrintingInvoice} onClick={finishConfirmedOrder} className="min-h-12 w-full rounded-xl bg-[#153b66] px-5 py-3 text-base font-black text-white transition hover:bg-[#0f2f53] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 active:scale-[0.99] disabled:opacity-50 motion-reduce:transform-none">{isRTL ? 'حسنًا، العودة للمتجر' : 'OK, back to store'}</button>
                </div>
              </motion.div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
