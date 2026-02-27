import { GPSPoint, ProjectedPoint, ModelBounds } from '@/types/model';
import { interpolateElevation } from '../geo/elevationMapper';
import {
  fetchElevationOpenElevation,
  generateElevationGrid,
  ElevationPoint
} from '../geo/elevationApi';
import { projectGPSPoints } from '../geo/coordinateUtils';

export interface TerrainMeshData {
  vertices: Float32Array;
  indices: Uint32Array;
  normals?: Float32Array;
  colors?: Float32Array;
}

export interface TerrainOptions {
  gridResolution: number; // meters between grid points
  maxPrintHeight: number; // mm
  elevationScale: number; // exaggeration factor
  basePlateThickness: number; // mm
}

/**
 * Generates a realistic 3D terrain mesh with REAL topographic data
 * Fetches elevation for the entire area, not just the route
 */
export async function generateRealisticTerrainWithAPI(
  routeGPSPoints: GPSPoint[],
  routePoints: ProjectedPoint[],
  bounds: ModelBounds,
  options: TerrainOptions
): Promise<TerrainMeshData> {
  console.log('Generating realistic terrain with external elevation data...');

  // Step 1: Generate grid of lat/lng points for the entire area
  const latLngBounds = {
    minLat: Math.min(...routeGPSPoints.map((p) => p.lat)),
    maxLat: Math.max(...routeGPSPoints.map((p) => p.lat)),
    minLng: Math.min(...routeGPSPoints.map((p) => p.lng)),
    maxLng: Math.max(...routeGPSPoints.map((p) => p.lng)),
  };

  const elevationGridLatLng = generateElevationGrid(latLngBounds, options.gridResolution);

  console.log(`Fetching elevation data for ${elevationGridLatLng.length} points...`);

  // Step 2: Fetch real elevation data from API
  const elevationData = await fetchElevationOpenElevation(elevationGridLatLng);

  console.log('Elevation data fetched successfully');

  // Step 3: Project the elevation points to the same coordinate system
  const projectedElevationPoints = projectGPSPoints(
    elevationData.map((p) => ({
      lat: p.lat,
      lng: p.lng,
      elevation: p.elevation,
    }))
  );

  // Step 4: Create terrain grid in projected coordinates
  const { gridPoints, gridWidth, gridHeight } = createTerrainGridFromPoints(
    projectedElevationPoints,
    bounds,
    options.gridResolution
  );

  console.log(`Terrain grid: ${gridWidth} x ${gridHeight} = ${gridPoints.length} points`);

  // Step 5: Normalize elevations to print height
  const normalizedGrid = normalizeTerrainElevation(
    gridPoints,
    options.maxPrintHeight,
    options.elevationScale
  );

  // Step 6: Generate mesh geometry (triangulated surface)
  const mesh = triangulateTerrainSurface(
    normalizedGrid,
    gridWidth,
    gridHeight,
    options.basePlateThickness
  );

  // Step 7: Calculate vertex colors based on elevation
  const meshWithColors = addElevationColors(mesh, normalizedGrid);

  console.log('Realistic terrain generated:', mesh.vertices.length / 3, 'vertices');

  return meshWithColors;
}

/**
 * Generates a realistic 3D terrain mesh from GPS route data
 * Creates a heightmap-style terrain with the route visible on the surface
 * (Fallback method using only Strava data interpolation)
 */
export function generateRealisticTerrain(
  routePoints: ProjectedPoint[],
  bounds: ModelBounds,
  options: TerrainOptions
): TerrainMeshData {
  console.log('Generating realistic terrain mesh...');

  // Step 1: Create a regular grid covering the route area
  const { gridPoints, gridWidth, gridHeight } = createTerrainGrid(
    bounds,
    options.gridResolution
  );

  console.log(`Grid: ${gridWidth} x ${gridHeight} = ${gridPoints.length} points`);

  // Step 2: Interpolate elevation for each grid point
  const elevatedGrid = interpolateTerrainElevation(
    gridPoints,
    routePoints,
    options.gridResolution * 3 // interpolation radius
  );

  // Step 3: Normalize elevations to print height
  const normalizedGrid = normalizeTerrainElevation(
    elevatedGrid,
    options.maxPrintHeight,
    options.elevationScale
  );

  // Step 4: Generate mesh geometry (triangulated surface)
  const mesh = triangulateTerrainSurface(
    normalizedGrid,
    gridWidth,
    gridHeight,
    options.basePlateThickness
  );

  // Step 5: Calculate vertex colors based on elevation
  const meshWithColors = addElevationColors(mesh, normalizedGrid);

  console.log('Terrain generated:', mesh.vertices.length / 3, 'vertices');

  return meshWithColors;
}

