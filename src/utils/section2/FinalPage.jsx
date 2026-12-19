import { forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import * as THREE from 'three';
import { PAGE_HEIGHT, PAGE_WIDTH } from './BookParts.jsx';

const PAGE_DEPTH = 0.003;
const STACK_STEP = 0.004;
const WIDTH_SEGMENTS = 28;
const HEIGHT_SEGMENTS = 8;
const STRIDE = WIDTH_SEGMENTS + 1;
const SAMPLES = STRIDE * (HEIGHT_SEGMENTS + 1);

const baseGeometry = new THREE.BoxGeometry(PAGE_WIDTH, PAGE_HEIGHT, PAGE_DEPTH, WIDTH_SEGMENTS, HEIGHT_SEGMENTS, 1);
baseGeometry.translate(PAGE_WIDTH / 2, 0, 0);

const basePositions = baseGeometry.attributes.position;
const sampleIndices = new Uint16Array(basePositions.count);
const paperColors = new Float32Array(basePositions.count * 3);
for (let i = 0; i < basePositions.count; i++) {
    const u = THREE.MathUtils.clamp(basePositions.getX(i) / PAGE_WIDTH, 0, 1);
    const v = THREE.MathUtils.clamp(basePositions.getY(i) / PAGE_HEIGHT + 0.5, 0, 1);
    sampleIndices[i] = Math.round(v * HEIGHT_SEGMENTS) * STRIDE + Math.round(u * WIDTH_SEGMENTS);
    const gutterShade = 1 - 0.25 * Math.exp(-12 * u);
    paperColors.set([gutterShade, gutterShade, gutterShade], i * 3);
}
baseGeometry.setAttribute('color', new THREE.BufferAttribute(paperColors, 3));

function makeGeometry(isFlyleaf) {
    const geometry = baseGeometry.clone();
    const uv = geometry.attributes.uv;
    const faces = geometry.groups.slice(4);
    if (isFlyleaf) {
        // A single transparent surface shows the same drawing through either side of the glass.
        geometry.clearGroups();
        geometry.setDrawRange(faces[0].start, faces[0].count);
        return geometry;
    }
    for (let side = 0; side < faces.length; side++) {
        const { start, count } = faces[side];
        const vertices = new Set();
        for (let i = start; i < start + count; i++) vertices.add(geometry.index.getX(i));
        // Each JPG is one sheet: left half on its front, right half on its reverse.
        for (const i of vertices) uv.setX(i, (uv.getX(i) + side) / 2);
    }
    geometry.clearGroups();
    geometry.addGroup(0, faces[0].start, 0);
    geometry.addGroup(faces[0].start, faces[0].count + faces[1].count, 1);
    return geometry;
}

function makeSurface() {
    return {
        x: new Float32Array(SAMPLES),
        z: new Float32Array(SAMPLES),
        normalX: new Float32Array(SAMPLES),
        normalZ: new Float32Array(SAMPLES),
    };
}

function shapeSheet(geometry, surface, turn, openness) {
    const { x, z, normalX, normalZ } = surface;
    const { lerp, smoothstep } = THREE.MathUtils;
    const lift = turn > 0 && turn < 1 ? Math.sin(Math.PI * turn) : 0;
    const rotation = -Math.PI * turn;
    const step = PAGE_WIDTH / WIDTH_SEGMENTS;

    // Integrating the tangent keeps the page width constant as its curl travels.
    for (let row = 0; row <= HEIGHT_SEGMENTS; row++) {
        const diagonal = 2 * row / HEIGHT_SEGMENTS - 1;
        let previousX = 1;
        let previousZ = 0;
        let px = 0;
        let pz = 0;
        for (let column = 0; column <= WIDTH_SEGMENTS; column++) {
            const u = column / WIDTH_SEGMENTS;
            const restingCurve = -0.64 * Math.exp(-4.2 * u) + 0.18 * smoothstep(u, 0.32, 1);
            const wave = smoothstep(u + lift * diagonal * 0.15, 0.03, 0.96);
            const turnCurve = lift * (lerp(-0.33, 1.02, wave) + diagonal * u * 0.18);
            const angle = rotation + openness * (1 - 2 * turn) * (1 - 0.7 * lift) * restingCurve + turnCurve;

            const tx = Math.cos(angle);
            const tz = -Math.sin(angle);
            const index = row * STRIDE + column;
            if (column > 0) {
                px += step * (previousX + tx) * 0.5;
                pz += step * (previousZ + tz) * 0.5;
            }
            x[index] = px;
            z[index] = pz;
            normalX[index] = -tz;
            normalZ[index] = tx;
            previousX = tx;
            previousZ = tz;
        }
    }

    const positions = geometry.attributes.position;
    for (let vertex = 0; vertex < positions.count; vertex++) {
        const sample = sampleIndices[vertex];
        const thickness = basePositions.getZ(vertex) * Math.min(1, sample % STRIDE);
        positions.setXYZ(vertex, x[sample] + thickness * normalX[sample], basePositions.getY(vertex), z[sample] + thickness * normalZ[sample]);
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
}

function makePageGeometries(isFlyleaf) {
    const closed = makeGeometry(isFlyleaf);
    const right = closed.clone();
    const left = closed.clone();
    const surface = makeSurface();
    shapeSheet(right, surface, 0, 1);
    shapeSheet(left, surface, 1, 1);
    return { closed, right, left };
}

const paper = makePageGeometries(false);
const flyleaf = makePageGeometries(true);

function paperMaterial(texture) {
    return new THREE.MeshStandardMaterial({
        color: texture ? '#ffffff' : '#f3eee4',
        map: texture,
        vertexColors: true,
        roughness: 0.94,
    });
}

function Leaf({ index, pose, texture, glass }) {
    const geometries = glass ? flyleaf : paper;
    const mesh = useMemo(() => {
        const materials = glass ?? [
            new THREE.MeshStandardMaterial({ color: '#cabfae', roughness: 0.93 }),
            paperMaterial(texture),
        ];
        const leaf = new THREE.Mesh(geometries.closed, materials);
        leaf.name = glass ? 'Glass flyleaf' : `Paper leaf ${index}`;
        leaf.frustumCulled = false;
        leaf.raycast = () => null;
        return leaf;
    }, [glass, index, geometries, texture]);

    useLayoutEffect(() => {
        let movingGeometry;
        let surface;
        let lastTurn;
        let lastOpenness;
        pose.apply = (openness, spread, visible) => {
            mesh.visible = visible;
            if (!visible) return;
            const { turn } = pose;
            const rightDepth = -Math.max(0, index - spread) * STACK_STEP;
            const leftDepth = -Math.max(0, spread - 1 - index) * STACK_STEP;
            const lift = turn > 0 && turn < 1 ? Math.sin(Math.PI * turn) * 0.04 : 0;
            mesh.position.z = THREE.MathUtils.lerp(rightDepth, leftDepth, turn) + lift + (glass ? 0.003 : 0);

            if (turn === lastTurn && openness === lastOpenness) return;
            lastTurn = turn;
            lastOpenness = openness;
            if (turn === 0 && openness === 0) {
                mesh.geometry = geometries.closed;
            } else if (openness === 1 && (turn === 0 || turn === 1)) {
                mesh.geometry = turn === 0 ? geometries.right : geometries.left;
            } else {
                if (!movingGeometry) {
                    movingGeometry = geometries.closed.clone();
                    movingGeometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
                    surface = makeSurface();
                }
                shapeSheet(movingGeometry, surface, turn, openness);
                mesh.geometry = movingGeometry;
            }
        };

        return () => {
            pose.apply = null;
            movingGeometry?.dispose();
            if (Array.isArray(mesh.material)) mesh.material.forEach((material) => material.dispose());
        };
    }, [geometries, index, mesh, pose, glass]);

    return <primitive object={mesh} />;
}

const Pages = forwardRef(function Pages({
    currentPage, pageMaps, pageCount, firstSpread, flyleafMaterial, isClosing, onFlipBackComplete,
}, ref) {
    const poses = useMemo(
        () => Array.from({ length: pageCount + 1 }, () => ({ turn: 0, apply: null })),
        [pageCount],
    );
    const coverTurn = useRef(0);

    const syncLeaves = useCallback(() => {
        const openness = THREE.MathUtils.smoothstep(coverTurn.current, 0.3, 0.95);
        // Turning the glass leaves the first printed sheet in place.
        const spread = Math.max(1, poses.reduce((total, pose) => total + pose.turn, 0));
        const rightPage = poses.findIndex(({ turn }, index) => index > 0 && turn === 0);
        let leftPage = -1;
        for (let index = poses.length - 1; index > 0; index--) {
            if (poses[index].turn === 1) {
                leftPage = index;
                break;
            }
        }
        poses.forEach((pose, index) => {
            const moving = pose.turn > 0 && pose.turn < 1;
            const visible = index === 0 || index === rightPage || index === leftPage || moving;
            pose.apply?.(openness, spread, visible);
        });
    }, [poses]);

    useImperativeHandle(ref, () => ({
        setCoverTurn(value) {
            if (coverTurn.current === value) return;
            coverTurn.current = value;
            syncLeaves();
        },
    }), [syncLeaves]);

    useLayoutEffect(syncLeaves, [syncLeaves, pageMaps]);

    useLayoutEffect(() => {
        syncLeaves();
        const opening = [];
        const returning = [];
        poses.forEach((pose, index) => {
            const target = Number(index < currentPage);
            if (pose.turn === target) return;
            if (target === 1) opening.push(pose);
            else returning.unshift(pose);
        });

        if (!opening.length && !returning.length) {
            if (isClosing) onFlipBackComplete();
            return;
        }

        const timeline = gsap.timeline({ onUpdate: syncLeaves, onComplete: isClosing ? onFlipBackComplete : undefined });
        const addTurns = (leaves, target) => {
            leaves.forEach((pose, index) => {
                timeline.to(pose, {
                    turn: target,
                    duration: (isClosing ? 0.59 : 0.9) * Math.max(0.38, Math.abs(pose.turn - target)),
                    ease: 'power1.inOut',
                }, index * (isClosing ? 0.12 : 0.16));
            });
        };
        addTurns(opening, 1);
        addTurns(returning, 0);

        return () => timeline.kill();
    }, [currentPage, poses, isClosing, onFlipBackComplete, syncLeaves]);

    return (
        <>
            <mesh position={[PAGE_WIDTH / 2, 0, -0.04]}>
                <boxGeometry args={[PAGE_WIDTH, PAGE_HEIGHT, 0.04]} />
                <meshStandardMaterial color="#dedbd3" roughness={0.93} />
            </mesh>
            <Leaf index={0} pose={poses[0]} glass={flyleafMaterial} />
            {poses.slice(1, pageMaps ? undefined : 2).map((pose, index) => (
                <Leaf
                    key={index + 1}
                    index={index + 1}
                    pose={pose}
                    texture={index === 0 ? firstSpread : pageMaps[index]}
                />
            ))}
        </>
    );
});

export default Pages;
