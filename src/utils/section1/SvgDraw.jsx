import { lazy, Suspense, useState, useRef, useMemo, useEffect } from 'react';
import { Plane, Html } from '@react-three/drei';
import { getSvgBounds } from './getSvgBounds.js';
import SvgToMeshline from "./loadSVG.jsx";
import BackgroundImage from './BackgroundImage.jsx';
import { 
  BOARD_LAYOUTS, 
  SVG_DRAW_BG_IMAGES, 
  SVG_DRAW_GROUPS, 
  SVG_DRAW_LAYOUTS,
} from '../Configs.js';
import { useBookStore } from '../store.js';

const PuppetLottie = lazy(() => import('./PuppetLottie.jsx'));

// --- Shared Group Component ---
function StandardGroup({ group, groupIndex, bgConfig, bgLayout, groupPartsLayout, assetMap, isStarted, activeGroup, activePart, handleSvgComplete, baseScaleFactor }) {
    const [isHovered, setIsHovered] = useState(false);
    // MAGIC GAME FIX: Track every single tap as an integer to send "Pulses" to the children!
    const [pulse, setPulse] = useState(0); 
    const timerRef = useRef(null);
    useEffect(() => () => clearTimeout(timerRef.current), []);

    const activate = (e) => {
        setIsHovered(true);
        
        if (e && (e.pointerType === 'touch' || e.type === 'click')) {
            // Button mashing registered! Send a new pulse!
            setPulse(prev => prev + 1); 
            
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setIsHovered(false), 3000);
        }
    };

    const deactivate = (e) => {
        if (e && e.pointerType === 'touch') return; 
        setIsHovered(false);
    };

    return (
        <group 
            onPointerEnter={activate} 
            onPointerLeave={deactivate} 
            onPointerDown={activate}
            onClick={activate} 
        > 
          {bgLayout && (
            <BackgroundImage 
              url={bgConfig.url} position={bgLayout.position} scale={bgLayout.scale}  
              assetMap={assetMap} isHovered={isHovered} 
            />
          )} 
          {group.parts.map((part, partIndex) => { 
             const layout = groupPartsLayout[partIndex] || { position: [0, 0, 0], scale: 1 }; 
             const { position, scale, pivot, hoverAnimation } = layout; 
             const customPivot = pivot ? { x: pivot[0], y: pivot[1] } : undefined; 
             const url = typeof part === 'string' ? part : part.url;
             const svgData = assetMap?.get(url);
             const isTurbineHandle = url.includes('Turbine main line');
             const isActive = isStarted && groupIndex === activeGroup && partIndex === activePart;
             const forceComplete = groupIndex < activeGroup || (groupIndex === activeGroup && partIndex < activePart);
             
             return (
              <group key={partIndex} position={position} scale={[scale, scale, scale]}>
                <SvgToMeshline 
                  svgData={svgData} isActive={isActive} forceComplete={forceComplete} 
                  onComplete={handleSvgComplete} baseScaleFactor={baseScaleFactor} 
                  customPivot={customPivot} hoverAnimation={hoverAnimation} 
                  isGroupHovered={isHovered} disableHitArea={isTurbineHandle}
                  pulse={pulse} // Pass the button-mashing pulse to the physics engine!
                />
              </group>
            ); 
          })}
        </group>
    );
}

