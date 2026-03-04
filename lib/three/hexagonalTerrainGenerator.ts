import { GPSPoint, ProjectedPoint, ModelBounds } from '@/types/model';
import { fetchElevationBoundingBox } from '../geo/elevationApi';
import { projectGPSPoints } from '../geo/coordinateUtils';
import { fetchOSMData, OSMStreet } from '../geo/osmApi';
import { generateBuildings } from './buildingGenerator';

export interface HexagonalTerrainOptions {
  gridResolution: number; // meters between grid points
  maxPrintHeight: number; // mm
  elevationScale: number;
  basePlateThickness: number;
  hexagonPadding: number; // extra radius beyond route bounds
}

export interface TerrainMeshData {
  vertices: Float32Array;
  indices: Uint32Array;
  normals?: Float32Array;
  colors?: Float32Array;
  routeVertices?: Float32Array;
  routeIndices?: Uint32Array;
  routeColors?: Float32Array;
  buildingVertices?: Float32Array;
  buildingIndices?: Uint32Array;
  buildingColors?: Float32Array;
}

/**
 * Generates a hexagonal terrain model containing the route
 * Creates a realistic topographic 3D map of the area
 */
export async function generateHexagonalTerrain(
  routeGPSPoints: GPSPoint[],
  routePoints: ProjectedPoint[],
  options: HexagonalTerrainOptions,
  routeNormalizedPoints?: Array<{ x: number; y: number }>
): Promise<TerrainMeshData> {
  console.log('Generating hexagonal terrain model...');

  // Step 1: Calculate route center and required hexagon radius
  const { center, radius } = calculateHexagonBounds(routePoints, options.hexagonPadding);

  console.log(`Hexagon center: (${center.x.toFixed(0)}, ${center.y.toFixed(0)}), radius: ${radius.toFixed(0)}m`);

  // Step 2: Generate grid points within the hexagon
  const gridPoints = generateHexagonalGrid(center, radius, options.gridResolution);

  console.log(`Generated ${gridPoints.length} grid points within hexagon`);

  // Step 3: Convert grid points back to lat/lng for elevation API
  const gridLatLng = convertGridToLatLng(gridPoints, routeGPSPoints, routePoints);

  // Compute bounding box of grid for OSM query
  const lats = gridLatLng.map((p) => p.lat);
  const lngs = gridLatLng.map((p) => p.lng);
  const osmBbox = {
    minLat: Math.min(...lats),
    maxLat: Math.max(...lats),
    minLng: Math.min(...lngs),
    maxLng: Math.max(...lngs),
  };

  // Step 4: Fetch elevation + OSM data in parallel
  console.log(`Fetching elevation data for ${gridLatLng.length} points and OSM data...`);
  const [elevationData, osmData] = await Promise.all([
    fetchElevationBoundingBox(gridLatLng),
    fetchOSMData(osmBbox),
  ]);
  console.log('Elevation and OSM data received');

  // Step 5: Apply elevation to grid points
  const elevatedGrid = gridPoints.map((point, i) => ({
    ...point,
    elevation: elevationData[i]?.elevation || 0,
  }));

  // Step 6: Normalize elevations
  const normalizedGrid = normalizeElevations(
    elevatedGrid,
    options.maxPrintHeight,
    options.elevationScale
  );

  // Step 5.5 (post-normalize): Apply street grooves on the normalized (mm) grid
  const elevations = elevatedGrid.map((p) => p.elevation);
  const minElev = Math.min(...elevations);
  const maxElev = Math.max(...elevations);
  const elevationRange = maxElev - minElev;
  const zScale = elevationRange > 0
    ? (options.maxPrintHeight * options.elevationScale) / elevationRange
    : 1;

  const refLat = routeGPSPoints[0].lat;
  const refLng = routeGPSPoints[0].lng;
  const refX = routePoints[0].x;
  const refY = routePoints[0].y;

  if (osmData.streets.length > 0) {
    applyStreetGrooves(normalizedGrid, osmData.streets, refLat, refLng, refX, refY);
  }

  // Step 7: Create triangulated mesh
  const mesh = createHexagonalMesh(normalizedGrid, center, radius, options);

  // Step 8: Add colors based on elevation
  const meshWithColors = addElevationColors(mesh, normalizedGrid);

  // Step 8.5: Generate building meshes from OSM data
  // Filter buildings to those whose centroid falls within the hexagon boundary
  const metersPerDegreeLat = 111320;
  const metersPerDegreeLng = 111320 * Math.cos((refLat * Math.PI) / 180);
  // Clip radius: use inradius (= R * cos(30°) ≈ 0.866*R) so all vertices are
  // guaranteed inside the hexagon regardless of orientation bugs.
  const inradius = radius * Math.cos(Math.PI / 6);
  const inradiusSq = inradius * inradius;
  const buildingsInHexagon = osmData.buildings.filter((b) => {
    if (b.polygon.length === 0) return false;
    return b.polygon.every((p) => {
      const vx = refX + (p.lng - refLng) * metersPerDegreeLng;
      const vy = refY + (p.lat - refLat) * metersPerDegreeLat;
      const dx = vx - center.x;
      const dy = vy - center.y;
      return dx * dx + dy * dy <= inradiusSq;
    });
  });

  const TARGET_PRINT_DIAMETER_MM_CALC = 200;
  const xyToMmCalc = TARGET_PRINT_DIAMETER_MM_CALC / (2 * radius);
  const buildingMesh = generateBuildings(
    buildingsInHexagon,
    refLat, refLng, refX, refY,
    xyToMmCalc,
    zScale,
    (x, y) => getTerrainElevation({ x, y }, normalizedGrid)
  );

  // Step 9: Generate route ridge geometry
  // Pre-compute XY scaling factor so ridge width is correct in physical mm
  const TARGET_PRINT_DIAMETER_MM = 200;
  const xyToMm = TARGET_PRINT_DIAMETER_MM / (2 * radius);
  const RIDGE_WIDTH_MM = 5;
  const ridgeWidth = RIDGE_WIDTH_MM / xyToMm; // in terrain meters, will become 5mm after XY scaling

  let routeRidge: { vertices: Float32Array; indices: Uint32Array; colors: Float32Array } | undefined;
  if (routeNormalizedPoints && routeNormalizedPoints.length >= 2) {
    console.log(`Generating route ridge for ${routeNormalizedPoints.length} route points...`);
    routeRidge = generateRouteRidge(
      routeNormalizedPoints,
      normalizedGrid,
      4,          // 4mm elevation above terrain (more visible)
      ridgeWidth  // in terrain meters → 5mm physical after XY scaling
    );
    console.log(`Route ridge: ${routeRidge.vertices.length / 3} vertices`);
  }

  // Step 10: Scale XY from meters to mm to match the Z axis (already in mm)
  // Target: 200mm physical print diameter → xyToMm ≈ 0.05–0.15
  console.log(`Scaling XY to mm: xyToMm=${xyToMm.toFixed(4)} (radius=${radius.toFixed(0)}m)`);

  for (let i = 0; i < meshWithColors.vertices.length; i += 3) {
    meshWithColors.vertices[i]     *= xyToMm;  // X
    meshWithColors.vertices[i + 1] *= xyToMm;  // Y
    // Z (i+2) stays in mm — no change
  }

  // Recompute normals in the correct (mm) unit space
  meshWithColors.normals = calculateNormals(meshWithColors.vertices, meshWithColors.indices);

  if (routeRidge) {
    for (let i = 0; i < routeRidge.vertices.length; i += 3) {
      routeRidge.vertices[i]     *= xyToMm;
      routeRidge.vertices[i + 1] *= xyToMm;
    }
  }

  // Building vertices are already in mm (built with xyToMmCalc === xyToMm)
  // so no XY scaling needed.

  console.log(`Hexagonal terrain complete: ${mesh.vertices.length / 3} vertices, ${osmData.buildings.length} buildings`);

  return {
    ...meshWithColors,
    ...(routeRidge && {
      routeVertices: routeRidge.vertices,
      routeIndices: routeRidge.indices,
      routeColors: routeRidge.colors,
    }),
    ...(buildingMesh.vertices.length > 0 && {
      buildingVertices: new Float32Array(buildingMesh.vertices),
      buildingIndices: new Uint32Array(buildingMesh.indices),
      buildingColors: new Float32Array(buildingMesh.colors),
    }),
  };
}

