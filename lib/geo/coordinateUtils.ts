import proj4 from 'proj4';
import { GPSPoint, ProjectedPoint, ModelBounds } from '@/types/model';

/**
 * Determines the appropriate UTM zone for a given longitude
 */
function getUTMZone(longitude: number): number {
  return Math.floor((longitude + 180) / 6) + 1;
}

/**
 * Creates a proj4 definition for a specific UTM zone
 */
function getUTMProjection(longitude: number, isNorthernHemisphere: boolean): string {
  const zone = getUTMZone(longitude);
  const hemisphere = isNorthernHemisphere ? '+north' : '+south';

  return `+proj=utm +zone=${zone} ${hemisphere} +datum=WGS84 +units=m +no_defs`;
}

/**
 * Projects a GPS point (lat/lng) to UTM coordinates (x/y in meters)
 */
export function projectGPSToMeters(
  lat: number,
  lng: number,
  referencePoint?: { lat: number; lng: number }
): { x: number; y: number } {
  // Use reference point to determine UTM zone, or use the point itself
  const refLng = referencePoint?.lng ?? lng;
  const refLat = referencePoint?.lat ?? lat;

  const utmProjection = getUTMProjection(refLng, refLat >= 0);

  // WGS84 (GPS coordinates)
  const wgs84 = 'EPSG:4326';

  // Project from WGS84 to UTM
  const [x, y] = proj4(wgs84, utmProjection, [lng, lat]);

  return { x, y };
}

/**
 * Projects an array of GPS points to projected points in meters
 */
export function projectGPSPoints(gpsPoints: GPSPoint[]): ProjectedPoint[] {
  if (gpsPoints.length === 0) return [];

  // Use the first point as reference for consistent UTM zone
  const referencePoint = {
    lat: gpsPoints[0].lat,
    lng: gpsPoints[0].lng,
  };

  return gpsPoints.map((point) => {
    const { x, y } = projectGPSToMeters(point.lat, point.lng, referencePoint);
    return {
      x,
      y,
      elevation: point.elevation,
    };
  });
}

/**
 * Calculates the bounding box for a set of projected points
 */
export function calculateBounds(points: ProjectedPoint[]): ModelBounds {
  if (points.length === 0) {
    return {
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      minElevation: 0,
      maxElevation: 0,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minElevation = Infinity;
  let maxElevation = -Infinity;

  for (const point of points) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y);
    maxY = Math.max(maxY, point.y);
    minElevation = Math.min(minElevation, point.elevation);
    maxElevation = Math.max(maxElevation, point.elevation);
  }

  return { minX, maxX, minY, maxY, minElevation, maxElevation };
}

/**
 * Samples GPS points to reduce density while maintaining route shape
 */
export function sampleGPSPoints(
  gpsPoints: GPSPoint[],
  targetInterval: number = 100
): GPSPoint[] {
  if (gpsPoints.length === 0) return [];
  if (gpsPoints.length === 1) return [gpsPoints[0]];

  const sampled: GPSPoint[] = [gpsPoints[0]]; // Always include first point
  let accumulatedDistance = 0;

  for (let i = 1; i < gpsPoints.length; i++) {
    const prev = gpsPoints[i - 1];
    const curr = gpsPoints[i];

    // Calculate distance between points (approximate, in meters)
    const distance = calculateDistance(prev.lat, prev.lng, curr.lat, curr.lng);
    accumulatedDistance += distance;

    // Add point if we've exceeded the target interval
    if (accumulatedDistance >= targetInterval) {
      sampled.push(curr);
      accumulatedDistance = 0;
    }
  }

  // Always include last point
  const lastPoint = gpsPoints[gpsPoints.length - 1];
  if (sampled[sampled.length - 1] !== lastPoint) {
    sampled.push(lastPoint);
  }

  return sampled;
}

/**
 * Calculates distance between two GPS points using Haversine formula
 */
export function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth's radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Normalizes coordinates to center them around origin
 */
export function normalizePoints(points: ProjectedPoint[]): ProjectedPoint[] {
  const bounds = calculateBounds(points);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;

  return points.map((point) => ({
    x: point.x - centerX,
    y: point.y - centerY,
    elevation: point.elevation,
  }));
}
