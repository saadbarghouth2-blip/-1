import { describe, expect, it } from 'vitest';
import { DEFAULT_DELIVERY_POINT, restoreDeliveryPoint } from './checkoutLocation';

describe('checkout delivery pin restoration', () => {
  it('keeps an actual confirmed customer pin across checkout visits', () => {
    expect(restoreDeliveryPoint({ lat: 26.42, lng: 50.09, locationConfirmed: true }))
      .toEqual({ lat: 26.42, lng: 50.09, locationConfirmed: true });
  });
  it.each([null, {}, { lat: null, lng: null, locationConfirmed: true },
    { lat: '26.42', lng: 50.09, locationConfirmed: true },
    { lat: NaN, lng: 50.09, locationConfirmed: true },
    { lat: 100, lng: 50.09, locationConfirmed: true }])('rejects invalid saved pins: %j', (value) => {
    expect(restoreDeliveryPoint(value)).toEqual({ ...DEFAULT_DELIVERY_POINT, locationConfirmed: false });
  });
  it('does not turn a saved viewport into a confirmed pin', () => {
    expect(restoreDeliveryPoint({ lat: 24.7, lng: 46.6 }).locationConfirmed).toBe(false);
  });
});
