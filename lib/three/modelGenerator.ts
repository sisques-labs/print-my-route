import {
  GPSPoint,
  ModelGenerationOptions,
  DEFAULT_MODEL_OPTIONS,
  HexagonMeshData,
  RouteData,
  ProjectedPoint,
} from '@/types/model';
import {
  projectGPSPoints,
  calculateBounds,
  sampleGPSPoints,
  normalizePoints,
} from '../geo/coordinateUtils';
import {
  interpolateElevation,
  mapElevationToHexagons,
  filterHexagonsByProximity,
  normalizeElevation,
} from '../geo/elevationMapper';
import {
  generateHexagonalGrid,
  createHexagonPrism,
  calculateNormals,
  getHexagonVertices,
} from './hexagonGeometry';
import { generateRealisticTerrain, generateRealisticTerrainWithAPI } from './terrainGenerator';
import { generateHexagonalTerrain } from './hexagonalTerrainGenerator';

/**
 * Main function to generate 3D model from GPS data
 * This is the CORE of the entire system
 */
export async function generate3DModel(
  gpsPoints: GPSPoint[],
  options: Partial<ModelGenerationOptions> = {}
): Promise<HexagonMeshData> {
  // Merge with default options
  const opts: ModelGenerationOptions = {
    ...DEFAULT_MODEL_OPTIONS,
    ...options,
  };

  console.log('Starting 3D model generation with', gpsPoints.length, 'GPS points');

  // Step 1: Sample GPS points to reduce density (~100m intervals for terrain)
  console.log('Step 1: Sampling GPS points...');
  const sampledPoints = sampleGPSPoints(gpsPoints, 100);
  console.log('Sampled to', sampledPoints.length, 'points');

  // Step 1b: Denser sampling for route ridge (20m intervals for smooth route line)
  const routeSampledPoints = sampleGPSPoints(gpsPoints, 20);
  console.log('Route sampled to', routeSampledPoints.length, 'points');

  // Step 2: Project GPS coordinates to meters (UTM)
  console.log('Step 2: Projecting to UTM coordinates...');
  const projectedPoints = projectGPSPoints(sampledPoints);
  const routeProjectedPoints = projectGPSPoints(routeSampledPoints);

  // Step 3: Normalize points (center around origin)
  console.log('Step 3: Normalizing coordinates...');
  const normalizedPoints = normalizePoints(projectedPoints);
  const terrainBounds = calculateBounds(projectedPoints);
  const terrainCenterX = (terrainBounds.minX + terrainBounds.maxX) / 2;
  const terrainCenterY = (terrainBounds.minY + terrainBounds.maxY) / 2;
  const routeNormalizedPoints: ProjectedPoint[] = routeProjectedPoints.map(p => ({
    x: p.x - terrainCenterX,
    y: p.y - terrainCenterY,
    elevation: p.elevation,
  }));

  // Step 4: Calculate bounds
  console.log('Step 4: Calculating bounds...');
  const bounds = calculateBounds(normalizedPoints);
  console.log('Bounds:', bounds);

  // Step 5: Generate hexagonal terrain model with topographic data
  console.log('Step 5: Generating hexagonal topographic terrain...');
  const meshData = await generateHexagonalTerrain(
    sampledPoints,         // Original GPS points for elevation API requests
    normalizedPoints,      // Projected points for mesh generation
    {
      gridResolution: opts.hexagonRadius, // grid resolution in meters (50m = smooth terrain)
      maxPrintHeight: opts.maxPrintHeight,
      elevationScale: opts.elevationScale,
      basePlateThickness: opts.basePlateThickness,
      hexagonPadding: 1000, // 1km extra area around route for geographic context
    },
    routeNormalizedPoints  // Densely sampled route points for smooth ridge line
  );

  console.log('Model generation complete!');
  console.log('Total vertices:', meshData.vertices.length / 3);
  console.log('Total triangles:', meshData.indices.length / 3);

  return meshData;
}

/**
 * Builds the final 3D mesh from hexagon configurations
 */
/**
 * Creates a color gradient from low to high elevation
 * Low = blue/cyan, Mid = green/yellow, High = orange/red
 */
