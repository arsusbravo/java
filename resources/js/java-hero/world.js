// The toy world: a pastel globe with puffy clouds, and Java as a rounded cookie island
// with palms, smoking volcanoes, boats and foam. Everything is low-poly and untextured
// (except the globe's painted map), so it stays cheap on phones.
import * as THREE from 'three';
import { inside, JAVA, MADURA, VOLCANOES, WORLD } from './outlines.js';

/** Map origin: roughly the middle of Java. One unit is one degree. */
const ORIGIN = { lng: 109.9, lat: -7.25 };

/** Height of the island's grassy top. */
export const GROUND = 0.31;

export const COLORS = {
    ocean: '#8ec9ff',
    land: '#b9e8a2',
    landEdge: '#8fcf7a',
    java: '#ffb26b',
    grass: 0x9bd770,
    soil: 0xe9c58b,
    sand: 0xffe2a8,
    sea: 0x7fd6d0,
    foam: 0xffffff,
    trunk: 0xb07d52,
    leaf: 0x5cbf6a,
    volcano: 0xc9a27e,
    volcanoTop: 0xa7836a,
    cloud: 0xffffff,
    sun: 0xffd166,
    glow: 0xffd166,
};

/** [lng, lat] → point on the island's map plane. */
export function toLocal(lng, lat, y = 0) {
    return new THREE.Vector3(lng - ORIGIN.lng, y, -(lat - ORIGIN.lat));
}

/** [lng, lat] → point on a globe of the given radius (three.js sphere UV convention). */
export function onGlobe(lng, lat, radius) {
    const lambda = THREE.MathUtils.degToRad(lng);
    const phi = THREE.MathUtils.degToRad(lat);

    return new THREE.Vector3(Math.cos(phi) * Math.cos(lambda), Math.sin(phi), -Math.cos(phi) * Math.sin(lambda)).multiplyScalar(radius);
}

/** Globe rotation (about Y) that turns Java towards a camera on +Z. */
export const JAVA_FACING_ROTATION = -Math.PI / 2 - THREE.MathUtils.degToRad(ORIGIN.lng);

export function toonGradient() {
    const texture = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;

    return texture;
}

function toon(color, gradientMap, extra = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap, ...extra });
}

/** A puffy cloud made of a few spheres. */
function cloud(material, scale = 1) {
    const group = new THREE.Group();
    const ball = new THREE.IcosahedronGeometry(1, 1);
    [[0, 0, 0, 1], [0.9, -0.1, 0.1, 0.75], [-0.9, -0.15, 0, 0.7], [0.35, 0.4, -0.1, 0.7]].forEach(([x, y, z, s]) => {
        const puff = new THREE.Mesh(ball, material);
        puff.position.set(x, y, z);
        puff.scale.setScalar(s);
        group.add(puff);
    });
    group.scale.setScalar(scale);

    return group;
}

/* ---------------------------------------------------------------- globe */

function globeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const x = (lng) => ((lng + 180) / 360) * canvas.width;
    const y = (lat) => ((90 - lat) / 180) * canvas.height;
    const draw = (polygon, fill, stroke) => {
        ctx.beginPath();
        polygon.forEach(([lng, lat], i) => (i ? ctx.lineTo(x(lng), y(lat)) : ctx.moveTo(x(lng), y(lat))));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = stroke;
        ctx.lineJoin = 'round';
        ctx.stroke();
    };

    ctx.fillStyle = COLORS.ocean;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Soft polka dots in the sea
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 140; i++) {
        ctx.beginPath();
        ctx.arc((i * 97) % canvas.width, (i * 61) % canvas.height, 3, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, y(-68), canvas.width, canvas.height);

    WORLD.forEach((polygon) => draw(polygon, COLORS.land, COLORS.landEdge));
    [JAVA, MADURA].forEach((polygon) => draw(polygon, COLORS.java, '#ff8c42'));

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    return texture;
}

