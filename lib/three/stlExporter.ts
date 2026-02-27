/**
 * Exports mesh data to STL binary format
 */
export function exportToSTL(
  vertices: Float32Array | number[],
  indices: Uint32Array | number[],
  normals?: Float32Array | number[]
): ArrayBuffer {
  const verticesArray = vertices instanceof Float32Array ? vertices : new Float32Array(vertices);
  const indicesArray = indices instanceof Uint32Array ? indices : new Uint32Array(indices);

  const triangleCount = indicesArray.length / 3;

  // STL binary format:
  // 80 bytes - Header
  // 4 bytes  - Number of triangles
  // For each triangle:
  //   12 bytes - Normal vector (3 floats)
  //   12 bytes - Vertex 1 (3 floats)
  //   12 bytes - Vertex 2 (3 floats)
  //   12 bytes - Vertex 3 (3 floats)
  //   2 bytes  - Attribute byte count (unused)
  // Total per triangle: 50 bytes

  const bufferSize = 80 + 4 + triangleCount * 50;
  const buffer = new ArrayBuffer(bufferSize);
  const view = new DataView(buffer);

  // Write header (80 bytes)
  const header = 'Binary STL exported from Print My Route';
  for (let i = 0; i < 80; i++) {
    view.setUint8(i, i < header.length ? header.charCodeAt(i) : 0);
  }

  // Write triangle count
  view.setUint32(80, triangleCount, true); // little-endian

  let offset = 84;

  // Write triangles
  for (let i = 0; i < indicesArray.length; i += 3) {
    const i1 = indicesArray[i] * 3;
    const i2 = indicesArray[i + 1] * 3;
    const i3 = indicesArray[i + 2] * 3;

    // Get vertices
    const v1 = [verticesArray[i1], verticesArray[i1 + 1], verticesArray[i1 + 2]];
    const v2 = [verticesArray[i2], verticesArray[i2 + 1], verticesArray[i2 + 2]];
    const v3 = [verticesArray[i3], verticesArray[i3 + 1], verticesArray[i3 + 2]];

    // Calculate normal if not provided
    let normal: number[];
    if (normals) {
      const normalsArray = normals instanceof Float32Array ? normals : new Float32Array(normals);
      // Average the normals of the three vertices
      normal = [
        (normalsArray[i1] + normalsArray[i2] + normalsArray[i3]) / 3,
        (normalsArray[i1 + 1] + normalsArray[i2 + 1] + normalsArray[i3 + 1]) / 3,
        (normalsArray[i1 + 2] + normalsArray[i2 + 2] + normalsArray[i3 + 2]) / 3,
      ];
    } else {
      // Calculate face normal using cross product
      const e1 = [v2[0] - v1[0], v2[1] - v1[1], v2[2] - v1[2]];
      const e2 = [v3[0] - v1[0], v3[1] - v1[1], v3[2] - v1[2]];

      normal = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];

      // Normalize
      const length = Math.sqrt(
        normal[0] * normal[0] + normal[1] * normal[1] + normal[2] * normal[2]
      );
      if (length > 0) {
        normal[0] /= length;
        normal[1] /= length;
        normal[2] /= length;
      }
    }

    // Write normal
    view.setFloat32(offset, normal[0], true);
    view.setFloat32(offset + 4, normal[1], true);
    view.setFloat32(offset + 8, normal[2], true);
    offset += 12;

    // Write vertices
    for (const v of [v1, v2, v3]) {
      view.setFloat32(offset, v[0], true);
      view.setFloat32(offset + 4, v[1], true);
      view.setFloat32(offset + 8, v[2], true);
      offset += 12;
    }

    // Write attribute byte count (unused, always 0)
    view.setUint16(offset, 0, true);
    offset += 2;
  }

  return buffer;
}

/**
 * Creates a downloadable STL file blob
 */
export function createSTLBlob(
  vertices: Float32Array | number[],
  indices: Uint32Array | number[],
  normals?: Float32Array | number[]
): Blob {
  const buffer = exportToSTL(vertices, indices, normals);
  return new Blob([buffer], { type: 'application/sla' });
}

/**
 * Triggers a browser download of the STL file
 */
export function downloadSTL(
  vertices: Float32Array | number[],
  indices: Uint32Array | number[],
  filename: string,
  normals?: Float32Array | number[]
): void {
  const blob = createSTLBlob(vertices, indices, normals);
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.stl') ? filename : `${filename}.stl`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Clean up
  URL.revokeObjectURL(url);
}
