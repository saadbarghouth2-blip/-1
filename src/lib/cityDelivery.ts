import type { Product } from '../data/products';
import { DELIVERY_CITY_OPTIONS, STANDARD_DELIVERY_FEE, type DeliveryCity } from './deliveryRules';

export type CityDeliveryMode = 'free' | 'paid';

export type CityDeliveryRule = {
  cityId: DeliveryCity;
  isAvailable: boolean;
  deliveryMode: CityDeliveryMode;
  deliveryFee: number | null;
};

export const CITY_PREFERENCE_KEY = 'riq.delivery-city.v1';

export function enabledDeliveryCities() {
  return DELIVERY_CITY_OPTIONS.filter((city) => city.enabled);
}

export function getCityLabel(cityId: DeliveryCity, isRTL = true) {
  const city = DELIVERY_CITY_OPTIONS.find((candidate) => candidate.id === cityId);
  return city ? (isRTL ? city.labelAr : city.labelEn) : (isRTL ? 'المدينة المختارة' : 'Selected city');
}

export function getDefaultCityDeliveryRule(product: Product, cityId: DeliveryCity): CityDeliveryRule {
  const isAvailable = Boolean(DELIVERY_CITY_OPTIONS.find((city) => city.id === cityId)?.enabled);
  const isOffer = product.category === 'offer';
  return {
    cityId,
    isAvailable,
    deliveryMode: isOffer ? 'free' : 'paid',
    deliveryFee: isOffer ? 0 : STANDARD_DELIVERY_FEE,
  };
}

/**
 * Legacy products without any rows retain their established behavior. Once the
 * admin creates at least one city rule, only explicit city availability applies.
 */
export function getProductCityDeliveryRule(product: Product, cityId: DeliveryCity): CityDeliveryRule {
  const rules = product.cityDeliveryRules ?? [];
  if (rules.length === 0) return getDefaultCityDeliveryRule(product, cityId);
  return rules.find((rule) => rule.cityId === cityId) ?? {
    cityId,
    isAvailable: false,
    deliveryMode: 'paid',
    deliveryFee: null,
  };
}

export function isProductAvailableInCity(product: Product, cityId: DeliveryCity | null) {
  return !cityId || getProductCityDeliveryRule(product, cityId).isAvailable;
}

export function getCityDeliveryLabel(product: Product, cityId: DeliveryCity, isRTL = true) {
  const rule = getProductCityDeliveryRule(product, cityId);
  if (!rule.isAvailable) return isRTL ? 'غير متاح للتوصيل في هذه المدينة' : 'Not available in this city';
  if (rule.deliveryMode === 'free' || rule.deliveryFee === 0) return isRTL ? 'توصيل مجاني' : 'Free delivery';
  const fee = rule.deliveryFee ?? STANDARD_DELIVERY_FEE;
  return isRTL ? `توصيل ${fee} ر.س` : `${fee} SAR delivery`;
}

export function createCityRuleDefaults(product: Product): CityDeliveryRule[] {
  // Include future cities too. They start unavailable, but the administrator
  // can enable them for an individual product without a later schema change.
  return DELIVERY_CITY_OPTIONS.map((city) => getDefaultCityDeliveryRule(product, city.id));
}

export function suggestDeliveryCity(latitude: number, longitude: number): DeliveryCity | null {
  // Deliberately broad, approximate service areas. We never persist coordinates.
  if (latitude > 23.8 && latitude < 26.2 && longitude > 45.1 && longitude < 48.6) return 'riyadh';
  if (latitude > 25.4 && latitude < 27.3 && longitude > 49.2 && longitude < 51.2) return 'dammam';
  if (latitude > 24.0 && latitude < 26.1 && longitude > 48.4 && longitude < 50.1) return 'al-ahsa';
  return null;
}
