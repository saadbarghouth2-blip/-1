import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion, AnimatePresence } from 'framer-motion';
import { 
  ArrowRight, Trash2, Plus, Minus, ShoppingBag, 
  ChevronRight, Gift, Check
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import ProductImage from '../components/ProductImage';
import { formatSarPrice } from '../lib/utils';
import { getCartDeliveryRuleState, getDeliveryPolicySummary } from '../lib/deliveryRules';

export default function Cart() {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const { items, removeFromCart, updateQuantity, totalItems, totalPrice, clearCart } = useCart();
  const reduceMotion = useReducedMotion();
  const isRTL = i18n.language === 'ar';

  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState(false);
  const [showPromoInput, setShowPromoInput] = useState(false);

  const deliveryRule = getCartDeliveryRuleState(items);
  const deliveryFee = deliveryRule.deliveryFee;
  const discount = promoApplied ? totalPrice * 0.1 : 0;
  const finalTotal = totalPrice + deliveryFee - discount;
  const deliveryPolicy = getDeliveryPolicySummary(isRTL);

  const applyPromoCode = () => {
    if (promoCode.toLowerCase() === 'reek10') {
      setPromoApplied(true);
    }
  };


  if (items.length === 0) {
    return (
      <main className="min-h-screen relative z-10 pt-16 pb-28 sm:pt-20 sm:pb-24">
        <div className="w-full px-3 sm:px-4 lg:px-8 xl:px-16">
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-16 sm:py-20"
          >
            <motion.div 
              initial={reduceMotion ? false : { scale: 0.96 }}
              animate={{ scale: 1 }}
              transition={{ duration: reduceMotion ? 0 : 0.2 }}
              className="w-20 h-20 sm:w-32 sm:h-32 bg-[#edf4fa] rounded-full flex items-center justify-center mx-auto mb-6"
            >
              <ShoppingBag className="w-10 h-10 sm:w-16 sm:h-16 text-[#153b66]" />
            </motion.div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 mb-3 sm:mb-4">
              {isRTL ? 'السلة فارغة في الوقت الحالي' : 'Your cart is empty right now'}
            </h1>
            <p className="text-gray-600 mb-6 sm:mb-8 max-w-md mx-auto text-sm sm:text-base px-4">
              {isRTL 
                ? 'ابدأ بتصفح خيارات المياه المتنوعة واختر ما يناسب احتياجاتك'
                : 'Start browsing our range of water options and choose what fits your needs'}
            </p>
            <Link
              to="/products"
              className="inline-flex items-center gap-2 px-6 sm:px-8 py-3 sm:py-4 bg-gradient-to-r from-[#153b66] to-[#2b648c] text-white rounded-full font-semibold hover:shadow-lg transition-all hover:scale-105"
            >
              <span>{isRTL ? 'تصفح المنتجات' : 'Browse Products'}</span>
              <ArrowRight className={`w-4 h-4 sm:w-5 sm:h-5 ${isRTL ? 'rotate-180' : ''}`} />
            </Link>
          </motion.div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen relative z-10 pt-16 pb-28 sm:pt-20 sm:pb-24">
      <div className="w-full px-3 sm:px-4 lg:px-8 xl:px-16">
        {/* Header */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          className="mb-4 sm:mb-6"
        >
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 mb-2">
            {isRTL ? 'سلة التسوق' : 'Shopping Cart'}
          </h1>
          <p className="text-gray-600 text-sm sm:text-base">
            {isRTL 
              ? `لديك ${totalItems} ${totalItems === 1 ? 'منتج' : 'منتجات'} في سلتك`
              : `You have ${totalItems} ${totalItems === 1 ? 'item' : 'items'} in your cart`}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-8">
          {/* Cart Items */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
            className="lg:col-span-2 space-y-3 sm:space-y-4"
          >
            <AnimatePresence mode="popLayout">
              {items.map((item) => (
                <motion.div
                  key={item.product.id}
                  layout={!reduceMotion}
                  initial={false}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: reduceMotion ? 0 : (isRTL ? 16 : -16) }}
                  transition={{ duration: reduceMotion ? 0 : 0.18 }}
                  className="bg-white rounded-xl sm:rounded-2xl p-3 sm:p-4 shadow-md flex gap-3 sm:gap-4"
                >
                  <Link to={`/product/${item.product.id}`} className="w-20 sm:w-24 flex-shrink-0">
                    <ProductImage
                      product={item.product}
                      isRTL={isRTL}
                      size="thumb"
                      className="w-full"
                    />
                  </Link>
                  
                  <div className="flex-1 min-w-0">
                    <Link to={`/product/${item.product.id}`}>
                      <h3 className="font-bold text-gray-800 hover:text-[#153b66] transition-colors text-sm sm:text-base line-clamp-1">
                        {isRTL ? item.product.name.ar : item.product.name.en}
                      </h3>
                    </Link>
                    <p className="text-xs sm:text-sm text-gray-500 mb-1 sm:mb-2">
                      {item.product.size} x {item.product.quantity}
                    </p>
                    {item.selectedSize ? (
                      <p className="mb-1 text-xs font-bold text-[#075985]">
                        {isRTL ? 'الحجم المختار' : 'Selected size'}: {item.selectedSize}
                      </p>
                    ) : null}
                    <div className="flex items-center gap-2">
                      <span className="text-[#153b66] font-bold text-sm sm:text-base">
                        {formatSarPrice(item.product.price, isRTL)}
                      </span>
                      {item.product.originalPrice && (
                        <span className="text-xs text-gray-400 line-through">
                          {formatSarPrice(item.product.originalPrice, isRTL)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end justify-between">
                    <motion.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      aria-label={isRTL ? `حذف ${item.product.name.ar} من السلة` : `Remove ${item.product.name.en} from cart`}
                      onClick={() => removeFromCart(item.product.id)}
                      className="min-h-11 min-w-11 grid place-items-center p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
                    </motion.button>
                    
                    <div className="flex items-center border border-gray-200 rounded-lg overflow-hidden">
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        aria-label={isRTL ? 'تقليل الكمية' : 'Decrease quantity'}
                        onClick={() => updateQuantity(item.product.id, item.quantity - 1)}
                        className="min-h-11 min-w-9 grid place-items-center p-2 hover:bg-gray-100 transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </motion.button>
                      <span className="px-2 sm:px-4 py-1 sm:py-2 font-bold text-sm">{item.quantity}</span>
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        aria-label={isRTL ? 'زيادة الكمية' : 'Increase quantity'}
                        onClick={() => updateQuantity(item.product.id, item.quantity + 1)}
                        className="min-h-11 min-w-9 grid place-items-center p-2 hover:bg-gray-100 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              onClick={clearCart}
              className="text-red-500 hover:text-red-600 font-medium flex items-center gap-2 text-sm"
            >
              <Trash2 className="w-4 h-4" />
              {isRTL ? 'إفراغ السلة' : 'Clear Cart'}
            </motion.button>
          </motion.div>

          {/* Order Summary */}
          <motion.div
            initial={false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <div className="bg-white rounded-xl sm:rounded-2xl p-4 sm:p-6 shadow-lg sticky top-20">
              <h2 className="text-lg sm:text-xl font-bold text-gray-800 mb-4 sm:mb-6">
                {isRTL ? 'ملخص الطلب' : 'Order Summary'}
              </h2>

              {/* Promo Code */}
              <div className="mb-4 sm:mb-6">
                {!showPromoInput ? (
                  <button
                    onClick={() => setShowPromoInput(true)}
                    className="flex items-center gap-2 text-[#153b66] text-sm hover:underline"
                  >
                    <Gift className="w-4 h-4" />
                    {isRTL ? 'لديك كود خصم؟' : 'Have a promo code?'}
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder={isRTL ? 'أدخل الكود' : 'Enter code'}
                      className="min-w-0 flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:border-[#153b66] focus:ring-2 focus:ring-[#153b66]/20 outline-none"
                    />
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={applyPromoCode}
                      className="px-3 py-2 bg-[#153b66] text-white rounded-lg text-sm font-medium"
                    >
                      {isRTL ? 'تطبيق' : 'Apply'}
                    </motion.button>
                  </div>
                )}
                {promoApplied && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 text-green-600 text-sm mt-2"
                  >
                    <Check className="w-4 h-4" />
                    {isRTL ? 'تم تطبيق خصم 10%' : '10% discount applied'}
                  </motion.div>
                )}
              </div>

              <div className="space-y-2 sm:space-y-3 mb-4 sm:mb-6">
                <div className="flex justify-between text-gray-600 text-sm sm:text-base">
                  <span>{isRTL ? 'المجموع الفرعي' : 'Subtotal'}</span>
                  <span>{formatSarPrice(totalPrice, isRTL)}</span>
                </div>
                <div className="flex justify-between text-gray-600 text-sm sm:text-base">
                  <span>{isRTL ? 'رسوم التوصيل' : 'Delivery Fee'}</span>
                  <span className={deliveryFee === 0 ? 'text-green-500' : ''}>
                    {deliveryFee === 0 ? isRTL ? 'مجاني' : 'Free' : formatSarPrice(deliveryFee, isRTL)}
                  </span>
                </div>
                {promoApplied && (
                  <div className="flex justify-between text-green-600 text-sm sm:text-base">
                    <span>{isRTL ? 'الخصم' : 'Discount'}</span>
                    <span>-{formatSarPrice(discount, isRTL)}</span>
                  </div>
                )}
                {deliveryFee === 0 && (
                  <div className="text-xs sm:text-sm text-green-600 bg-green-50 p-2 rounded-lg">
                    {isRTL ? '✓ لقد حصلت على توصيل مجاني!' : '✓ You got free delivery!'}
                  </div>
                )}
                {!deliveryRule.canDeliver && (
                  <div className="text-xs sm:text-sm text-amber-700 bg-amber-50 p-2 rounded-lg">
                    {isRTL
                      ? `الطلب لم يصل للحد الأدنى. أضف ${deliveryRule.getMinimumShortfall(true)} لإتمام الطلب.`
                      : `The order is below the minimum. Add ${deliveryRule.getMinimumShortfall(false)} to check out.`}
                  </div>
                )}
                {deliveryRule.canDeliver && !deliveryRule.hasFreeDelivery && (
                  <div className="text-xs sm:text-sm text-[#153b66] bg-[#edf4fa] p-2 rounded-lg">
                    {isRTL
                      ? `رسوم التوصيل ${formatSarPrice(deliveryFee, isRTL)}. المتبقي للمجاني: ${deliveryRule.getFreeDeliveryShortfall(true)}.`
                      : `Delivery fee is ${formatSarPrice(deliveryFee, isRTL)}. Remaining for free delivery: ${deliveryRule.getFreeDeliveryShortfall(false)}.`}
                  </div>
                )}
                <div className="border-t pt-3">
                  <div className="flex justify-between text-lg sm:text-xl font-bold text-gray-800">
                    <span>{isRTL ? 'الإجمالي' : 'Total'}</span>
                    <span className="text-[#153b66]">{formatSarPrice(finalTotal, isRTL)}</span>
                  </div>
                </div>
              </div>


              <motion.button
                onClick={() => navigate('/checkout?channel=whatsapp')}
                disabled={!deliveryRule.canDeliver}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-3 sm:py-4 bg-gradient-to-r from-[#153b66] to-[#2b648c] text-white rounded-xl font-bold text-base sm:text-lg shadow-lg shadow-[#153b66]/20 hover:shadow-[#153b66]/40 transition-all mb-3 sm:mb-4 flex items-center justify-center gap-3 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {deliveryRule.canDeliver
                  ? (isRTL ? 'إكمال بيانات الطلب' : 'Complete order details')
                  : (isRTL ? `أضف ${deliveryRule.getMinimumShortfall(true)}` : `Add ${deliveryRule.getMinimumShortfall(false)}`)}
                <ArrowRight className={`w-5 h-5 ${isRTL ? 'rotate-180' : ''}`} />
              </motion.button>

              {deliveryRule.canDeliver ? (
                <button
                  type="button"
                  onClick={() => navigate('/checkout?channel=whatsapp')}
                  className="mb-3 flex w-full items-center justify-center rounded-xl border-2 border-green-200 bg-green-50 py-3 font-semibold text-green-700 transition-colors hover:bg-green-100 sm:py-4"
                >
                  {isRTL ? 'إرسال الطلب عبر واتساب' : 'Send order via WhatsApp'}
                </button>
              ) : (
                <div className="mb-3 flex w-full items-center justify-center rounded-xl border-2 border-amber-200 bg-amber-50 px-3 py-3 text-center text-sm font-semibold text-amber-700 sm:py-4">
                  {isRTL
                    ? `أكمل الحد الأدنى أولًا: ${deliveryRule.getMinimumShortfall(true)}.`
                    : `Complete the minimum first: ${deliveryRule.getMinimumShortfall(false)}.`}
                </div>
              )}

              <Link
                to="/products"
                className="w-full py-2.5 sm:py-3 border-2 border-gray-200 text-gray-700 rounded-xl font-semibold hover:border-[#153b66] hover:text-[#153b66] transition-all flex items-center justify-center gap-2 text-sm sm:text-base"
              >
                <span>{isRTL ? 'مواصلة التسوق' : 'Continue Shopping'}</span>
                <ChevronRight className={`w-4 h-4 sm:w-5 sm:h-5 ${isRTL ? 'rotate-180' : ''}`} />
              </Link>

              <details className="mt-4 border-t border-gray-100 pt-4 text-sm text-gray-600">
                <summary className="cursor-pointer py-2 font-semibold text-[#153b66] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
                  {isRTL ? 'سياسة الطلب والتوصيل' : 'Order and delivery policy'}
                </summary>
                <ul className="mt-2 space-y-2 text-xs leading-6 sm:text-sm">
                  {deliveryPolicy.slice(0, 5).map((item) => (
                    <li key={item} className="flex gap-2">
                      <Check className="mt-1 h-3.5 w-3.5 flex-shrink-0 text-[#153b66]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </motion.div>
        </div>
      </div>
    </main>
  );
}
