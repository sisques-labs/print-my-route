import { HexagonConfig, ModelBounds } from '@/types/model';

/**
 * Generates a hexagonal grid covering the given bounds
 */
export function generateHexagonalGrid(
  bounds: ModelBounds,
  hexagonRadius: number
): HexagonConfig[] {
  const hexagons: HexagonConfig[] = [];

  // Hexagon geometry constants
  // For a flat-topped hexagon (pointy on sides):
  const width = hexagonRadius * 2;
  const height = Math.sqrt(3) * hexagonRadius;

  // Horizontal and vertical spacing
  const horizontalSpacing = width * 0.75; // 3/4 of width
  const verticalSpacing = height;

  // Calculate grid dimensions with padding
  const padding = hexagonRadius * 2;
  const startX = bounds.minX - padding;
  const endX = bounds.maxX + padding;
  const startY = bounds.minY - padding;
  const endY = bounds.maxY + padding;

  // Generate grid
  let row = 0;
  for (let y = startY; y <= endY; y += verticalSpacing) {
    // Offset every other row for hexagonal packing
    const xOffset = row % 2 === 0 ? 0 : horizontalSpacing / 2;

    for (let x = startX + xOffset; x <= endX; x += horizontalSpacing) {
      hexagons.push({
        radius: hexagonRadius,
        center: { x, y },
        elevation: 0, // Will be set later by elevation mapping
      });
    }

    row++;
  }

  return hexagons;
}

/**
 * Generates vertices for a single hexagon (flat-topped orientation)
 * Returns 6 vertices arranged in a circle
 */
export function getHexagonVertices(
  centerX: number,
  centerY: number,
  radius: number
): Array<{ x: number; y: number }> {
  const vertices: Array<{ x: number; y: number }> = [];

  // Flat-topped hexagon: start at right vertex and go counter-clockwise
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i; // 60 degrees apart
    const x = centerX + radius * Math.cos(angle);
    const y = centerY + radius * Math.sin(angle);
    vertices.push({ x, y });
  }

  return vertices;
}

/**
 * Creates a 3D hexagonal prism mesh data
 * Returns vertices and indices for a hexagon with given height
 */
export function createHexagonPrism(
  centerX: number,
  centerY: number,
  radius: number,
  height: number,
  baseHeight: number = 0
): {
  vertices: number[];
  indices: number[];
} {
  const vertices: number[] = [];
  const indices: number[] = [];

  // Get hexagon vertices in XY plane
  const hexVertices = getHexagonVertices(centerX, centerY, radius);

  // Create bottom and top vertices
  // Bottom vertices (at baseHeight)
  for (const v of hexVertices) {
    vertices.push(v.x, v.y, baseHeight);
  }

  // Top vertices (at baseHeight + height)
  for (const v of hexVertices) {
    vertices.push(v.x, v.y, baseHeight + height);
  }

  // Create indices for triangles
  const numSides = 6;

  // Top face (fan triangulation from center)
  for (let i = 0; i < numSides; i++) {
    const next = (i + 1) % numSides;
    indices.push(
      numSides + i, // top vertex i
      numSides + next, // top vertex next
      numSides + (i === 0 ? 0 : 0) // center (using first vertex as reference)
    );
  }

  // Actually, let's use proper fan triangulation
  // For each face, we'll create triangles

  // Bottom face (reversed winding for downward normal)
  for (let i = 1; i < numSides - 1; i++) {
    indices.push(0, i + 1, i);
  }

  // Top face
  for (let i = 1; i < numSides - 1; i++) {
    indices.push(numSides, numSides + i, numSides + i + 1);
  }

  // Side faces (quads split into 2 triangles each)
  for (let i = 0; i < numSides; i++) {
    const next = (i + 1) % numSides;

    const bottomCurrent = i;
    const bottomNext = next;
    const topCurrent = numSides + i;
    const topNext = numSides + next;

    // First triangle of quad
    indices.push(bottomCurrent, topCurrent, bottomNext);

    // Second triangle of quad
    indices.push(bottomNext, topCurrent, topNext);
  }

  return { vertices, indices };
}

/**
 * Calculates normals for a mesh
 */
export function calculateNormals(
  vertices: Float32Array,
  indices: Uint32Array
): Float32Array {
  const normals = new Float32Array(vertices.length).fill(0);

  // Calculate face normals and accumulate to vertices
  for (let i = 0; i < indices.length; i += 3) {
    const i1 = indices[i] * 3;
    const i2 = indices[i + 1] * 3;
    const i3 = indices[i + 2] * 3;

    // Get triangle vertices
    const v1x = vertices[i1];
    const v1y = vertices[i1 + 1];
    const v1z = vertices[i1 + 2];

    const v2x = vertices[i2];
    const v2y = vertices[i2 + 1];
    const v2z = vertices[i2 + 2];

    const v3x = vertices[i3];
    const v3y = vertices[i3 + 1];
    const v3z = vertices[i3 + 2];

    // Calculate edges
    const e1x = v2x - v1x;
    const e1y = v2y - v1y;
    const e1z = v2z - v1z;

    const e2x = v3x - v1x;
    const e2y = v3y - v1y;
    const e2z = v3z - v1z;

    // Calculate normal (cross product)
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;

    // Accumulate to all three vertices
    normals[i1] += nx;
    normals[i1 + 1] += ny;
    normals[i1 + 2] += nz;

    normals[i2] += nx;
    normals[i2 + 1] += ny;
    normals[i2 + 2] += nz;

    normals[i3] += nx;
    normals[i3 + 1] += ny;
    normals[i3 + 2] += nz;
  }

  // Normalize all normals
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
