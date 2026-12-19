// src/utils/CameraRig.jsx
import { useThree } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useBookStore } from './store';
import { useShallow } from 'zustand/react/shallow';
import { BOOKSHELF_CAMERA_X } from './Configs.js';

export function CameraRig() {
  const { camera } = useThree();
  
  // 1. OPTIMIZATION: Select only what we need to avoid re-running logic unnecessarily
  const { currentSection, deviceType, exitMode } = useBookStore(
    useShallow((state) => ({
      currentSection: state.currentSection,
      deviceType: state.deviceType,
      exitMode: state.exitMode
    }))
  );

  useLayoutEffect(() => {
    // Mobile Check - Keep it simple
    if (deviceType === 'mobile') {
      const pan = gsap.to(camera.position, { x: 0, duration: 0.5, overwrite: true });
      return () => pan.kill();
    }

    let targetX = 0;

    // --- LOGIC TARGETS ---
    if (currentSection === 0 || currentSection === 3) {
      targetX = 0;
    } 
    else if (currentSection === 1) { // Section 2 (Bookshelf)
      // If we are exiting up or down, center the camera
      if (exitMode && (exitMode.includes('UP') || exitMode.includes('DOWN'))) {
        targetX = 0;
      } else {
        targetX = BOOKSHELF_CAMERA_X;
      }
    } 
    else if (currentSection === 2) { // Section 3 (Contact)
       if (exitMode === 'EXIT_SEC_3_UP') targetX = 0;
       else targetX = 0; // Pan Right for contact panel
    }

    // --- EXECUTE ANIMATION ---
    // overwrite: true is the key to fixing "Teleporting". 
    // It kills any active animation on camera.position and starts fresh from current spot.
    const pan = gsap.to(camera.position, {
      x: targetX,
      duration: 1.5, // Nice and slow cinematic pan
      ease: "power2.inOut",
      overwrite: true 
    });
    return () => pan.kill();

  }, [camera, currentSection, exitMode, deviceType]);

  return null;
}