/**
 * Creates terrain grid from pre-fetched elevation points
 */
function createTerrainGridFromPoints(
  elevationPoints: ProjectedPoint[],
  bounds: ModelBounds,
  resolution: number
): {
  gridPoints: Array<{ x: number; y: number; elevation: number }>;
  gridWidth: number;
  gridHeight: number;
} {
  // Add padding around the route
  const padding = resolution * 2;
  const minX = bounds.minX - padding;
  const maxX = bounds.maxX + padding;
  const minY = bounds.minY - padding;
  const maxY = bounds.maxY + padding;

  // Calculate grid dimensions
  const gridWidth = Math.ceil((maxX - minX) / resolution) + 1;
  const gridHeight = Math.ceil((maxY - minY) / resolution) + 1;

  const gridPoints: Array<{ x: number; y: number; elevation: number }> = [];

  // For each grid cell, find the nearest elevation point
  for (let row = 0; row < gridHeight; row++) {
    for (let col = 0; col < gridWidth; col++) {
      const x = minX + col * resolution;
      const y = minY + row * resolution;

      // Find nearest elevation point
      let nearestDist = Infinity;
      let nearestElev = 0;

      for (const point of elevationPoints) {
        const dist = Math.sqrt(
          Math.pow(point.x - x, 2) + Math.pow(point.y - y, 2)
        );
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestElev = point.elevation;
        }
      }

      gridPoints.push({ x, y, elevation: nearestElev });
    }
  }

  return { gridPoints, gridWidth, gridHeight };
}

/**
 * Creates a regular grid of points covering the bounds
 */
function createTerrainGrid(
  bounds: ModelBounds,
  resolution: number
): {
  gridPoints: Array<{ x: number; y: number; elevation: number }>;
  gridWidth: number;
  gridHeight: number;
} {
  const gridPoints: Array<{ x: number; y: number; elevation: number }> = [];

  // Add padding around the route
  const padding = resolution * 2;
  const minX = bounds.minX - padding;
  const maxX = bounds.maxX + padding;
  const minY = bounds.minY - padding;
  const maxY = bounds.maxY + padding;

  // Calculate grid dimensions
  const gridWidth = Math.ceil((maxX - minX) / resolution) + 1;
  const gridHeight = Math.ceil((maxY - minY) / resolution) + 1;

  // Generate grid points
  for (let row = 0; row < gridHeight; row++) {
    for (let col = 0; col < gridWidth; col++) {
      const x = minX + col * resolution;
      const y = minY + row * resolution;
      gridPoints.push({ x, y, elevation: 0 });
    }
  }

  return { gridPoints, gridWidth, gridHeight };
}

/**
 * Interpolates elevation for each grid point from route data
 */
function interpolateTerrainElevation(
  gridPoints: Array<{ x: number; y: number; elevation: number }>,
  routePoints: ProjectedPoint[],
  maxDistance: number
): Array<{ x: number; y: number; elevation: number }> {
  const minElevation = Math.min(...routePoints.map((p) => p.elevation));

  return gridPoints.map((point) => {
    const elevation = interpolateElevation(
      point.x,
      point.y,
      routePoints,
      maxDistance
    );

    return {
      ...point,
      elevation: elevation ?? minElevation, // use min elevation for distant points
    };
  });
}

/**
 * Normalizes elevation values to target print height
 */
function normalizeTerrainElevation(
  gridPoints: Array<{ x: number; y: number; elevation: number }>,
  targetMaxHeight: number,
  elevationScale: number
): Array<{ x: number; y: number; elevation: number }> {
  const elevations = gridPoints.map((p) => p.elevation);
  const minElev = Math.min(...elevations);
  const maxElev = Math.max(...elevations);
  const elevRange = maxElev - minElev;

  if (elevRange === 0) {
    return gridPoints.map((p) => ({ ...p, elevation: 0 }));
  }

  return gridPoints.map((point) => {
    const normalized = (point.elevation - minElev) / elevRange;
    const scaled = normalized * targetMaxHeight * elevationScale;
    return {
      ...point,
      elevation: scaled,
    };
  });
}

/**
 * Creates a triangulated mesh from the elevation grid
 */