export default function SvgDraw({ assetMap }) {
  const isStarted = useBookStore((state) => state.isLoadedAndStarted);
  const deviceType = useBookStore((state) => state.deviceType);
  const setPuppetReady = useBookStore((state) => state.setPuppetReady);
  const setPuppetDrawn = useBookStore((state) => state.setPuppetDrawn);
  const isPuppetReady = useBookStore((state) => state.isPuppetReady);  
  const isPuppetDrawn = useBookStore((state) => state.isPuppetDrawn); 

  const [activeGroup, setActiveGroup] = useState(0);
  const [activePart, setActivePart] = useState(0);
  const [hasTappedBoard, setHasTappedBoard] = useState(false);
  
  const layouts = useMemo(() => SVG_DRAW_LAYOUTS[deviceType], [deviceType]);
  const puppetGroup = SVG_DRAW_GROUPS.find((group) => group.isPuppet);
  const puppetSvg = assetMap?.get(puppetGroup.parts[0]);
  const puppetHeight = useMemo(() => getSvgBounds(puppetSvg).height, [puppetSvg]);
  const boardLayouts = useMemo(() => BOARD_LAYOUTS[deviceType], [deviceType]);

  const handleSvgComplete = () => {
    const currentGroup = SVG_DRAW_GROUPS[activeGroup];
    if (currentGroup.isPuppet && activePart === currentGroup.parts.length - 1) setPuppetDrawn(true);
    if (activePart < currentGroup.parts.length - 1) setActivePart(prev => prev + 1);
    else if (activeGroup < SVG_DRAW_GROUPS.length - 1) { setActiveGroup(prev => prev + 1); setActivePart(0); }
  };

  return (
    <>
      <group onPointerDown={() => setHasTappedBoard(true)}>
        <Plane scale={[boardLayouts.scale[0] * 1.02, boardLayouts.scale[1] * 1.01, 1]} position={[boardLayouts.position[0], boardLayouts.position[1] - 0.03, boardLayouts.position[2] - 0.01]}>
          <meshBasicMaterial color="#000000" transparent opacity={0.15} depthWrite={false} />
        </Plane>

        <Plane scale={boardLayouts.scale} position={boardLayouts.position} receiveShadow>
          <meshStandardMaterial color="white" roughness={0.5} />
        </Plane>

        {deviceType === 'mobile' && !hasTappedBoard && isStarted && (
           <Html position={[boardLayouts.position[0], boardLayouts.position[1] - 1.46, boardLayouts.position[2] + 0.05]} center transform scale={0.12}>
               <div className="bg-black/60 text-white px-6 py-3 rounded-full text-lg tracking-wide animate-pulse shadow-lg pointer-events-none select-none whitespace-nowrap">
                   Tap drawings to interact
               </div>
           </Html>
        )}
      </group>

      {SVG_DRAW_GROUPS.map((group, groupIndex) => {
        const groupLayoutConfig = layouts[groupIndex];
        if (!groupLayoutConfig) return null;
        const baseScaleFactor = groupLayoutConfig.baseScaleFactor;

        if (group.isPuppet) {
          const pos = groupLayoutConfig.position || [0, 0, 0];
          const scl = groupLayoutConfig.scale || 1;
          const isActive = isStarted && groupIndex === activeGroup;
          const forceComplete = groupIndex < activeGroup;

          return (
            <group key={groupIndex} position={pos} scale={[scl, scl, scl]}>
              {!isPuppetReady && (
                <SvgToMeshline 
                    svgData={puppetSvg} isActive={isActive} forceComplete={forceComplete}
                    onComplete={handleSvgComplete} baseScaleFactor={baseScaleFactor} 
                    isPuppetPart={true} onPuppetHover={() => {}} 
                />
              )}
              {isPuppetDrawn && group.lottieUrl && puppetHeight > 0 && (
                <Suspense fallback={null}>
                  <PuppetLottie
                    url={group.lottieUrl}
                    figureHeight={puppetHeight * baseScaleFactor}
                    onReady={setPuppetReady}
                  />
                </Suspense>
              )}
            </group>
          );
        }

        const bgConfig = SVG_DRAW_BG_IMAGES[groupIndex];
        const bgLayout = bgConfig ? bgConfig.layouts[deviceType] : null;
        const groupPartsLayout = groupLayoutConfig.parts || [];
        
        return (
            <StandardGroup 
                key={groupIndex} group={group} groupIndex={groupIndex}
                bgConfig={bgConfig} bgLayout={bgLayout} groupPartsLayout={groupPartsLayout}
                assetMap={assetMap} isStarted={isStarted} activeGroup={activeGroup}
                activePart={activePart} handleSvgComplete={handleSvgComplete} baseScaleFactor={baseScaleFactor}
            />
        );
      })}
    </>
  );
}