/**
 * Calculate center point and radius for hexagon that contains the route
 */
function calculateHexagonBounds(
  routePoints: ProjectedPoint[],
  padding: number
): { center: { x: number; y: number }; radius: number } {
  // Find bounding box
  const xs = routePoints.map((p) => p.x);
  const ys = routePoints.map((p) => p.y);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  // Center of bounding box
  const center = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  };

  // Radius = distance from center to furthest corner + padding
  const corners = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];

  let maxDist = 0;
  for (const corner of corners) {
    const dist = Math.sqrt(
      Math.pow(corner.x - center.x, 2) + Math.pow(corner.y - center.y, 2)
    );
    maxDist = Math.max(maxDist, dist);
  }

  const radius = maxDist + padding;

  return { center, radius };
}

/**
 * Generates grid points within a hexagonal boundary
 */
function generateHexagonalGrid(
  center: { x: number; y: number },
  radius: number,
  resolution: number
): Array<{ x: number; y: number; elevation: number }> {
  const points: Array<{ x: number; y: number; elevation: number }> = [];

  // Generate rectangular grid, then filter to hexagon
  const minX = center.x - radius;
  const maxX = center.x + radius;
  const minY = center.y - radius;
  const maxY = center.y + radius;

  for (let x = minX; x <= maxX; x += resolution) {
    for (let y = minY; y <= maxY; y += resolution) {
      // Check if point is inside hexagon
      if (isPointInHexagon(x, y, center.x, center.y, radius)) {
        points.push({ x, y, elevation: 0 });
      }
    }
  }

  return points;
}