function triangulateTerrainSurface(
  gridPoints: Array<{ x: number; y: number; elevation: number }>,
  gridWidth: number,
  gridHeight: number,
  basePlateThickness: number
): { vertices: Float32Array; indices: Uint32Array } {
  const vertices: number[] = [];
  const indices: number[] = [];

  // Create top surface vertices
  for (const point of gridPoints) {
    vertices.push(point.x, point.y, point.elevation);
  }

  // Create triangles for top surface (2 triangles per grid cell)
  for (let row = 0; row < gridHeight - 1; row++) {
    for (let col = 0; col < gridWidth - 1; col++) {
      const topLeft = row * gridWidth + col;
      const topRight = topLeft + 1;
      const bottomLeft = (row + 1) * gridWidth + col;
      const bottomRight = bottomLeft + 1;

      // First triangle
      indices.push(topLeft, bottomLeft, topRight);
      // Second triangle
      indices.push(topRight, bottomLeft, bottomRight);
    }
  }

  // Create bottom vertices (for base plate)
  const bottomVertexOffset = vertices.length / 3;
  for (const point of gridPoints) {
    vertices.push(point.x, point.y, -basePlateThickness);
  }

  // Create bottom surface triangles (reversed winding)
  for (let row = 0; row < gridHeight - 1; row++) {
    for (let col = 0; col < gridWidth - 1; col++) {
      const topLeft = bottomVertexOffset + row * gridWidth + col;
      const topRight = topLeft + 1;
      const bottomLeft = bottomVertexOffset + (row + 1) * gridWidth + col;
      const bottomRight = bottomLeft + 1;

      // Reversed winding for bottom face
      indices.push(topLeft, topRight, bottomLeft);
      indices.push(topRight, bottomRight, bottomLeft);
    }
  }

  // Create side walls
  // Left edge
  for (let row = 0; row < gridHeight - 1; row++) {
    const topCurrent = row * gridWidth;
    const topNext = (row + 1) * gridWidth;
    const bottomCurrent = bottomVertexOffset + topCurrent;
    const bottomNext = bottomVertexOffset + topNext;

    indices.push(topCurrent, bottomCurrent, topNext);
    indices.push(topNext, bottomCurrent, bottomNext);
  }

  // Right edge
  for (let row = 0; row < gridHeight - 1; row++) {
    const topCurrent = row * gridWidth + (gridWidth - 1);
    const topNext = (row + 1) * gridWidth + (gridWidth - 1);
    const bottomCurrent = bottomVertexOffset + topCurrent;
    const bottomNext = bottomVertexOffset + topNext;

    indices.push(topCurrent, topNext, bottomCurrent);
    indices.push(topNext, bottomNext, bottomCurrent);
  }

  // Front edge
  for (let col = 0; col < gridWidth - 1; col++) {
    const topCurrent = col;
    const topNext = col + 1;
    const bottomCurrent = bottomVertexOffset + topCurrent;
    const bottomNext = bottomVertexOffset + topNext;

    indices.push(topCurrent, topNext, bottomCurrent);
    indices.push(topNext, bottomNext, bottomCurrent);
  }

  // Back edge
  for (let col = 0; col < gridWidth - 1; col++) {
    const topCurrent = (gridHeight - 1) * gridWidth + col;
    const topNext = topCurrent + 1;
    const bottomCurrent = bottomVertexOffset + topCurrent;
    const bottomNext = bottomVertexOffset + topNext;

    indices.push(topCurrent, bottomCurrent, topNext);
    indices.push(topNext, bottomCurrent, bottomNext);
  }

  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
  };
}

/**
 * Adds elevation-based colors to vertices
 */
function addElevationColors(
  mesh: { vertices: Float32Array; indices: Uint32Array },
  gridPoints: Array<{ x: number; y: number; elevation: number }>
): TerrainMeshData {
  const colors: number[] = [];

  // Find min/max elevation for color mapping
  const elevations = gridPoints.map((p) => p.elevation);
  const minElev = Math.min(...elevations);
  const maxElev = Math.max(...elevations);

  // Color top surface vertices based on elevation
  for (const point of gridPoints) {
    const color = elevationToColor(point.elevation, minElev, maxElev);
    colors.push(...color);
  }

  // Color bottom vertices (dark gray)
  for (let i = 0; i < gridPoints.length; i++) {
    colors.push(0.2, 0.2, 0.2);
  }

  // Calculate normals
  const normals = calculateNormals(mesh.vertices, mesh.indices);

  return {
    ...mesh,
    colors: new Float32Array(colors),
    normals,
  };
}

/**
 * Maps elevation to color gradient
 */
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
 * Calculates vertex normals for the mesh
 */
function calculateNormals(
  vertices: Float32Array,
  indices: Uint32Array
): Float32Array {
  const normals = new Float32Array(vertices.length).fill(0);

  // Calculate face normals and accumulate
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

  // Normalize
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
