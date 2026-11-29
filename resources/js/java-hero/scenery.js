// Countryside for a zoomed-in province: winding roads between the places, clumps of round
// trees and a few little houses along the roads. Everything is measured in screen pixels
// (`perPixel` world units each), so it looks the same in tiny Jakarta and in wide East Java.
import * as THREE from 'three';
import { SPOTS as LIFE } from './life.js';
import { GROUND, onLand, onVolcano, toLocal } from './world.js';

/** The rhino's patch of land stays open, so it isn't lost among the trees. */
const MEADOWS = LIFE.filter((spot) => spot.kind === 'rhino').map((spot) => toLocal(spot.lng, spot.lat));

/** Small seeded random, so a province always gets the same countryside. */
function random(seed) {
    let a = seed >>> 0;

    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
        h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    }

    return h >>> 0;
}

/** Shortest set of links joining all spots (Prim's minimum spanning tree). */
function spanningTree(spots) {
    const edges = [];
    const joined = new Set([0]);
    while (joined.size < spots.length) {
        let best = null;
        joined.forEach((i) => spots.forEach((spot, j) => {
            if (joined.has(j)) {
                return;
            }
            const length = spots[i].distanceTo(spot);
            if (!best || length < best.length) {
                best = { from: i, to: j, length };
            }
        }));
        joined.add(best.to);
        edges.push(best);
    }

    return edges;
}

/** A gently curved road from a to b, as points on the ground; null when it would cross the sea. */
function roadPath(a, b, rand) {
    const middle = a.clone().lerp(b, 0.5);
    const side = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).multiplyScalar((rand() - 0.5) * 0.5);
    const curve = new THREE.QuadraticBezierCurve3(a, middle.add(side), b);
    const points = curve.getPoints(24);

    return points.every((point) => onLand(point)) ? points : null;
}

