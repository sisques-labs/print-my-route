// Database Types (Prisma)
import { Profile, GeneratedModel } from '@prisma/client';

export type { Profile, GeneratedModel };

export interface ModelGeometry {
  vertices: number[];
  faces: number[];
  normals?: number[];
}

export interface ModelSettings {
  hexagonRadius: number;
  maxPrintHeight: number;
  basePlateThickness: number;
  elevationScale: number;
  routeThreshold: number;
}