export function buildGlobe(gradientMap) {
    const globe = new THREE.Group();
    const radius = 3;

    const planet = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), toon(0xffffff, gradientMap, { map: globeTexture() }));
    globe.add(planet);

    const halo = new THREE.Mesh(
        new THREE.SphereGeometry(radius * 1.08, 48, 32),
        new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.28, side: THREE.BackSide }),
    );
    globe.add(halo);

    // A little bouncing dot where Java is
    const javaPin = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), toon(0xff7b54, gradientMap));
    javaPin.position.copy(onGlobe(ORIGIN.lng, ORIGIN.lat, radius + 0.08));
    planet.add(javaPin);

    const clouds = new THREE.Group();
    const cloudMaterial = toon(COLORS.cloud, gradientMap);
    for (let i = 0; i < 9; i++) {
        const pivot = new THREE.Group();
        pivot.rotation.set(Math.sin(i * 1.7) * 1.1, i * 0.7, Math.cos(i * 2.3) * 0.6);
        const puff = cloud(cloudMaterial, 0.16 + (i % 3) * 0.04);
        puff.position.set(0, 0, radius + 0.35 + (i % 2) * 0.12);
        pivot.add(puff);
        pivot.userData.speed = 0.05 + (i % 4) * 0.02;
        clouds.add(pivot);
    }
    globe.add(clouds);

    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), new THREE.MeshBasicMaterial({ color: COLORS.sun }));
    const sunOrbit = new THREE.Group();
    sun.position.set(6.5, 2.5, -2);
    sunOrbit.add(sun);
    globe.add(sunOrbit);

    globe.userData = { planet, clouds, sunOrbit, javaPin, radius };

    return globe;
}

export function animateGlobe(globe, time, delta) {
    const { clouds, sunOrbit, javaPin } = globe.userData;
    clouds.children.forEach((pivot) => (pivot.rotation.y += pivot.userData.speed * delta));
    sunOrbit.rotation.y = time * 0.08;
    javaPin.scale.setScalar(1 + Math.sin(time * 4) * 0.15);
}

/* --------------------------------------------------------------- island */

function shapeOf(polygon) {
    const points = polygon.map(([lng, lat]) => {
        const p = toLocal(lng, lat);

        // Shapes are drawn on XY; rotating them flat turns Y into -Z
        return new THREE.Vector2(p.x, -p.z);
    });

    return new THREE.Shape(points);
}

function slab(shape, { depth, bevel, materials, y }) {
    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: true,
        bevelThickness: Math.min(bevel, 0.08),
        bevelSize: bevel,
        bevelSegments: 3,
        curveSegments: 4,
    });
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.position.y = y;

    return mesh;
}

/** Every polygon point plus points in between, roughly `step` units apart. */
function coastPoints(polygon, step) {
    const points = [];
    polygon.forEach((a, i) => {
        const b = polygon[(i + 1) % polygon.length];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const n = Math.max(1, Math.round(length / step));
        for (let k = 0; k < n; k++) {
            points.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
        }
    });

    return points;
}

function palms(gradientMap) {
    // Palms a little inland from the coast, where they still are on the island
    const spots = [];
    [JAVA, MADURA].forEach((polygon) => {
        const center = polygon.reduce((sum, [lng, lat]) => [sum[0] + lng / polygon.length, sum[1] + lat / polygon.length], [0, 0]);
        coastPoints(polygon, 0.55).forEach(([lng, lat], i) => {
            const toCenter = [center[0] - lng, center[1] - lat];
            const length = Math.hypot(...toCenter) || 1;
            const spot = [lng + (toCenter[0] / length) * 0.16, lat + (toCenter[1] / length) * 0.16];
            if (inside(spot, polygon) && i % 2 === 0) {
                spots.push(spot);
            }
        });
    });

    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.024, 0.22, 6).translate(0, 0.11, 0), toon(COLORS.trunk, gradientMap), spots.length);
    const crowns = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 8).scale(1, 0.5, 1), toon(COLORS.leaf, gradientMap), spots.length);
    const group = new THREE.Group();
    group.add(trunks, crowns);
    group.userData = { trunks, crowns, spots: spots.map(([lng, lat]) => toLocal(lng, lat, GROUND)) };
    updatePalms(group, 0);

    return group;
}

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const scale = new THREE.Vector3();
const position = new THREE.Vector3();