/**
 * Check if a point is inside a flat-topped hexagon
 */
function isPointInHexagon(
  px: number,
  py: number,
  cx: number,
  cy: number,
  radius: number
): boolean {
  // Flat-topped hexagon has 6 vertices
  const dx = px - cx;
  const dy = py - cy;

  // Distance from center
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (dist > radius) return false;

  // Check against hexagon sides
  const angle = Math.atan2(dy, dx);
  const hexAngle = Math.floor(((angle + Math.PI) / (Math.PI / 3)) % 6);

  // Distance to hexagon edge at this angle
  const hexEdgeAngle = (hexAngle * Math.PI / 3) - Math.PI;
  const edgeDist = radius * Math.cos(Math.PI / 6);
  const perpDist = Math.abs(dx * Math.sin(hexEdgeAngle) - dy * Math.cos(hexEdgeAngle));

  return perpDist <= edgeDist;
}

/**
 * Convert grid points (in meters) to lat/lng for elevation API
 */
function convertGridToLatLng(
  gridPoints: Array<{ x: number; y: number }>,
  routeGPSPoints: GPSPoint[],
  routePoints: ProjectedPoint[]
): Array<{ lat: number; lng: number }> {
  // Use first route point as reference for projection
  const refLat = routeGPSPoints[0].lat;
  const refLng = routeGPSPoints[0].lng;
  const refX = routePoints[0].x;
  const refY = routePoints[0].y;

  // Approximate conversion (meters to degrees)
  const metersPerDegreeLat = 111320;
  const metersPerDegreeLng = 111320 * Math.cos((refLat * Math.PI) / 180);

  return gridPoints.map((point) => {
    const dx = point.x - refX;
    const dy = point.y - refY;

    return {
      lat: refLat + dy / metersPerDegreeLat,
      lng: refLng + dx / metersPerDegreeLng,
    };
  });
}

/**
 * Normalize elevations to print height
 */
function normalizeElevations(
  points: Array<{ x: number; y: number; elevation: number }>,
  maxHeight: number,
  scale: number
): Array<{ x: number; y: number; elevation: number }> {
  const elevations = points.map((p) => p.elevation);
  const minElev = Math.min(...elevations);
  const maxElev = Math.max(...elevations);
  const range = maxElev - minElev;

  console.log(`Elevation range: ${minElev.toFixed(1)}m to ${maxElev.toFixed(1)}m (${range.toFixed(1)}m)`);

  if (range === 0) {
    return points.map((p) => ({ ...p, elevation: 0 }));
  }

  return points.map((point) => {
    const normalized = (point.elevation - minElev) / range;
    const scaled = normalized * maxHeight * scale;
    return { ...point, elevation: scaled };
  });
}

