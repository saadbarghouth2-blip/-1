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
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  // Keep the existing approximate service areas. In their overlap, suggest the
  // closest city rather than whichever rectangle happens to be listed first.
  // Coordinates are used only for this calculation and are never persisted.
  const areas = [
    { id: 'riyadh' as const, lat: 24.7136, lng: 46.6753, inside: latitude > 23.8 && latitude < 26.2 && longitude > 45.1 && longitude < 48.6 },
    { id: 'dammam' as const, lat: 26.4207, lng: 50.0888, inside: latitude > 25.4 && latitude < 27.3 && longitude > 49.2 && longitude < 51.2 },
    { id: 'al-ahsa' as const, lat: 25.383, lng: 49.586, inside: latitude > 24.0 && latitude < 26.1 && longitude > 48.4 && longitude < 50.1 },
  ];
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const distance = (area: typeof areas[number]) => {
    const latDelta = radians(latitude - area.lat);
    const lngDelta = radians(longitude - area.lng);
    return Math.sin(latDelta / 2) ** 2
      + Math.cos(radians(latitude)) * Math.cos(radians(area.lat)) * Math.sin(lngDelta / 2) ** 2;
  };
  return areas.filter((area) => area.inside).sort((left, right) => distance(left) - distance(right))[0]?.id ?? null;
}
