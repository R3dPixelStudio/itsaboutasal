import { DoubleSide, MeshPhysicalMaterial, SRGBColorSpace } from 'three';

export function createFlyleafMaterial(lineArt) {
    if (lineArt && lineArt.colorSpace !== SRGBColorSpace) {
        lineArt.colorSpace = SRGBColorSpace;
        lineArt.needsUpdate = true;
    }

    return new MeshPhysicalMaterial({
        map: lineArt,
        color: 'white',
        transparent: true,
        opacity: lineArt ? 0.86 : 0.15,
        side: DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        roughness: 0.19,
        clearcoat: 0.55,
    });
}
