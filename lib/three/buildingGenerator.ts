import earcut from 'earcut';
import { OSMBuilding } from '../geo/osmApi';

export interface BuildingMeshData {
  vertices: number[];
  indices: number[];
  colors: number[];
}

const ROOF_COLOR: [number, number, number] = [0.80, 0.80, 0.82];
const WALL_COLOR: [number, number, number] = [0.65, 0.65, 0.67];
const MAX_BUILDING_HEIGHT_MM = 30;

function getBuildingHeightMm(b: OSMBuilding, zScale: number): number {
  const heightMeters = b.height ?? (b.levels ? b.levels * 3.5 : 6);
  return Math.min(heightMeters * zScale, MAX_BUILDING_HEIGHT_MM);
}

/**
 * Convert OSM lat/lng polygon to terrain-space (meters) coordinates.
 * Uses the same projection formula as convertGridToLatLng in hexagonalTerrainGenerator.
 */
function latlngToTerrain(
  lat: number,
  lng: number,
  refLat: number,
  refLng: number,
  refX: number,
  refY: number
): { x: number; y: number } {
  const metersPerDegreeLat = 111320;
  const metersPerDegreeLng = 111320 * Math.cos((refLat * Math.PI) / 180);
  return {
    x: refX + (lng - refLng) * metersPerDegreeLng,
    y: refY + (lat - refLat) * metersPerDegreeLat,
  };
}

export function generateBuildings(
  buildings: OSMBuilding[],
  refLat: number,
  refLng: number,
  refX: number,
  refY: number,
  xyToMm: number,
  zScale: number,
  getTerrainElevation: (x: number, y: number) => number
): BuildingMeshData {
  const vertices: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];

  for (const building of buildings) {
    if (building.polygon.length < 3) continue;

    // Convert polygon to terrain coords (meters), then to mm
    const ring = building.polygon.map((p) => {
      const tm = latlngToTerrain(p.lat, p.lng, refLat, refLng, refX, refY);
      return { x: tm.x * xyToMm, y: tm.y * xyToMm };
    });

    // Close ring if not already closed
    const last = ring[ring.length - 1];
    const first = ring[0];
    if (last.x !== first.x || last.y !== first.y) {
      ring.push({ ...first });
    }

    // Use vertices without the closing duplicate for geometry
    const poly = ring.slice(0, ring.length - 1);
    if (poly.length < 3) continue;

    const heightMm = getBuildingHeightMm(building, zScale);

    // Compute base elevation from centroid of polygon
    const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
    const cy = poly.reduce((s, p) => s + p.y, 0) / poly.length;
    const baseZ = getTerrainElevation(cx / xyToMm, cy / xyToMm);
    const topZ = baseZ + heightMm;

    const baseIdx = vertices.length / 3;

    // --- Roof (top face) ---
    // Flatten coords for earcut
    const flatCoords: number[] = [];
    for (const p of poly) {
      flatCoords.push(p.x, p.y);
    }

    const roofTriangles = earcut(flatCoords, undefined, 2);
    if (roofTriangles.length === 0) continue;

    // Add top vertices
    for (const p of poly) {
      vertices.push(p.x, p.y, topZ);
      colors.push(...ROOF_COLOR);
    }

    // Add roof indices
    for (const idx of roofTriangles) {
      indices.push(baseIdx + idx);
    }

    // --- Walls ---
    const wallBaseIdx = vertices.length / 3;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];

      const vBase = wallBaseIdx + i * 4;

      // 4 vertices per wall quad: bottom-a, top-a, bottom-b, top-b
      vertices.push(
        a.x, a.y, baseZ,
        a.x, a.y, topZ,
        b.x, b.y, baseZ,
        b.x, b.y, topZ
      );
      for (let k = 0; k < 4; k++) colors.push(...WALL_COLOR);

      // 2 triangles forming the wall quad
      indices.push(vBase, vBase + 1, vBase + 2);
      indices.push(vBase + 1, vBase + 3, vBase + 2);
    }
  }

  return { vertices, indices, colors };
}
