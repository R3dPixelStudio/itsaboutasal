import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import { useShallow } from 'zustand/react/shallow';
import gsap from 'gsap';
import { MathUtils, SRGBColorSpace } from 'three';
import Pages from './FinalPage.jsx';
import { createFlyleafMaterial } from './createFlyleafMaterial.js';
import { Cover, PAGE_HEIGHT, PAGE_WIDTH, Spine } from './BookParts.jsx';
import { BOOKSHELF_CAMERA_X } from '../Configs.js';
import { useBookStore } from '../store.js';
import { useBookPageTextures } from './useBookPageTextures.js';

const READING_DEPTH = 1.8;
const MAX_READING_SCALE = 1.2;
// Include the height of the resting paper above the binding in the framing calculation.
const PAPER_DEPTH_MARGIN = 0.25;

function cubic(start, firstControl, lastControl, end, t) {
    const rest = 1 - t;
    return rest ** 3 * start + 3 * rest ** 2 * t * firstControl + 3 * rest * t ** 2 * lastControl + t ** 3 * end;
}

export default function Book({ config, assetMap, shelfLayout }) {
    const group = useRef();
    const frontCover = useRef();
    const sheets = useRef();
    const spine = useRef();
    const flight = useRef({ progress: 0 });
    const readingPose = useRef(null);
    const [flightFinished, setFlightFinished] = useState(false);

    const { camera, size, viewportHeight } = useThree(useShallow((state) => ({
        camera: state.camera,
        size: state.size,
        viewportHeight: state.viewport.height,
    })));
    const [phase, currentPage] = useBookStore(useShallow((state) => (
        state.selectedBookId === config.id ? [state.bookState, state.currentPage] : ['SHELF', 0]
    )));
    const isSelected = phase !== 'SHELF';
    const firstSpread = assetMap.get(config.pages[0]?.pageMap);
    if (firstSpread && firstSpread.colorSpace !== SRGBColorSpace) {
        firstSpread.colorSpace = SRGBColorSpace;
        firstSpread.needsUpdate = true;
    }
    const lineArt = assetMap.get(config.firstPageMap);
    const flyleafMaterial = useMemo(() => createFlyleafMaterial(lineArt), [lineArt]);
    useEffect(() => () => flyleafMaterial.dispose(), [flyleafMaterial]);
    const pageMaps = useBookPageTextures(config.pages, isSelected, firstSpread);
    const [shelfX, shelfY, shelfZ] = config.position;
    const [shelfRX, shelfRY, shelfRZ] = config.rotation;
    const { pullZ } = config.motion;
    const frontOffset = config.coverOffset.front;
    const backOffset = config.coverOffset.back;
    const pageAnchor = useMemo(() => [frontOffset[0], 0, 0.037], [frontOffset]);

    const applyFlight = useCallback(() => {
        const { progress } = flight.current;
        const target = readingPose.current;
        const tilt = Math.sin(Math.PI * progress);
        group.current.position.set(
            cubic(shelfX, shelfX, target.x, target.x, progress),
            cubic(shelfY, shelfY + 0.06, target.y + 0.2, target.y, progress),
            cubic(shelfZ, shelfZ + 1.8 * pullZ, target.z + 0.08, target.z, progress),
        );
        group.current.rotation.set(
            MathUtils.lerp(shelfRX, 0, progress) - tilt * 0.09,
            MathUtils.lerp(shelfRY, 0, MathUtils.smoothstep(progress, 0.08, 0.94)),
            MathUtils.lerp(shelfRZ, 0, progress) + tilt * 0.045,
        );
        group.current.scale.setScalar(MathUtils.lerp(1, target.scale, progress));
        sheets.current?.setCoverTurn(MathUtils.clamp(-frontCover.current.rotation.y / Math.PI, 0, 1));
    }, [shelfX, shelfY, shelfZ, shelfRX, shelfRY, shelfRZ, pullZ]);

    useLayoutEffect(() => {
        const [groupX, groupY, groupZ] = shelfLayout.position;
        const halfHeight = (camera.position.z - READING_DEPTH - PAPER_DEPTH_MARGIN) / camera.projectionMatrix.elements[5];
        const halfWidth = halfHeight * size.width / Math.max(1, size.height);
        // The HTML sidebar occupies the left third, and navigation sits above and below the spread.
        const left = size.width / 3 + 32;
        const right = size.width - 32;
        const top = Math.min(164, size.height * 0.34);
        const bottom = size.height - Math.min(96, size.height * 0.22);
        const worldWidth = 2 * halfWidth * (right - left) / Math.max(1, size.width);
        const worldHeight = 2 * halfHeight * (bottom - top) / Math.max(1, size.height);
        const scale = Math.max(0.1, Math.min(worldWidth / (2 * PAGE_WIDTH), worldHeight / PAGE_HEIGHT, MAX_READING_SCALE));
        const centerX = BOOKSHELF_CAMERA_X + halfWidth * ((left + right) / Math.max(1, size.width) - 1);
        const centerY = halfHeight * (1 - (top + bottom) / Math.max(1, size.height));

        readingPose.current = {
            x: (centerX - groupX) / shelfLayout.scale - frontOffset[0],
            y: (centerY - groupY - viewportHeight) / shelfLayout.scale,
            z: (READING_DEPTH - groupZ) / shelfLayout.scale,
            scale: scale / shelfLayout.scale,
        };
        applyFlight();
    }, [applyFlight, camera, size, shelfLayout, viewportHeight, frontOffset]);

    useLayoutEffect(() => {
        if (phase === 'SHELF') {
            flight.current.progress = 0;
            frontCover.current.rotation.y = 0;
            frontCover.current.position.z = frontOffset[2];
            spine.current.rotation.y = Math.PI / 2;
            applyFlight();
            return;
        }

        if (phase !== 'OPENING' && phase !== 'CLOSING') return;

        const opening = phase === 'OPENING';
        const cover = frontCover.current;
        const spineRotation = spine.current.rotation;
        const timeline = gsap.timeline({
            onUpdate: applyFlight,
            onComplete: () => {
                if (opening) setFlightFinished(true);
                else if (useBookStore.getState().selectedBookId === config.id) {
                    useBookStore.getState().resetBookSelection();
                }
            },
        });

        if (opening) {
            setFlightFinished(false);
            timeline.to(flight.current, { progress: 1, duration: 1.02, ease: 'power2.inOut' });
            timeline.to(cover.rotation, { y: -Math.PI, duration: 0.79, ease: 'sine.inOut' });
            timeline.to(cover.position, { z: -0.035, duration: 0.79, ease: 'sine.inOut' }, '<');
            timeline.to(spineRotation, { y: 0, duration: 0.66, ease: 'sine.inOut' }, '<');
        } else {
            timeline.to(cover.rotation, { y: 0, duration: 0.64, ease: 'sine.inOut' });
            timeline.to(cover.position, { z: frontOffset[2], duration: 0.64, ease: 'sine.inOut' }, '<');
            timeline.to(spineRotation, { y: Math.PI / 2, duration: 0.55, ease: 'sine.inOut' }, '<');
            timeline.to(flight.current, { progress: 0, duration: 0.95, ease: 'power2.inOut' });
        }

        return () => timeline.kill();
    }, [phase, applyFlight, config.id, frontOffset]);

    useEffect(() => {
        const store = useBookStore.getState();
        if (phase === 'OPENING' && flightFinished && pageMaps && store.selectedBookId === config.id) {
            store.setBookInteractive();
        }
    }, [phase, flightFinished, pageMaps, config.id]);

    const finishPagesClosing = useCallback(() => {
        const store = useBookStore.getState();
        if (store.selectedBookId === config.id && store.bookState === 'PAGES_CLOSING') {
            store.setBookStateToClosing();
        }
    }, [config.id]);

    const select = (event) => {
        event.stopPropagation();
        const store = useBookStore.getState();
        if (store.bookState === 'SHELF') store.selectBook(config.id, config.pages.length);
    };

    return (
        <group ref={group} onClick={select}>
            <group position={backOffset}>
                <Cover config={config} side="back" assetMap={assetMap} />
            </group>
            <group ref={frontCover} position={frontOffset}>
                <Cover config={config} side="front" assetMap={assetMap} />
            </group>
            <group ref={spine} position={[frontOffset[0], 0, 0]}>
                <Spine config={config} assetMap={assetMap} />
            </group>
            <group position={pageAnchor}>
                <Pages
                    ref={sheets}
                    currentPage={currentPage}
                    pageMaps={pageMaps}
                    pageCount={config.pages.length}
                    firstSpread={firstSpread}
                    flyleafMaterial={flyleafMaterial}
                    isClosing={phase === 'PAGES_CLOSING'}
                    onFlipBackComplete={finishPagesClosing}
                />
            </group>
        </group>
    );
}