function updatePalms(group, time) {
    const { trunks, crowns, spots } = group.userData;
    spots.forEach((spot, i) => {
        const bounce = 1 + Math.sin(time * 3 + i * 1.3) * 0.07;
        quaternion.identity();
        scale.set(1, bounce, 1);
        trunks.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
        position.copy(spot).setY(spot.y + 0.22 * bounce);
        scale.setScalar(1 + Math.sin(time * 3 + i * 1.3 + 0.6) * 0.05);
        crowns.setMatrixAt(i, matrix.compose(position, quaternion, scale));
    });
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
}

function volcano(gradientMap, size) {
    const profile = [[0.46, 0], [0.42, 0.08], [0.33, 0.22], [0.2, 0.38], [0.12, 0.45], [0.08, 0.43], [0, 0.4]]
        .map(([r, h]) => new THREE.Vector2(r * size, h * size));
    const mountain = new THREE.Mesh(new THREE.LatheGeometry(profile, 20), toon(COLORS.volcano, gradientMap));
    const cap = new THREE.Mesh(new THREE.CircleGeometry(0.09 * size, 16).rotateX(-Math.PI / 2), toon(0xff8c69, gradientMap));
    cap.position.y = 0.425 * size;

    const smokeMaterial = toon(0xffffff, gradientMap, { transparent: true });
    const puffs = [0, 1, 2].map((i) => {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06 * size, 1), smokeMaterial.clone());
        puff.userData.offset = i / 3;
        return puff;
    });

    const group = new THREE.Group();
    group.add(mountain, cap, ...puffs);
    group.userData = { puffs, size };

    return group;
}

function updateVolcano(group, time) {
    const { puffs, size } = group.userData;
    puffs.forEach((puff) => {
        const t = (time * 0.35 + puff.userData.offset) % 1;
        puff.position.set(Math.sin(t * 6) * 0.04 * size, (0.45 + t * 0.7) * size, 0);
        puff.scale.setScalar(0.6 + t * 1.6);
        puff.material.opacity = Math.sin(t * Math.PI) * 0.9;
    });
}

/** A little sailing boat; its bow points along +X. */
export function boat(gradientMap, color) {
    const group = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.16, 4, 8).rotateZ(Math.PI / 2).scale(1, 0.55, 0.7), toon(color, gradientMap));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.22, 5), toon(COLORS.trunk, gradientMap));
    mast.position.set(0.04, 0.12, 0);
    // The sail hangs from the mast and trails back towards the stern
    const sailShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-0.13, 0), new THREE.Vector2(0, 0.19)]);
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), toon(0xffffff, gradientMap, { side: THREE.DoubleSide }));
    sail.position.set(0.035, 0.035, 0);
    group.add(hull, mast, sail);

    return group;
}

/** Where boat `index` is at `time`: a slow loop around the island, one boat each way. */
function boatPosition(index, time, target = new THREE.Vector3()) {
    const angle = time * 0.06 * (index ? -1 : 1) + index * Math.PI;

    return target.set(Math.cos(angle) * 6.3, 0, Math.sin(angle) * 2.4 + 0.2);
}