function elevationToColor(elevation: number, minElev: number, maxElev: number): [number, number, number] {
  // Normalize elevation to 0-1
  const normalized = maxElev > minElev ? (elevation - minElev) / (maxElev - minElev) : 0.5;

  // Color gradient stops
  if (normalized < 0.25) {
    // Blue to cyan
    const t = normalized / 0.25;
    return [0.1 * (1 - t) + 0.0 * t, 0.3 * (1 - t) + 0.6 * t, 0.8 * (1 - t) + 0.8 * t];
  } else if (normalized < 0.5) {
    // Cyan to green
    const t = (normalized - 0.25) / 0.25;
    return [0.0 * (1 - t) + 0.2 * t, 0.6 * (1 - t) + 0.8 * t, 0.8 * (1 - t) + 0.2 * t];
  } else if (normalized < 0.75) {
    // Green to yellow/orange
    const t = (normalized - 0.5) / 0.25;
    return [0.2 * (1 - t) + 1.0 * t, 0.8 * (1 - t) + 0.6 * t, 0.2 * (1 - t) + 0.0 * t];
  } else {
    // Yellow/orange to red
    const t = (normalized - 0.75) / 0.25;
    return [1.0, 0.6 * (1 - t) + 0.1 * t, 0.0];
  }
}

/**
 * Builds a CONTINUOUS hexagonal terrain surface (not individual prisms)
 * This creates a heightmap-style terrain with hexagonal tessellation
 */
function buildMeshFromHexagons(
  hexagons: any[],
  options: ModelGenerationOptions
): HexagonMeshData {
  if (hexagons.length === 0) {
    return { vertices: new Float32Array(), indices: new Uint32Array(), colors: new Float32Array() };
  }

  const allVertices: number[] = [];
  const allIndices: number[] = [];
  const allColors: number[] = [];

  // Find min and max elevation for color mapping
  let minElev = Infinity;
  let maxElev = -Infinity;
  for (const hex of hexagons) {
    minElev = Math.min(minElev, hex.elevation);
    maxElev = Math.max(maxElev, hex.elevation);
  }

  console.log('Building continuous terrain surface...');
  console.log('Elevation range:', minElev, 'to', maxElev);

  let vertexOffset = 0;
  const baseHeight = 0;

  // For each hexagon, create top face vertices at elevation height
  for (const hexagon of hexagons) {
    const hexVertices = getHexagonVertices(hexagon.center.x, hexagon.center.y, hexagon.radius);
    const color = elevationToColor(hexagon.elevation, minElev, maxElev);

    // Center vertex at hexagon center with elevation
    allVertices.push(hexagon.center.x, hexagon.center.y, hexagon.elevation);
    allColors.push(...color);

    // 6 outer vertices
    for (const v of hexVertices) {
      allVertices.push(v.x, v.y, hexagon.elevation);
      allColors.push(...color);
    }

    // Create triangles for top face (fan from center)
    const centerIdx = vertexOffset;
    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      allIndices.push(
        centerIdx,           // center
        centerIdx + 1 + i,   // current outer vertex
        centerIdx + 1 + next // next outer vertex
      );
    }

    // Create side walls (from elevated top to base)
    const baseVertexStart = allVertices.length / 3;

    // Add base vertices (same XY, Z=0)
    for (const v of hexVertices) {
      allVertices.push(v.x, v.y, baseHeight);
      allColors.push(0.2, 0.2, 0.2); // dark gray for sides
    }

    // Side wall triangles
    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      const topCurrent = centerIdx + 1 + i;
      const topNext = centerIdx + 1 + next;
      const bottomCurrent = baseVertexStart + i;
      const bottomNext = baseVertexStart + next;

      // Two triangles per side
      allIndices.push(topCurrent, bottomCurrent, topNext);
      allIndices.push(topNext, bottomCurrent, bottomNext);
    }

    vertexOffset = allVertices.length / 3;
  }

  // Add base plate if requested
  if (options.includeBasePlate) {
    // Find overall bounds
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;

    for (const hex of hexagons) {
      minX = Math.min(minX, hex.center.x - hex.radius);
      maxX = Math.max(maxX, hex.center.x + hex.radius);
      minY = Math.min(minY, hex.center.y - hex.radius);
      maxY = Math.max(maxY, hex.center.y + hex.radius);
    }

    const padding = hexagons[0].radius * 0.5;
    minX -= padding; maxX += padding;
    minY -= padding; maxY += padding;

    const baseZ = -options.basePlateThickness;
    const startIdx = vertexOffset;

    // Bottom rectangle vertices
    const baseVerts = [
      [minX, minY, baseZ], [maxX, minY, baseZ],
      [maxX, maxY, baseZ], [minX, maxY, baseZ],
      [minX, minY, 0], [maxX, minY, 0],
      [maxX, maxY, 0], [minX, maxY, 0],
    ];

    for (const v of baseVerts) {
      allVertices.push(...v);
      allColors.push(0.15, 0.15, 0.15); // darker gray for base
    }

    // Base indices (bottom face + sides)
    const baseIndices = [
      // Bottom
      0, 2, 1, 0, 3, 2,
      // Top
      4, 5, 6, 4, 6, 7,
      // Sides
      0, 1, 5, 0, 5, 4,
      1, 2, 6, 1, 6, 5,
      2, 3, 7, 2, 7, 6,
      3, 0, 4, 3, 4, 7,
    ];

    for (const idx of baseIndices) {
      allIndices.push(startIdx + idx);
    }
  }

  // Convert to typed arrays
  const vertices = new Float32Array(allVertices);
  const indices = new Uint32Array(allIndices);
  const colors = new Float32Array(allColors);

  // Calculate normals
  const normals = calculateNormals(vertices, indices);

  console.log('Terrain built:', vertices.length / 3, 'vertices,', indices.length / 3, 'triangles');

  return {
    vertices,
    indices,
    normals,
    colors,
  };
}

