/** Tank geometry and dip conversion shared by the dip-test repository. */

export function roundTo(value: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculateCapacityLiters(diameterCm: number, lengthCm: number): number {
  const radiusCm = diameterCm / 2;
  return (Math.PI * radiusCm * radiusCm * lengthCm) / 1000;
}

/**
 * Litres in a horizontal cylinder at a measured dip depth. The dip is the
 * fuel depth from the bottom of the tank in centimetres.
 *
 * Segment area = r²·acos((r − h)/r) − (r − h)·√(2rh − h²)
 */
export function calculateDipVolumeLiters(
  diameterCm: number,
  lengthCm: number,
  dipCm: number,
): number {
  if (
    !Number.isFinite(diameterCm) ||
    !Number.isFinite(lengthCm) ||
    !Number.isFinite(dipCm) ||
    diameterCm <= 0 ||
    lengthCm <= 0
  ) {
    return 0;
  }

  const radiusCm = diameterCm / 2;
  const depthCm = Math.min(Math.max(dipCm, 0), diameterCm);
  const angle = Math.acos(
    Math.min(1, Math.max(-1, (radiusCm - depthCm) / radiusCm)),
  );
  const segmentArea =
    radiusCm * radiusCm * angle -
    (radiusCm - depthCm) *
      Math.sqrt(Math.max(0, 2 * radiusCm * depthCm - depthCm * depthCm));

  return Math.max(0, (segmentArea * lengthCm) / 1000);
}

export function calculateFillPercent(volumeLiters: number, capacityLiters: number): number {
  if (!Number.isFinite(volumeLiters) || !Number.isFinite(capacityLiters) || capacityLiters <= 0) {
    return 0;
  }

  return roundTo(Math.min(100, Math.max(0, (volumeLiters / capacityLiters) * 100)), 1);
}
