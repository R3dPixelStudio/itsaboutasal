import { useRef, useMemo, useEffect } from 'react';
import { MeshLineGeometry, MeshLineMaterial } from 'meshline';
import * as THREE from 'three';
import { useFrame, extend } from '@react-three/fiber';

extend({ MeshLineGeometry, MeshLineMaterial });

export default function MeshlinePath({
   path, cx, cy, isActive, onComplete, scaleFactor, 
   forceComplete = false, zOffset = 0.001
  }) {
  const meshRef = useRef();
  const progress = useRef(1);
  const hasCompleted = useRef(false);

  const points = useMemo(() => {
    if (!path) return [];
    const rawPoints = path.subPaths.flatMap((subPath) =>
      subPath.getPoints().map((p) => {
        const x = (p.x - cx) * scaleFactor;
        const y = -(p.y - cy) * scaleFactor;
        return new THREE.Vector3(x, y, zOffset);
      })
    );
    return rawPoints.reverse(); 
  }, [path, scaleFactor, zOffset, cx, cy]);

  const geometry = useMemo(() => {
    const geom = new MeshLineGeometry();
    if (points.length > 0) geom.setPoints(points.flatMap((p) => [p.x, p.y, p.z]));
    return geom;
  }, [points]);

  const material = useMemo(() => new MeshLineMaterial({
        color: 'black', lineWidth: 0.012, transparent: true,
        dashArray: 1, dashOffset: 0, dashRatio: 1, depthTest: false,
      }), []);

  useEffect(() => { return () => { geometry.dispose(); material.dispose(); }; }, [geometry, material]);

  useFrame((_, delta) => {
    if (!meshRef.current || hasCompleted.current || (!forceComplete && !isActive)) return;
    const mat = meshRef.current.material;
    const speed = 1.5; 

    if (forceComplete) {
       if (mat.dashRatio !== 0) mat.dashRatio = 0;
       hasCompleted.current = true;
       onComplete?.();
    } else {
      if (progress.current > 0) {
        progress.current -= speed * delta;
        mat.dashRatio = Math.max(0, progress.current);
      } else {
        hasCompleted.current = true;
        if (onComplete) onComplete();
      }
    }

  });

  if (points.length === 0) return null;

  return (
    <mesh 
      ref={meshRef} 
      // CRITICAL: Disables raycasting on thousands of lines to save 100+ FPS on low-end GPUs
      raycast={() => null} 
    >
      <primitive object={geometry} attach="geometry" />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
