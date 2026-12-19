import { useMemo, useState, useEffect, useRef, Suspense } from 'react';
import MeshlinePath from './MeshlinePath.jsx';
import { getSvgBounds } from './getSvgBounds.js';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';

export default function SvgToMeshline({
  svgData,
  isActive,
  onComplete,
  forceComplete = false,
  baseScaleFactor,
  customPivot,
  hoverAnimation,
  isPuppetPart = false,
  onPuppetHover,
  isGroupHovered = false, 
  disableHitArea = false,
}) {
  const scaleFactor = baseScaleFactor !== undefined ? baseScaleFactor : 0.006;
 
  const [completedPaths, setCompletedPaths] = useState(0);
  const [isDrawn, setIsDrawn] = useState(forceComplete);

  const animationTimeline = useRef();
  
  // a proxy object that GSAP can safely mutate without breaking three.js!
  const targetRotation = useRef(0);
  const proxyRotation = useRef({ z: 0 }); 
  const hasTriggeredGroupHover = useRef(false);

  const containerRef = useRef();
  const hitAreaRef = useRef();
  const drawingRef = useRef(); 
  const animationRef = useRef(); 

  const bounds = useMemo(() => getSvgBounds(svgData), [svgData]);
  const { cx, cy } = bounds;
  const paths = svgData?.paths ?? [];
  const width = bounds.width * scaleFactor;
  const height = bounds.height * scaleFactor;

  const pivotOffset = customPivot ? [(cx - customPivot.x) * scaleFactor, -(cy - customPivot.y) * scaleFactor, 0] : [0, 0, 0];

  // Grab contextSafe from GSAP so our click/hover events animate safely within Reacts lifecycle
  const { contextSafe } = useGSAP(() => {
    if (hoverAnimation === "earthOrbit") {
      const dummy = { t: 0 };
      
      const applyOrbitParams = (angle) => {
          if (!animationRef.current) return;
          
          animationRef.current.position.x = 0.9 * Math.cos(angle); 
          animationRef.current.position.y = 0.3 * Math.sin(angle); 
          animationRef.current.position.z = Math.sin(angle) * 0.1; 
          
          const depthScale = Math.sin(angle) * 0.3 + 0.7; 
          animationRef.current.scale.set(depthScale, depthScale, depthScale);

          const vx = -1.4 * Math.sin(angle);
          const vy = 0.3 * Math.cos(angle);
          animationRef.current.rotation.z = Math.atan2(vy, vx);
      };

      applyOrbitParams(dummy.t);

      animationTimeline.current = gsap.to(dummy, {
        t: dummy.t + 2 * Math.PI,
        duration: 3,
        ease: "none",
        repeat: -1,
        paused: true,
        onUpdate: () => applyOrbitParams(dummy.t)
      });
    } 
  }, { dependencies: [hoverAnimation] });

  // THE TURBINE PHYSICS -
  const triggerTurbineSpin = useMemo(() => contextSafe(() => {
    if (hoverAnimation === 'turbine' && animationRef.current) {
        targetRotation.current -= Math.PI * 2; // Always queue another full 360-degree spin
        
        // Calculate how far we are from the target. If they mash the button, this difference grows!
        const diff = Math.abs(targetRotation.current - proxyRotation.current.z);
        const spinsInQueue = Math.max(1, diff / (Math.PI * 2));

        // The more spins queued up, the faster the duration gets! (Max speed is 0.5s for the entire batch)
        const dynamicDuration = Math.max(0.5, 2.5 / spinsInQueue);

        // Tween the proxy, and forcibly update the Three.js matrix on every frame
        gsap.to(proxyRotation.current, {
            z: targetRotation.current,
            duration: dynamicDuration, 
            ease: "power2.out", 
            overwrite: "auto",
            onUpdate: () => {
                if (animationRef.current) {
                    animationRef.current.rotation.z = proxyRotation.current.z;
                }
            }
        });
    }
  }), [contextSafe, hoverAnimation]);

  // Keep group animations (Earth,...) synced, and automatically spin the turbine if the group is hovered
  useEffect(() => {
    if (!isDrawn) return;
    
    if (isGroupHovered) {
      if (animationTimeline.current && hoverAnimation !== 'turbine') {
         animationTimeline.current.play();
      }
      if (hoverAnimation === 'turbine' && !hasTriggeredGroupHover.current) {
         triggerTurbineSpin();
         hasTriggeredGroupHover.current = true;
      }
    } else {
      hasTriggeredGroupHover.current = false;
      if (animationTimeline.current && hoverAnimation !== 'turbine') {
         animationTimeline.current.pause();
      }
    }
  }, [isGroupHovered, isDrawn, hoverAnimation, triggerTurbineSpin]);

  useEffect(() => {
    if (forceComplete && !isDrawn) {
        setIsDrawn(true);
        setCompletedPaths(paths.length);
    }
  }, [forceComplete, isDrawn, paths.length]);
  
  useEffect(() => {
    if (isActive && !forceComplete && !isDrawn && paths.length > 0 && completedPaths >= paths.length) {
      setIsDrawn(true);
      if (onComplete) onComplete();
    }
  }, [completedPaths, isActive, paths.length, onComplete, forceComplete, isDrawn]);

  // Handle direct precise interactions on the SVG mesh itself
  const handlePointerEnter = () => {
    if (!isDrawn) return;
    if (isPuppetPart) onPuppetHover(true);
    triggerTurbineSpin(); 
  };

  const handlePointerLeave = () => {
    if (!isDrawn) return;
    if (isPuppetPart) onPuppetHover(false);
  };

  const handlePointerDown = () => {
    if (!isDrawn) return;
    triggerTurbineSpin();
  };

  if (!svgData) return null;

  return (
    <Suspense fallback={null}>
      <group ref={containerRef}>
        
        <group ref={drawingRef} position={pivotOffset}>
            <mesh 
                ref={hitAreaRef} 
                onPointerEnter={handlePointerEnter} 
                onPointerLeave={handlePointerLeave}
                onPointerDown={handlePointerDown} 
                raycast={disableHitArea ? () => null : undefined} 
            >
              <planeGeometry args={[width, height]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
            
            <group ref={animationRef}>
              {paths.map((path, index) => (
                <MeshlinePath
                  key={index}
                  path={path}
                  cx={cx}
                  cy={cy}
                  isActive={isActive}
                  forceComplete={forceComplete}
                  scaleFactor={scaleFactor}
                  onComplete={() => setCompletedPaths((prev) => prev + 1)}
                />
              ))}
            </group>
        </group>

      </group>
    </Suspense>
  );
}
