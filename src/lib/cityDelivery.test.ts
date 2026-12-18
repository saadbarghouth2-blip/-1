import { describe, expect, it } from 'vitest';
import { suggestDeliveryCity } from './cityDelivery';

describe('delivery city suggestions', () => {
  it('recognizes Riyadh and Dammam', () => {
    expect(suggestDeliveryCity(24.7136, 46.6753)).toBe('riyadh');
    expect(suggestDeliveryCity(26.4207, 50.0888)).toBe('dammam');
  });

  it('keeps a Hofuf location in Al-Ahsa when service rectangles overlap', () => {
    expect(suggestDeliveryCity(25.45, 49.59)).toBe('al-ahsa');
  });

  it('selects the nearer city within the Riyadh and Al-Ahsa overlap', () => {
    expect(suggestDeliveryCity(25.2, 48.5)).toBe('al-ahsa');
  });

  it('leaves unsupported and future cities for manual selection', () => {
    expect(suggestDeliveryCity(30.04, 31.23)).toBeNull();
    expect(suggestDeliveryCity(21.54, 39.17)).toBeNull();
    expect(suggestDeliveryCity(0, 0)).toBeNull();
  });

  it('rejects invalid coordinates', () => {
    expect(suggestDeliveryCity(Number.NaN, 49.5)).toBeNull();
    expect(suggestDeliveryCity(25.4, Number.POSITIVE_INFINITY)).toBeNull();
  });
});
