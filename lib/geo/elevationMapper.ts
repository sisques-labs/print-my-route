import { ProjectedPoint, HexagonConfig } from '@/types/model';

/**
 * Interpolates elevation at a given point based on nearby route points
 * Uses inverse distance weighting (IDW) for smooth elevation mapping
 */
export function interpolateElevation(
  x: number,
  y: number,
  routePoints: ProjectedPoint[],
  maxDistance: number = 500
): number | null {
  if (routePoints.length === 0) return null;

  // Find points within maxDistance
  const nearbyPoints = routePoints
    .map((point) => {
      const distance = Math.sqrt(
        Math.pow(point.x - x, 2) + Math.pow(point.y - y, 2)
      );
      return { point, distance };
    })
    .filter((item) => item.distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance);

  if (nearbyPoints.length === 0) return null;

  // If we're very close to a point, use its elevation directly
  if (nearbyPoints[0].distance < 1) {
    return nearbyPoints[0].point.elevation;
  }

  // Use inverse distance weighting (IDW)
  // Only use the nearest 5 points for efficiency
  const k = Math.min(5, nearbyPoints.length);
  const pointsToUse = nearbyPoints.slice(0, k);

  let weightedSum = 0;
  let weightSum = 0;

  for (const { point, distance } of pointsToUse) {
    // Use power of 2 for inverse distance weighting
    const weight = 1 / Math.pow(distance, 2);
    weightedSum += point.elevation * weight;
    weightSum += weight;
  }

  return weightedSum / weightSum;
}

/**
 * Maps elevation values to hexagon centers
 */
export function mapElevationToHexagons(
  hexagons: HexagonConfig[],
  routePoints: ProjectedPoint[],
  maxDistance: number = 500
): HexagonConfig[] {
  // Find min elevation in route to use as base for distant hexagons
  const minElevation = Math.min(...routePoints.map(p => p.elevation));

  return hexagons.map((hexagon) => {
    const elevation = interpolateElevation(
      hexagon.center.x,
      hexagon.center.y,
      routePoints,
      maxDistance
    );

    return {
      ...hexagon,
      // Use interpolated elevation if available, otherwise use min elevation (creates base level)
      elevation: elevation ?? minElevation,
    };
  });
}

/**
 * Filters hexagons that are too far from the route
 */
export function filterHexagonsByProximity(
  hexagons: HexagonConfig[],
  routePoints: ProjectedPoint[],
  maxDistance: number
): HexagonConfig[] {
  return hexagons.filter((hexagon) => {
    // Check if hexagon center is within maxDistance of any route point
    const isNearRoute = routePoints.some((point) => {
      const distance = Math.sqrt(
        Math.pow(point.x - hexagon.center.x, 2) +
          Math.pow(point.y - hexagon.center.y, 2)
      );
      return distance <= maxDistance;
    });

    return isNearRoute;
  });
}

/**
 * Normalizes elevation values to a target print height range
 */
export function normalizeElevation(
  hexagons: HexagonConfig[],
  targetMaxHeight: number,
  elevationScale: number = 1.5,
  minHeight: number = 0
): HexagonConfig[] {
  if (hexagons.length === 0) return [];

  // Find min and max elevation
  const elevations = hexagons.map((h) => h.elevation);
  const minElev = Math.min(...elevations);
  const maxElev = Math.max(...elevations);

  const elevRange = maxElev - minElev;

  if (elevRange === 0) {
    // All same elevation, return with min height
    return hexagons.map((h) => ({ ...h, elevation: minHeight }));
  }

  // Normalize and scale
  return hexagons.map((hexagon) => {
    const normalized = (hexagon.elevation - minElev) / elevRange;
    const scaled = normalized * targetMaxHeight * elevationScale;
    const final = Math.max(minHeight, Math.min(scaled, targetMaxHeight));

    return {
      ...hexagon,
      elevation: final,
    };
  });
}