/**
 * Create triangulated mesh from grid points with proper regular grid structure
 */
function createHexagonalMesh(
  gridPoints: Array<{ x: number; y: number; elevation: number }>,
  center: { x: number; y: number },
  radius: number,
  options: HexagonalTerrainOptions
): { vertices: Float32Array; indices: Uint32Array } {
  const resolution = options.gridResolution;

  // Step 1: Create a regular 2D grid array
  // Find bounds and create grid
  const minX = Math.min(...gridPoints.map(p => p.x));
  const maxX = Math.max(...gridPoints.map(p => p.x));
  const minY = Math.min(...gridPoints.map(p => p.y));
  const maxY = Math.max(...gridPoints.map(p => p.y));

  const gridWidth = Math.ceil((maxX - minX) / resolution) + 1;
  const gridHeight = Math.ceil((maxY - minY) / resolution) + 1;

  // Create 2D array for grid
  const grid: Array<Array<{ x: number; y: number; elevation: number } | null>> = [];
  for (let row = 0; row < gridHeight; row++) {
    grid[row] = new Array(gridWidth).fill(null);
  }

  // Place points in grid
  for (const point of gridPoints) {
    const col = Math.round((point.x - minX) / resolution);
    const row = Math.round((point.y - minY) / resolution);
    if (row >= 0 && row < gridHeight && col >= 0 && col < gridWidth) {
      grid[row][col] = point;
    }
  }

  // Step 2: Create vertices and build index mapping
  const vertices: number[] = [];
  const indexMap: Array<Array<number | null>> = [];

  for (let row = 0; row < gridHeight; row++) {
    indexMap[row] = new Array(gridWidth).fill(null);
    for (let col = 0; col < gridWidth; col++) {
      const point = grid[row][col];
      if (point) {
        const index = vertices.length / 3;
        vertices.push(point.x, point.y, point.elevation);
        indexMap[row][col] = index;
      }
    }
  }

  // Step 3: Create triangles from grid
  const indices: number[] = [];

  for (let row = 0; row < gridHeight - 1; row++) {
    for (let col = 0; col < gridWidth - 1; col++) {
      const tl = indexMap[row][col];
      const tr = indexMap[row][col + 1];
      const bl = indexMap[row + 1][col];
      const br = indexMap[row + 1][col + 1];

      // Create triangles if all 4 corners exist
      if (tl !== null && tr !== null && bl !== null && br !== null) {
        // First triangle: top-left, bottom-left, top-right
        indices.push(tl, bl, tr);
        // Second triangle: top-right, bottom-left, bottom-right
        indices.push(tr, bl, br);
      }
      // Handle cases where some corners are missing
      else if (tl !== null && tr !== null && bl !== null) {
        indices.push(tl, bl, tr);
      }
      else if (tr !== null && bl !== null && br !== null) {
        indices.push(tr, bl, br);
      }
      else if (tl !== null && tr !== null && br !== null) {
        indices.push(tl, br, tr);
      }
      else if (tl !== null && bl !== null && br !== null) {
        indices.push(tl, bl, br);
      }
    }
  }

  // Step 4: Add bottom surface
  const bottomOffset = vertices.length / 3;
  const baseZ = -options.basePlateThickness;

  // Add bottom vertices — capture length before loop to avoid infinite growth
  const topVertexByteEnd = vertices.length;
  for (let i = 0; i < topVertexByteEnd; i += 3) {
    vertices.push(vertices[i], vertices[i + 1], baseZ);
  }

  // Add bottom triangles (reversed winding)
  const topIndicesCount = indices.length;
  for (let i = 0; i < topIndicesCount; i += 3) {
    indices.push(
      indices[i] + bottomOffset,
      indices[i + 2] + bottomOffset,
      indices[i + 1] + bottomOffset
    );
  }

  // Step 5: Add side walls — find perimeter edges (appear in only one top triangle)
  const edgeMap = new Map<string, [number, number]>();
  for (let i = 0; i < topIndicesCount; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    for (const [e0, e1] of [[a, b], [b, c], [c, a]] as [number, number][]) {
      const key = e0 < e1 ? `${e0}_${e1}` : `${e1}_${e0}`;
      if (edgeMap.has(key)) {
        edgeMap.delete(key); // interior edge — seen twice, remove
      } else {
        edgeMap.set(key, [e0, e1]); // first time seen — save directed edge
      }
    }
  }

  // For each boundary edge (topA→topB), create a wall quad facing outward
  for (const [, [topA, topB]] of edgeMap) {
    const botA = topA + bottomOffset;
    const botB = topB + bottomOffset;
    indices.push(topA, topB, botB);
    indices.push(topA, botB, botA);
  }

  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
  };
}

