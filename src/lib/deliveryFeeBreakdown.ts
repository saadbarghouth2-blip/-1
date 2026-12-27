/** deliveryFee already includes the floor charge. Never add that charge twice. */
export function getDeliveryFeeBreakdown(deliveryFee: number, floorDeliveryFee?: number) {
  const hasFloorBreakdown = typeof floorDeliveryFee === 'number'
    && Number.isFinite(floorDeliveryFee)
    && floorDeliveryFee >= 0
    && floorDeliveryFee <= deliveryFee;
  const floorFee = hasFloorBreakdown ? floorDeliveryFee : 0;
  return { deliveryFee: deliveryFee - floorFee, floorFee, hasFloorBreakdown };
}
