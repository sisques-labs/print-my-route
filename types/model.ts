// 3D Model Generation Types

export interface GPSPoint {
  lat: number;
  lng: number;
  elevation: number;
  time?: number;
  distance?: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  elevation: number;
}

export interface HexagonConfig {
  radius: number; // in meters
  center: { x: number; y: number };
  elevation: number;
}

export interface ModelGenerationOptions {
  hexagonRadius: number; // 200-500m
  maxPrintHeight: number; // 15mm default
  basePlateThickness: number; // 2mm default
  elevationScale: number; // 1.5 default (exaggeration)
  routeThreshold: number; // 500m default (max distance from route)
  smoothing?: boolean;
  includeBasePlate?: boolean;
}

export interface ModelBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minElevation: number;
  maxElevation: number;
}

export interface HexagonMeshData {
  vertices: Float32Array;
  indices: Uint32Array;
  normals?: Float32Array;
  colors?: Float32Array; // RGB colors per vertex (0-1)
  // Route ridge geometry (optional — rendered as a separate orange mesh)
  routeVertices?: Float32Array;
  routeIndices?: Uint32Array;
  routeColors?: Float32Array;
  // Building geometry from OSM (optional — rendered as a separate grey mesh)
  buildingVertices?: Float32Array;
  buildingIndices?: Uint32Array;
  buildingColors?: Float32Array;
}

export interface RouteData {
  gpsPoints: GPSPoint[];
  projectedPoints: ProjectedPoint[];
  bounds: ModelBounds;
  totalDistance: number;
  elevationGain: number;
}

export const DEFAULT_MODEL_OPTIONS: ModelGenerationOptions = {
  hexagonRadius: 50, // meters (FINE grid resolution for smooth terrain)
  maxPrintHeight: 15, // mm
  basePlateThickness: 2, // mm
  elevationScale: 3.0, // exaggeration for dramatic topographic relief
  routeThreshold: 1000, // meters (not used for hexagonal terrain)
  smoothing: true,
  includeBasePlate: true,
};