/**
 * Creates a base plate under the hexagons
 */
function createBasePlate(
  hexagons: any[],
  thickness: number
): {
  vertices: number[];
  indices: number[];
} {
  // For simplicity, we'll create a rectangular base plate
  // You could make this more sophisticated by creating a hexagonal outline

  if (hexagons.length === 0) {
    return { vertices: [], indices: [] };
  }

  // Find bounds of all hexagon centers
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const hex of hexagons) {
    minX = Math.min(minX, hex.center.x - hex.radius);
    maxX = Math.max(maxX, hex.center.x + hex.radius);
    minY = Math.min(minY, hex.center.y - hex.radius);
    maxY = Math.max(maxY, hex.center.y + hex.radius);
  }

  // Add padding
  const padding = hexagons[0].radius;
  minX -= padding;
  maxX += padding;
  minY -= padding;
  maxY += padding;

  // Create rectangular base
  const vertices = [
    // Bottom face (z = 0)
    minX, minY, 0,
    maxX, minY, 0,
    maxX, maxY, 0,
    minX, maxY, 0,
    // Top face (z = thickness)
    minX, minY, thickness,
    maxX, minY, thickness,
    maxX, maxY, thickness,
    minX, maxY, thickness,
  ];

  const indices = [
    // Bottom face (reversed for correct normal)
    0, 2, 1,
    0, 3, 2,
    // Top face
    4, 5, 6,
    4, 6, 7,
    // Side faces
    0, 1, 5, 0, 5, 4, // Front
    1, 2, 6, 1, 6, 5, // Right
    2, 3, 7, 2, 7, 6, // Back
    3, 0, 4, 3, 4, 7, // Left
  ];

  return { vertices, indices };
}

/**
 * Converts GPS streams from Strava to GPSPoint array
 */
export function parseStravaStreams(streams: any): GPSPoint[] {
  const { latlng, altitude, time, distance } = streams;

  if (!latlng || !latlng.data || !altitude || !altitude.data) {
    throw new Error('Missing required stream data (latlng or altitude)');
  }

  const points: GPSPoint[] = [];

  for (let i = 0; i < latlng.data.length; i++) {
    const [lat, lng] = latlng.data[i];
    const elevation = altitude.data[i];
    const timeValue = time?.data[i];
    const distanceValue = distance?.data[i];

    points.push({
      lat,
      lng,
      elevation,
      time: timeValue,
      distance: distanceValue,
    });
  }

  return points;
}
