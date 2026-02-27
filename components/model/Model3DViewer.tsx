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
}

function Model({ vertices, indices, normals, colors }: Model3DViewerProps) {
  const meshRef = useRef<THREE.Mesh>(null);

  // Create geometry from vertices and indices
  const geometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();

    // Set vertices
    geom.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(vertices), 3)
    );

    // Set indices
    geom.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));

    // Set colors if provided
    if (colors && colors.length > 0) {
      geom.setAttribute(
        'color',
        new THREE.BufferAttribute(new Float32Array(colors), 3)
      );
    }

    // Set normals if provided, otherwise compute them
    if (normals && normals.length > 0) {
      geom.setAttribute(
        'normal',
        new THREE.BufferAttribute(new Float32Array(normals), 3)
      );
    } else {
      geom.computeVertexNormals();
    }

    // Center the geometry
    geom.center();

    return geom;
  }, [vertices, indices, normals, colors]);

  // Auto-fit camera to model bounds
  const scale = useMemo(() => {
    if (!geometry) return 1;

    geometry.computeBoundingBox();
    const bbox = geometry.boundingBox;
    if (!bbox) return 1;

    const size = new THREE.Vector3();
    bbox.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z);

    // Scale to fit within a reasonable viewport (target size ~50 units)
    return maxDim > 0 ? 50 / maxDim : 1;
  }, [geometry]);

  return (
    <mesh ref={meshRef} geometry={geometry} scale={scale} castShadow receiveShadow>
      <meshStandardMaterial
        vertexColors={colors && colors.length > 0}
        roughness={0.5}
        metalness={0.2}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function Scene({ vertices, indices, normals, colors }: Model3DViewerProps) {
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
      <Model vertices={vertices} indices={indices} normals={normals} colors={colors} />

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
          <Scene vertices={vertices} indices={indices} normals={normals} colors={colors} />
        </Suspense>
      </Canvas>
      <Suspense fallback={<Loader />} />
    </div>
  );
}
