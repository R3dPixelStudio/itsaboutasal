import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DotLottie } from '@lottiefiles/dotlottie-web';
import wasmUrl from '@lottiefiles/dotlottie-web/dist/dotlottie-player.wasm?url';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useBookStore } from '../store.js';

// Landmarks measured on frame zero of main-asal-walk at half composition size.
const CANVAS_SIZE = 540;
const REST_CENTER_X = 247;
const REST_TOP = 27;
const GROUND_Y = 442;

DotLottie.setWasmUrl(wasmUrl);

export default function PuppetLottie({ url, figureHeight, onReady }) {
  const player = useRef(null);
  const hovering = useRef(false);
  const [texture, setTexture] = useState(null);
  const isOnBoard = useBookStore((state) => state.currentSection === 0 && !state.exitMode);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;

    const animation = new DotLottie({
      canvas,
      src: url,
      loop: true,
      autoplay: false,
      useFrameInterpolation: false,
      renderConfig: { autoResize: false, devicePixelRatio: 1 },
    });
    player.current = animation;

    const updateTexture = () => { map.needsUpdate = true; };
    const showAfterFirstFrame = () => {
      animation.removeEventListener('render', showAfterFirstFrame);
      setTexture(map);
    };
    const pauseAfterLoop = () => {
      if (!hovering.current) animation.stop();
    };
    animation.addEventListener('render', updateTexture);
    animation.addEventListener('render', showAfterFirstFrame);
    animation.addEventListener('loop', pauseAfterLoop);

    return () => {
      player.current = null;
      hovering.current = false;
      animation.destroy();
      map.dispose();
      setTexture(null);
    };
  }, [url]);

  useLayoutEffect(() => {
    if (!texture) return;
    onReady(true);
    return () => onReady(false);
  }, [texture, onReady]);

  useEffect(() => {
    if (!isOnBoard) {
      hovering.current = false;
      player.current?.stop();
    }
  }, [isOnBoard]);

  if (!texture || !figureHeight) return null;

  const unitsPerPixel = figureHeight / (GROUND_Y - REST_TOP);
  const left = (CANVAS_SIZE / 2 - REST_CENTER_X) * unitsPerPixel;
  const bottom = -figureHeight / 2 + (GROUND_Y - CANVAS_SIZE / 2) * unitsPerPixel;
  const size = CANVAS_SIZE * unitsPerPixel;

  return (
    <group>
      <mesh position={[left, bottom, 0.002]} raycast={() => null}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={texture} transparent alphaTest={0.015} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh
        onPointerEnter={(event) => {
          if (!isOnBoard || event.pointerType === 'touch') return;
          hovering.current = true;
          player.current?.play();
        }}
        onPointerLeave={() => { hovering.current = false; }}
        onPointerDown={(event) => {
          if (isOnBoard && event.pointerType === 'touch') player.current?.play();
        }}
      >
        <planeGeometry args={[size * 0.56, figureHeight]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}