/**
 * Add elevation-based colors
 */
function addElevationColors(
  mesh: { vertices: Float32Array; indices: Uint32Array },
  gridPoints: Array<{ x: number; y: number; elevation: number }>
): TerrainMeshData {
  const colors: number[] = [];

  const elevations = gridPoints.map((p) => p.elevation);
  const minElev = Math.min(...elevations);
  const maxElev = Math.max(...elevations);

  // Color top surface
  gridPoints.forEach((point) => {
    const color = elevationToColor(point.elevation, minElev, maxElev);
    colors.push(...color);
  });

  // Color bottom surface (dark gray)
  gridPoints.forEach(() => {
    colors.push(0.2, 0.2, 0.2);
  });

  const normals = calculateNormals(mesh.vertices, mesh.indices);

  return {
    ...mesh,
    colors: new Float32Array(colors),
    normals,
  };
}

function elevationToColor(
  elevation: number,
  minElev: number,
  maxElev: number
): [number, number, number] {
  const normalized = maxElev > minElev ? (elevation - minElev) / (maxElev - minElev) : 0.5;

  if (normalized < 0.25) {
    const t = normalized / 0.25;
    return [0.1 * (1 - t) + 0.0 * t, 0.3 * (1 - t) + 0.6 * t, 0.8 * (1 - t) + 0.8 * t];
  } else if (normalized < 0.5) {
    const t = (normalized - 0.25) / 0.25;
    return [0.0 * (1 - t) + 0.2 * t, 0.6 * (1 - t) + 0.8 * t, 0.8 * (1 - t) + 0.2 * t];
  } else if (normalized < 0.75) {
    const t = (normalized - 0.5) / 0.25;
    return [0.2 * (1 - t) + 1.0 * t, 0.8 * (1 - t) + 0.6 * t, 0.2 * (1 - t) + 0.0 * t];
  } else {
    const t = (normalized - 0.75) / 0.25;
    return [1.0, 0.6 * (1 - t) + 0.1 * t, 0.0];
  }
}

/**
 * Nearest-grid elevation lookup for a point in the same coordinate space as normalizedGrid
 */
function getTerrainElevation(
  point: { x: number; y: number },
  grid: Array<{ x: number; y: number; elevation: number }>
): number {
  let minDistSq = Infinity;
  let elevation = 0;
  for (const gp of grid) {
    const dx = gp.x - point.x;
    const dy = gp.y - point.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < minDistSq) {
      minDistSq = distSq;
      elevation = gp.elevation;
    }
  }
  return elevation;
}

/**
 * Generates a ribbon ("ridge") mesh that follows the route at ridgeHeight above terrain
 */
function generateRouteRidge(
  routePoints: Array<{ x: number; y: number }>,
  normalizedGrid: Array<{ x: number; y: number; elevation: number }>,
  ridgeHeight: number,
  ridgeWidth: number
): { vertices: Float32Array; indices: Uint32Array; colors: Float32Array } {
  if (routePoints.length < 2) {
    return {
      vertices: new Float32Array(),
      indices: new Uint32Array(),
      colors: new Float32Array(),
    };
  }

  const halfWidth = ridgeWidth / 2;
  const vertices: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const ROUTE_COLOR: [number, number, number] = [1.0, 0.4, 0.1]; // bright orange-red

  for (let i = 0; i < routePoints.length - 1; i++) {
    const A = routePoints[i];
    const B = routePoints[i + 1];

    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.001) continue;

    // Perpendicular vector (normalized)
    const px = -dy / len;
    const py = dx / len;

    const zA = getTerrainElevation(A, normalizedGrid) + ridgeHeight;
    const zB = getTerrainElevation(B, normalizedGrid) + ridgeHeight;

    const baseIdx = vertices.length / 3;

    // 4 vertices: A-left, A-right, B-left, B-right
    vertices.push(
      A.x - px * halfWidth, A.y - py * halfWidth, zA,
      A.x + px * halfWidth, A.y + py * halfWidth, zA,
      B.x - px * halfWidth, B.y - py * halfWidth, zB,
      B.x + px * halfWidth, B.y + py * halfWidth, zB
    );

    for (let k = 0; k < 4; k++) {
      colors.push(...ROUTE_COLOR);
    }

    // 2 triangles forming a quad
    indices.push(
      baseIdx, baseIdx + 1, baseIdx + 2,
      baseIdx + 1, baseIdx + 3, baseIdx + 2
    );
  }

  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
    colors: new Float32Array(colors),
  };
}

