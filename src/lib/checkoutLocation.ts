export const DEFAULT_DELIVERY_POINT = { lat: 24.7136, lng: 46.6753 };

export function isValidDeliveryPoint(lat: unknown, lng: unknown): boolean {
  return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90
    && typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180;
}

export function restoreDeliveryPoint(value: { lat?: unknown; lng?: unknown; locationConfirmed?: unknown } | null) {
  if (!value || !isValidDeliveryPoint(value.lat, value.lng)) {
    return { ...DEFAULT_DELIVERY_POINT, locationConfirmed: false };
  }
  return { lat: value.lat as number, lng: value.lng as number, locationConfirmed: value.locationConfirmed === true };
}