export function buildIsland(gradientMap, data) {
    const island = new THREE.Group();

    const sea = new THREE.Mesh(new THREE.CircleGeometry(40, 64).rotateX(-Math.PI / 2), toon(COLORS.sea, gradientMap));
    sea.position.y = -0.06;
    island.add(sea);

    const grass = toon(COLORS.grass, gradientMap);
    const soil = toon(COLORS.soil, gradientMap);
    const sand = toon(COLORS.sand, gradientMap);
    const foamMaterial = new THREE.MeshBasicMaterial({ color: COLORS.foam, transparent: true, opacity: 0.45, depthWrite: false });

    const land = new THREE.Group();
    const foams = [];
    [JAVA, MADURA].forEach((polygon) => {
        const shape = shapeOf(polygon);
        const foam = slab(shape, { depth: 0.001, bevel: 0.32, materials: foamMaterial, y: -0.055 });
        foams.push(foam);
        land.add(foam);
        land.add(slab(shape, { depth: 0.04, bevel: 0.16, materials: sand, y: -0.04 }));
        land.add(slab(shape, { depth: 0.15, bevel: 0.08, materials: [grass, soil], y: 0.08 }));
    });

    // Small islands for places off the coast (Karimunjawa, Bawean...)
    const islet = new THREE.CylinderGeometry(0.16, 0.22, 0.12, 14);
    const isletTop = new THREE.CylinderGeometry(0.11, 0.15, 0.08, 14);
    data.destinations
        .filter((place) => !inside([place.lng, place.lat], JAVA) && !inside([place.lng, place.lat], MADURA))
        .forEach((place) => {
            const spot = toLocal(place.lng, place.lat);
            const base = new THREE.Mesh(islet, sand);
            base.position.copy(spot).setY(0.0);
            const top = new THREE.Mesh(isletTop, grass);
            top.position.copy(spot).setY(0.09);
            land.add(base, top);
        });
    island.add(land);

    const palmGroup = palms(gradientMap);
    island.add(palmGroup);

    const volcanoes = VOLCANOES.map((spec) => {
        const v = volcano(gradientMap, spec.size * 0.75);
        v.position.copy(toLocal(spec.lng, spec.lat, GROUND - 0.02));
        island.add(v);
        return v;
    });

    const boats = [0xff7b54, 0x4d96ff].map((color) => {
        const b = boat(gradientMap, color);
        island.add(b);
        return b;
    });

    const clouds = new THREE.Group();
    const cloudMaterial = toon(COLORS.cloud, gradientMap);
    for (let i = 0; i < 6; i++) {
        const c = cloud(cloudMaterial, 0.28 + (i % 3) * 0.08);
        // Over the sea north and south of the island, so they never hide the provinces
        c.position.set(-7 + i * 2.6, 0.9 + (i % 2) * 0.35, i % 2 ? -2.6 : 2.9);
        c.userData.speed = 0.12 + (i % 3) * 0.05;
        clouds.add(c);
    }
    island.add(clouds);

    // A soft glow under the province on stage
    const spot = new THREE.Mesh(
        new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: COLORS.glow, transparent: true, opacity: 0, depthWrite: false }),
    );
    spot.position.y = GROUND + 0.005;
    spot.renderOrder = 2;
    island.add(spot);

    island.userData = { land, palmGroup, volcanoes, boats, clouds, foams, spot };

    return island;
}

export function animateIsland(island, time, delta) {
    const { palmGroup, volcanoes, boats, clouds, foams, spot } = island.userData;
    updatePalms(palmGroup, time);
    volcanoes.forEach((v) => updateVolcano(v, time));

    boats.forEach((b, i) => {
        boatPosition(i, time, b.position);
        // Point the bow where the boat is going (a moment later on its route)
        const ahead = boatPosition(i, time + 0.5).sub(b.position);
        b.rotation.set(0, Math.atan2(-ahead.z, ahead.x), 0, 'YXZ');
        b.position.y = -0.02 + Math.sin(time * 2 + i) * 0.015;
        b.rotation.x = Math.sin(time * 1.8 + i) * 0.06;   // gentle rocking
        b.rotation.z = Math.sin(time * 2.2 + i) * 0.04;
    });

    clouds.children.forEach((c) => {
        c.position.x += c.userData.speed * delta;
        if (c.position.x > 8) {
            c.position.x = -8;
        }
    });

    foams.forEach((foam) => (foam.material.opacity = 0.32 + Math.sin(time * 1.6) * 0.12));

    if (spot.userData.target !== undefined) {
        spot.material.opacity += (spot.userData.target - spot.material.opacity) * Math.min(1, delta * 4);
        spot.scale.setScalar(spot.userData.radius * (1 + Math.sin(time * 2.5) * 0.04));
    }
}

/** Is this map point on Java or Madura (not the sea)? */
export function onLand(point) {
    const lngLat = [point.x + ORIGIN.lng, -point.z + ORIGIN.lat];

    return inside(lngLat, JAVA) || inside(lngLat, MADURA);
}

/** Is this map point on the slope of one of the volcano bumps (within `pad` of its foot)? */
export function onVolcano(point, pad = 0) {
    return VOLCANOES.some((spec) => {
        const foot = toLocal(spec.lng, spec.lat);

        return Math.hypot(point.x - foot.x, point.z - foot.z) < 0.46 * spec.size * 0.75 + pad;
    });
}
