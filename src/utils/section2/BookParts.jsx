import { Plane, Box } from '@react-three/drei';
import * as THREE from 'three';

export const PAGE_WIDTH = 1.28;
export const PAGE_HEIGHT = 1.71;
const COVER_THICKNESS = 0.02;

export function Cover({ config, side, assetMap }) {
   const isFront = side === 'front';
   const artTexture = isFront ? assetMap.get(config.coverMap) : null;
   if (artTexture) artTexture.colorSpace = THREE.SRGBColorSpace;
   const glassColor = new THREE.Color(config.color).lerp(new THREE.Color("white"), 0.7);
   const groupPosition = isFront ? [PAGE_WIDTH / 2, 0, 0] : [0, 0, 0];

    return (
        <group position={groupPosition}>
            <Box args={[PAGE_WIDTH, PAGE_HEIGHT, COVER_THICKNESS]} >
                <meshPhysicalMaterial
                    color={glassColor}
                    transmission={isFront ? 1 : 0}
                    transparent={!isFront}
                    opacity={isFront ? 1 : 0.3}
                    roughness={isFront ? 0.035 : 0.22}
                    thickness={0}
                    ior={1.42}
                    clearcoat={0.75}
                    clearcoatRoughness={0.07}
                    depthWrite={false}
                />
            </Box>
            {side === 'front' && (
                <Plane args={[PAGE_WIDTH, PAGE_HEIGHT]} position-z={0.02}>
                    <meshBasicMaterial map={artTexture} transparent depthWrite={false} />
                </Plane>
            )}
        </group>
    );
}

export function Spine({ config, assetMap  }) {
    const spineTexture = assetMap.get(config.spineMap);
    if(spineTexture) spineTexture.colorSpace = THREE.SRGBColorSpace;
    return (
        <mesh>
            <boxGeometry args={config.spineSize} />
            <meshStandardMaterial map={spineTexture} metalness={0.1} roughness={0.5} />
        </mesh>
    );
};
