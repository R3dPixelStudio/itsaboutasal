import { Suspense, useMemo, memo, useEffect, useLayoutEffect, useRef } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader';
import { ScrollControls, Scroll, useScroll, useTexture } from '@react-three/drei';
import * as THREE from 'three';

// Hooks
import { useDeviceType } from './useDeviceType.js';
import { useBookStore } from './store';
import { collectAssetPaths } from '../assetCollector.js';

// Components
import Header from './Header.jsx';
import { LAMP_LAYOUTS, BG_LAYOUTS, BOOKSHELF_CAMERA_X } from './Configs.js';
import { CameraRig } from './CameraRig.jsx';
import ScrollHandler from './ScrollHandler.jsx';
import MyWorksFinal from './section2/MyWorksFinal.jsx';
import SvgDraw from './section1/SvgDraw.jsx';
import HtmlContent from './HtmlContent.jsx';
import { Lamp } from './section1/Lamp.jsx';


// --- BACKGROUND COMPONENT ---
const ConcreteBackground = memo(({ assetMap, device }) => {
  const bgConfig = BG_LAYOUTS[device] || BG_LAYOUTS.desktop; 
  const map = assetMap?.get(bgConfig?.map);
  const normalMap = assetMap?.get(bgConfig?.normalMap);
  const roughnessMap = assetMap?.get(bgConfig?.roughnessMap);

  const position = bgConfig?.position || [0, 0, -1.4];
  const scale = bgConfig?.scale || [20, 20, 1];

  if (!map) return null;

  return (
    <mesh position={position} scale={scale} receiveShadow>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial 
        map={map} normalMap={normalMap} roughnessMap={roughnessMap} 
        roughness={0.8} envMapIntensity={0.5} color="#ffffff" 
      />
    </mesh>
  );
});
ConcreteBackground.displayName = "ConcreteBackground";

function warmShelf({ gl, scene, camera, viewport }, intro, works) {
  const scrollGroup = works.parent;
  const { x } = camera.position;
  const { y } = scrollGroup.position;
  const wasIntroVisible = intro.visible;
  const wasShelfVisible = works.visible;

  try {
    scrollGroup.position.y = viewport.height;
    camera.position.x = BOOKSHELF_CAMERA_X;
    works.visible = true;
    // The shelf enters while the lamp is active and stays visible after it leaves.
    // Rendering both states prepares the actual glass pass as well as the shaders.
    gl.render(scene, camera);
    intro.visible = false;
    gl.render(scene, camera);
  } finally {
    scrollGroup.position.y = y;
    camera.position.x = x;
    intro.visible = wasIntroVisible;
    works.visible = wasShelfVisible;
    gl.render(scene, camera);
  }
}

function ScrollScenes({ assetMap, device }) {
  const intro = useRef();
  const works = useRef();
  const scroll = useScroll();
  const getScene = useThree((state) => state.get);
  const shelfWarmed = useRef(false);
  const setSceneReady = useBookStore((state) => state.setSceneReady);
  useLayoutEffect(() => {
    if (works.current && !shelfWarmed.current && !useBookStore.getState().isLoadedAndStarted) {
      warmShelf(getScene(), intro.current, works.current);
      shelfWarmed.current = true;
    }
    setSceneReady(true);
    return () => setSceneReady(false);
  }, [device, getScene, setSceneReady]);

  const boardLayouts = LAMP_LAYOUTS[device] || LAMP_LAYOUTS.desktop;

  useFrame(() => {
    intro.current.visible = scroll.offset < 0.25;
    if (works.current) works.current.visible = scroll.offset > 0.1 && scroll.offset < 0.59;
  });

  return (
    <Scroll>
      <group ref={intro}>
        <SvgDraw assetMap={assetMap} />
        <Lamp {...boardLayouts} assetMap={assetMap} />
      </group>
      {device !== 'mobile' && (
        <group ref={works} visible={false}>
          <MyWorksFinal assetMap={assetMap} />
        </group>
      )}
    </Scroll>
  );
}

const SceneContent = memo(({ assetMap, device }) => {
  return (
    <>
      <ScrollHandler />
      <CameraRig />
      <ConcreteBackground assetMap={assetMap} device={device} />

      <ScrollScenes assetMap={assetMap} device={device} />
      <Scroll html style={{ width: '100%', height: '100%' }}>
        <HtmlContent />
      </Scroll>
    </>
  );
});
SceneContent.displayName = "SceneContent";

// --- SCENE LOADER ---
const SceneLoader = memo(({ device }) => {
  const setDeviceType = useBookStore((state) => state.setDeviceType);
  useEffect(() => { setDeviceType(device); }, [device, setDeviceType]);

  const { texturePaths, svgPaths } = useMemo(() => collectAssetPaths(device), [device]);

  const textures = useTexture(texturePaths);
  const svgs = useLoader(SVGLoader, svgPaths);

  const assetMap = useMemo(() => {
    const map = new Map();
    const texArray = Array.isArray(textures) ? textures : [textures];
    const svgArray = Array.isArray(svgs) ? svgs : [svgs];
    texturePaths.forEach((path, i) => { if(texArray[i]) map.set(path, texArray[i]); });
    svgPaths.forEach((path, i) => { if(svgArray[i]) map.set(path, svgArray[i]); });
    return map;
  }, [texturePaths, textures, svgPaths, svgs]);

  return <SceneContent assetMap={assetMap} device={device} />;
});
SceneLoader.displayName = "SceneLoader";

// --- MAIN COMPONENT ---
export default function Home() {
  const isLoadedAndStarted = useBookStore((state) => state.isLoadedAndStarted);
  const device = useDeviceType();
  const isMobile = device === 'mobile';
  

  return (
    <>
      <Header />
      
      {/* We use "pointer-events-none" when not loaded to physically block scrolling.
          We use standard fixed inset-0 to prevent Safari's resize bug!
      */}
      <div className={`fixed inset-0 w-full h-full z-0 transition-colors duration-1000 ${isLoadedAndStarted ? 'bg-white pointer-events-auto' : 'bg-zinc-900 pointer-events-none'}`}
      style={{ height: '100dvh' }}>

        <Canvas
          flat 
          shadows={!isMobile} 
          dpr={isMobile ? [1, 1.25] : [1, 1.5]}
          camera={{ position: [0, 0, 5], fov: 50, far: 20, near: 0.1 }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
          onCreated={({ gl }) => { gl.transmissionResolutionScale = 0.8; }}
          frameloop="always"
        >
          <ambientLight intensity={1.2} />
          <directionalLight castShadow={!isMobile} position={[5, 2, 5]} intensity={1.2} shadow-bias={-0.0005} shadow-mapSize={[1024, 1024]} />
          
          <Suspense fallback={null}>

            <ScrollControls 
                pages={4} 
                damping={0.2} 
                enabled={true}
                
            >
              <SceneLoader device={device} />
            </ScrollControls>
          </Suspense>
        </Canvas>
      </div>
    </>
  );
}