/** A flat ribbon along the points, `width` wide, lying on the ground. */
function ribbon(points, width, y) {
    const positions = [];
    const indices = [];
    points.forEach((point, i) => {
        const next = points[Math.min(i + 1, points.length - 1)];
        const previous = points[Math.max(i - 1, 0)];
        const along = next.clone().sub(previous).setY(0).normalize();
        const across = new THREE.Vector3(-along.z, 0, along.x).multiplyScalar(width / 2);
        positions.push(point.x + across.x, y, point.z + across.z, point.x - across.x, y, point.z - across.z);
        if (i > 0) {
            const k = i * 2;
            indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
        }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    return geometry;
}

function distanceToPath(point, path) {
    return Math.min(...path.map((p) => Math.hypot(p.x - point.x, p.z - point.z)));
}

const LEAVES = [0x5cbf6a, 0x7cc26b, 0x4fae5e, 0x8fd47a];
const ROOFS = [0xd9714e, 0xff8a65, 0xe76f51];

/**
 * @param {object} options
 * @param {THREE.Texture} options.gradientMap
 * @param {THREE.Vector3[]} options.spots    the markers on the map (kept clear)
 * @param {THREE.Vector3} options.target     middle of the view
 * @param {number} options.perPixel          world units per screen pixel
 * @param {number} options.width             view size in pixels
 * @param {number} options.height
 * @param {number} options.seed
 * @param {number} options.now               current time, for the pop-in
 */
export function buildScenery({ gradientMap, spots, target, perPixel, width, height, seed, now }) {
    const rand = random(seed);
    const group = new THREE.Group();
    const px = (pixels) => pixels * perPixel;
    const toon = (color) => new THREE.MeshToonMaterial({ color, gradientMap });

    /* roads */
    const roads = [];
    spanningTree(spots).forEach(({ from, to }) => {
        const path = roadPath(spots[from], spots[to], rand);
        if (path) {
            roads.push(path);
        }
    });
    const lift = 0.006 + px(0.4); // above the province's glow, which would wash the roads out
    const roadEdge = new THREE.MeshBasicMaterial({ color: 0xd4a86a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const roadTop = new THREE.MeshBasicMaterial({ color: 0xfff1d6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    roads.forEach((path) => {
        group.add(new THREE.Mesh(ribbon(path, px(13), GROUND + lift), roadEdge));
        group.add(new THREE.Mesh(ribbon(path, px(8), GROUND + lift + px(0.3)), roadTop));
    });

    const clear = (point, pixels) =>
        onLand(point)
        && !onVolcano(point, px(6))
        && spots.every((spot) => Math.hypot(spot.x - point.x, spot.z - point.z) > px(pixels))
        && MEADOWS.every((meadow) => Math.hypot(meadow.x - point.x, (meadow.z - point.z) * 1.6) > px(110))
        && roads.every((path) => distanceToPath(point, path) > px(10));

    /* houses along the roads */
    const houses = [];
    roads.forEach((path) => {
        [0.3, 0.7].forEach((share) => {
            if (rand() < 0.2) {
                return;
            }
            const at = path[Math.round(share * (path.length - 1))];
            const next = path[Math.min(path.length - 1, Math.round(share * (path.length - 1)) + 1)];
            const along = next.clone().sub(at).setY(0).normalize();
            const side = new THREE.Vector3(-along.z, 0, along.x).multiplyScalar(px(17) * (rand() < 0.5 ? -1 : 1));
            const spot = at.clone().add(side);
            if (clear(spot, 48)) {
                houses.push({ spot, turn: Math.atan2(along.x, along.z) });
            }
        });
    });

    /* trees, in clumps */
    const trees = [];
    const viewWidth = px(width) * 1.3;
    const viewDepth = (px(height) / Math.sin(THREE.MathUtils.degToRad(60))) * 1.3;
    for (let tries = 0; tries < 120 && trees.length < 130; tries++) {
        const centre = new THREE.Vector3(target.x + (rand() - 0.5) * viewWidth, 0, target.z + (rand() - 0.5) * viewDepth);
        if (!clear(centre, 44)) {
            continue;
        }
        const count = 3 + Math.floor(rand() * 5);
        for (let i = 0; i < count; i++) {
            const spot = centre.clone().add(new THREE.Vector3((rand() - 0.5) * px(70), 0, (rand() - 0.5) * px(50)));
            if (clear(spot, 36) && houses.every((house) => house.spot.distanceTo(spot) > px(20)) && trees.every((tree) => tree.spot.distanceTo(spot) > px(13))) {
                trees.push({ spot, size: 0.7 + rand() * 0.6, color: LEAVES[Math.floor(rand() * LEAVES.length)] });
            }
        }
    }

    /* meshes */
    const treeHeight = px(30);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 5).translate(0, 0.25, 0), toon(0xb07d52), Math.max(1, trees.length));
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 1), toon(0xffffff), Math.max(1, trees.length));
    trunks.count = crowns.count = trees.length;
    trees.forEach((tree, i) => crowns.setColorAt(i, new THREE.Color(tree.color)));
    group.add(trunks, crowns);

    const houseModels = houses.map(({ spot, turn }) => {
        const house = new THREE.Group();
        const walls = new THREE.Mesh(new THREE.BoxGeometry(1, 0.7, 0.8).translate(0, 0.35, 0), toon(0xfff3e0));
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.55, 4).rotateY(Math.PI / 4).scale(1, 1, 0.85).translate(0, 0.97, 0), toon(ROOFS[Math.floor(rand() * ROOFS.length)]));
        house.add(walls, roof);
        house.position.copy(spot).setY(GROUND);
        house.rotation.y = turn;
        group.add(house);

        return house;
    });

    // Everything pops up, a little staggered, then stands still
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const pop = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2));
    const delays = trees.map(() => 0.3 + rand() * 0.7);
    let done = false;

    function update(time) {
        if (done) {
            return;
        }
        const elapsed = time - now;
        trees.forEach((tree, i) => {
            const s = Math.max(1e-4, pop((elapsed - delays[i]) / 0.45)) * treeHeight * tree.size;
            position.copy(tree.spot).setY(GROUND);
            trunks.setMatrixAt(i, matrix.compose(position, quaternion, scale.setScalar(s)));
            position.y = GROUND + s * 0.75;
            crowns.setMatrixAt(i, matrix.compose(position, quaternion, scale.setScalar(s)));
        });
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        houseModels.forEach((house, i) => house.scale.setScalar(Math.max(1e-4, pop((elapsed - 0.2 - i * 0.08) / 0.45)) * px(16)));
        done = elapsed > 1.6 + houseModels.length * 0.08;
    }
    update(now);

    function dispose() {
        group.traverse((object) => {
            object.geometry?.dispose();
            object.material?.dispose?.();
        });
    }

    return { group, update, dispose };
}
