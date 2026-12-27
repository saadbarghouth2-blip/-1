import { describe, expect, it } from 'vitest';
import { getDeliveryFeeBreakdown } from './deliveryFeeBreakdown';

describe('delivery fee breakdown', () => {
  it('separates free delivery from a 25 SAR floor charge without changing the total', () => {
    expect(getDeliveryFeeBreakdown(25, 25)).toEqual({ deliveryFee: 0, floorFee: 25, hasFloorBreakdown: true });
  });
  it('keeps both standard delivery and floor charges', () => {
    expect(getDeliveryFeeBreakdown(50, 25)).toEqual({ deliveryFee: 25, floorFee: 25, hasFloorBreakdown: true });
  });
  it.each([undefined, -1, 26, NaN, Infinity])('does not guess an unavailable or invalid floor charge (%s)', (floorFee) => {
    expect(getDeliveryFeeBreakdown(25, floorFee)).toEqual({ deliveryFee: 25, floorFee: 0, hasFloorBreakdown: false });
  });
});
