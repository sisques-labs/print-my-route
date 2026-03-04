'use client';

import { Suspense, useRef, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Environment, Grid } from '@react-three/drei';
import * as THREE from 'three';

interface Model3DViewerProps {
  vertices: number[];
  indices: number[];
  normals?: number[];
  colors?: number[];
  routeVertices?: number[];
  routeIndices?: number[];
  buildingVertices?: number[];
  buildingIndices?: number[];
  buildingColors?: number[];
}

function buildGeometry(
  vertices: number[],
  indices: number[],
  normals?: number[],
  colors?: number[]
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
  geom.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
  if (colors && colors.length > 0) {
    geom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
  }
  if (normals && normals.length > 0) {
    geom.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
  } else {
    geom.computeVertexNormals();
  }
  return geom;
}

function Model({
  vertices,
  indices,
  normals,
  colors,
  routeVertices,
  routeIndices,
  buildingVertices,
  buildingIndices,
  buildingColors,
}: Model3DViewerProps) {
  const terrainGeom = useMemo(
    () => buildGeometry(vertices, indices, normals, colors),
    [vertices, indices, normals, colors]
  );

  // Compute center and scale from terrain bounding box
  const { scale, center } = useMemo(() => {
    terrainGeom.computeBoundingBox();
    const bbox = terrainGeom.boundingBox!;
    const c = new THREE.Vector3();
    bbox.getCenter(c);
    const size = new THREE.Vector3();
    bbox.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);
    return { scale: maxDim > 0 ? 50 / maxDim : 1, center: c };
  }, [terrainGeom]);

  const routeGeom = useMemo(() => {
    if (!routeVertices || routeVertices.length === 0 || !routeIndices) return null;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(routeVertices), 3));
    geom.setIndex(new THREE.BufferAttribute(new Uint32Array(routeIndices), 1));
    geom.computeVertexNormals();
    return geom;
  }, [routeVertices, routeIndices]);

  const buildingGeom = useMemo(() => {
    if (!buildingVertices || buildingVertices.length === 0 || !buildingIndices) return null;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buildingVertices), 3));
    geom.setIndex(new THREE.BufferAttribute(new Uint32Array(buildingIndices), 1));
    if (buildingColors && buildingColors.length > 0) {
      geom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(buildingColors), 3));
    }
    geom.computeVertexNormals();
    return geom;
  }, [buildingVertices, buildingIndices, buildingColors]);

  const hasColors = !!(colors && colors.length > 0);

  return (
    // Outer group applies scale; inner group translates to center both meshes at origin
    <group scale={scale}>
      <group position={[-center.x, -center.y, -center.z]}>
        <mesh geometry={terrainGeom} castShadow receiveShadow>
          <meshStandardMaterial
            vertexColors={hasColors}
            roughness={0.5}
            metalness={0.2}
            side={THREE.DoubleSide}
          />
        </mesh>
        {routeGeom && (
          <mesh geometry={routeGeom} renderOrder={999}>
            <meshStandardMaterial color="#ff6600" roughness={0.3} depthTest={false} />
          </mesh>
        )}
        {buildingGeom && (
          <mesh geometry={buildingGeom} castShadow receiveShadow>
            <meshStandardMaterial
              vertexColors={!!(buildingColors && buildingColors.length > 0)}
              roughness={0.6}
              metalness={0.1}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}

function Scene({
  vertices,
  indices,
  normals,
  colors,
  routeVertices,
  routeIndices,
  buildingVertices,
  buildingIndices,
  buildingColors,
}: Model3DViewerProps) {
  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[10, 10, 5]}
        intensity={0.8}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />
      <directionalLight position={[-10, -10, -5]} intensity={0.4} />
      <directionalLight position={[0, 10, 0]} intensity={0.3} />

      {/* Model */}
      <Model
        vertices={vertices}
        indices={indices}
        normals={normals}
        colors={colors}
        routeVertices={routeVertices}
        routeIndices={routeIndices}
        buildingVertices={buildingVertices}
        buildingIndices={buildingIndices}
        buildingColors={buildingColors}
      />

      {/* Grid helper */}
      <Grid
        args={[100, 100]}
        cellSize={5}
        cellColor="#6f6f6f"
        sectionSize={10}
        sectionColor="#9d9d9d"
        fadeDistance={400}
        fadeStrength={1}
        infiniteGrid
      />

      {/* Environment */}
      <Environment preset="city" />

      {/* Camera controls */}
      <OrbitControls
        enableDamping
        dampingFactor={0.05}
        rotateSpeed={0.5}
        zoomSpeed={1.2}
        minDistance={20}
        maxDistance={200}
        autoRotate={false}
      />
    </>
  );
}

function Loader() {
  return (
    <div className="w-full h-full flex items-center justify-center bg-muted">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
        <p className="text-sm text-muted-foreground">Loading 3D model...</p>
      </div>
    </div>
  );
}

export default function Model3DViewer({
  vertices,
  indices,
  normals,
  colors,
  routeVertices,
  routeIndices,
  buildingVertices,
  buildingIndices,
  buildingColors,
}: Model3DViewerProps) {
  if (!vertices || !indices || vertices.length === 0 || indices.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-muted rounded-lg">
        <p className="text-sm text-muted-foreground">No model data to display</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full rounded-lg overflow-hidden bg-gradient-to-br from-slate-900 to-slate-800">
      <Canvas
        camera={{ position: [60, 60, 60], fov: 50 }}
        shadows
        gl={{ antialias: true, alpha: false }}
      >
        <Suspense fallback={null}>
          <Scene
            vertices={vertices}
            indices={indices}
            normals={normals}
            colors={colors}
            routeVertices={routeVertices}
            routeIndices={routeIndices}
            buildingVertices={buildingVertices}
            buildingIndices={buildingIndices}
            buildingColors={buildingColors}
          />
        </Suspense>
      </Canvas>
      <Suspense fallback={<Loader />} />
    </div>
  );
}
