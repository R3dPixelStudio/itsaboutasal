import { useRef, useEffect } from 'react';
import gsap from 'gsap';

export default function BackgroundImage({ url, position = [0,0,0], scale = [1,1,1], assetMap, isHovered }) {
  const texture = assetMap.get(url);
  const meshRef = useRef();

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!isHovered && mesh.material.opacity === 0) {
      mesh.visible = false;
      return;
    }
    if (isHovered) mesh.visible = true;

    const fade = gsap.to(mesh.material, {
      opacity: isHovered ? 1 : 0,
      duration: 0.5,
      onComplete: () => { mesh.visible = isHovered; },
    });
    return () => fade.kill();
  }, [isHovered]);

  if (!texture) return null;

  return (
    <mesh
      ref={meshRef}
      visible={false}
      position={position}
      scale={scale}
      renderOrder={-1}
      raycast={() => null} // <--- MAGIC: The raycaster completely ignores this mesh!
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}