/**
 * Apply street grooves: lower terrain grid points that are within streetWidth/2 of a street segment.
 * Operates on the normalizedGrid (values already in mm).
 */
function applyStreetGrooves(
  grid: Array<{ x: number; y: number; elevation: number }>,
  streets: OSMStreet[],
  refLat: number,
  refLng: number,
  refX: number,
  refY: number,
  grooveDepth: number = 2
): void {
  const metersPerDegreeLat = 111320;
  const metersPerDegreeLng = 111320 * Math.cos((refLat * Math.PI) / 180);

  // Convert street segments to terrain-meter coordinates
  type Segment = { ax: number; ay: number; bx: number; by: number; halfWidth: number };
  const segments: Segment[] = [];

  for (const street of streets) {
    const halfWidth = street.width / 2;
    for (let i = 0; i < street.points.length - 1; i++) {
      const pa = street.points[i];
      const pb = street.points[i + 1];
      segments.push({
        ax: refX + (pa.lng - refLng) * metersPerDegreeLng,
        ay: refY + (pa.lat - refLat) * metersPerDegreeLat,
        bx: refX + (pb.lng - refLng) * metersPerDegreeLng,
        by: refY + (pb.lat - refLat) * metersPerDegreeLat,
        halfWidth,
      });
    }
  }

  for (const pt of grid) {
    for (const seg of segments) {
      const dx = seg.bx - seg.ax;
      const dy = seg.by - seg.ay;
      const lenSq = dx * dx + dy * dy;
      if (lenSq === 0) continue;

      const t = Math.max(0, Math.min(1, ((pt.x - seg.ax) * dx + (pt.y - seg.ay) * dy) / lenSq));
      const closestX = seg.ax + t * dx;
      const closestY = seg.ay + t * dy;
      const distSq = (pt.x - closestX) ** 2 + (pt.y - closestY) ** 2;

      if (distSq <= seg.halfWidth ** 2) {
        pt.elevation = Math.max(0, pt.elevation - grooveDepth);
        break; // already grooved, skip remaining segments
      }
    }
  }
}

function calculateNormals(vertices: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(vertices.length).fill(0);

  for (let i = 0; i < indices.length; i += 3) {
    const i1 = indices[i] * 3;
    const i2 = indices[i + 1] * 3;
    const i3 = indices[i + 2] * 3;

    const v1x = vertices[i1], v1y = vertices[i1 + 1], v1z = vertices[i1 + 2];
    const v2x = vertices[i2], v2y = vertices[i2 + 1], v2z = vertices[i2 + 2];
    const v3x = vertices[i3], v3y = vertices[i3 + 1], v3z = vertices[i3 + 2];

    const e1x = v2x - v1x, e1y = v2y - v1y, e1z = v2z - v1z;
    const e2x = v3x - v1x, e2y = v3y - v1y, e2z = v3z - v1z;

    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;

    normals[i1] += nx; normals[i1 + 1] += ny; normals[i1 + 2] += nz;
    normals[i2] += nx; normals[i2 + 1] += ny; normals[i2 + 2] += nz;
    normals[i3] += nx; normals[i3 + 1] += ny; normals[i3 + 2] += nz;
  }

  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.sqrt(
      normals[i] * normals[i] +
      normals[i + 1] * normals[i + 1] +
      normals[i + 2] * normals[i + 2]
    );
    if (length > 0) {
      normals[i] /= length;
      normals[i + 1] /= length;
      normals[i + 2] /= length;
    }
  }

  return normals;
}
