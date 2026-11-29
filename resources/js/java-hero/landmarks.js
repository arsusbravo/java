// Tiny toy models that stand next to a place's marker on the zoomed-in map, so the land
// isn't empty: a temple for heritage, a shop for shopping, towers for the city, and so on.
// Each model is about one unit tall with its base at y = 0; the scene scales it to the zoom.
import * as THREE from 'three';

const geometries = new Map();
const materials = new Map();

/** Shared geometry, made once per shape. */
function shape(key, make) {
    if (!geometries.has(key)) {
        geometries.set(key, make());
    }

    return geometries.get(key);
}

function part(geometry, color, gradientMap, [x, y, z] = [0, 0, 0]) {
    if (!materials.has(color)) {
        materials.set(color, new THREE.MeshToonMaterial({ color, gradientMap }));
    }
    const mesh = new THREE.Mesh(geometry, materials.get(color));
    mesh.position.set(x, y, z);

    return mesh;
}

const box = (w, h, d) => shape(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0));
const cone = (r, h, sides) => shape(`cone${r},${h},${sides}`, () => new THREE.ConeGeometry(r, h, sides).translate(0, h / 2, 0));
const cylinder = (top, bottom, h, sides = 10) => shape(`cyl${top},${bottom},${h},${sides}`, () => new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0));
const ball = (r) => shape(`ball${r}`, () => new THREE.IcosahedronGeometry(r, 1));

/** A skyscraper: a block with rows of windows on its front and side, maybe a stepped top or a spire. */
function tower(g, { x, z, width, height, color, windows, spire = false, stepped = false }) {
    const parts = [part(box(width, height, width), color, g, [x, 0, z])];
    for (let y = 0.12; y < height - 0.08; y += 0.14) {
        parts.push(
            part(box(width * 0.8, 0.06, 0.012), windows, g, [x, y, z + width / 2 + 0.003]),
            part(box(0.012, 0.06, width * 0.8), windows, g, [x + width / 2 + 0.003, y, z]),
        );
    }
    if (stepped) {
        parts.push(part(box(width * 0.7, 0.2, width * 0.7), color, g, [x, height, z]), part(box(width * 0.4, 0.15, width * 0.4), color, g, [x, height + 0.2, z]));
    }
    if (spire) {
        parts.push(part(box(width * 0.6, 0.1, width * 0.6), windows, g, [x, height, z]), part(cylinder(0.012, 0.02, 0.35, 5), 0xffffff, g, [x, height + 0.1, z]));
    }

    return parts;
}

const MODELS = {
    /** A stepped candi with a stupa on top, like a mini Borobudur or Prambanan. */
    temple: (g) => [
        part(box(0.9, 0.2, 0.9), 0xc7ad8e, g),
        part(box(0.68, 0.2, 0.68), 0xb89c7c, g, [0, 0.2, 0]),
        part(box(0.46, 0.2, 0.46), 0xc7ad8e, g, [0, 0.4, 0]),
        part(ball(0.17), 0xb89c7c, g, [0, 0.68, 0]),
        part(cone(0.06, 0.28, 6), 0xa88a6a, g, [0, 0.78, 0]),
    ],

    /** A pastel shop with a coral awning. */
    shop: (g) => [
        part(box(0.8, 0.55, 0.6), 0xffd6e0, g),
        part(box(0.88, 0.08, 0.68), 0xffffff, g, [0, 0.55, 0]),
        part(box(0.82, 0.07, 0.3), 0xff7b7b, g, [0, 0.4, 0.38]),
        part(box(0.22, 0.32, 0.02), 0x7fb3d5, g, [0, 0, 0.31]),
        part(box(0.36, 0.14, 0.03), 0xffb84d, g, [0, 0.66, 0]),
    ],

    /** A small cluster of towers. */
    city: (g) => [
        ...tower(g, { x: -0.05, z: -0.12, width: 0.34, height: 1.5, color: 0x7fa8f5, windows: 0xd6e6ff, spire: true }),
        ...tower(g, { x: 0.32, z: -0.05, width: 0.3, height: 1.15, color: 0xa9c4ff, windows: 0xeef4ff }),
        ...tower(g, { x: -0.38, z: 0.12, width: 0.28, height: 0.95, color: 0xffc98f, windows: 0xfff1dc, stepped: true }),
        ...tower(g, { x: 0.12, z: 0.27, width: 0.3, height: 0.62, color: 0xf5f0e8, windows: 0x9fc3ff }),
        ...tower(g, { x: -0.62, z: -0.2, width: 0.22, height: 0.55, color: 0xb9e2c8, windows: 0xf2fff6 }),
    ],

    /** A beach umbrella on a patch of sand. */
    beach: (g) => [
        part(cylinder(0.42, 0.46, 0.05, 14), 0xffe2a8, g),
        part(cylinder(0.025, 0.025, 0.72, 6), 0xffffff, g, [0, 0.05, 0]),
        part(cone(0.42, 0.22, 8), 0xff7b54, g, [0, 0.62, 0]),
        part(ball(0.05), 0xffffff, g, [0, 0.86, 0]),
        part(ball(0.08), 0x4fa3ff, g, [0.24, 0.12, 0.2]),
    ],

    /** Two green peaks, the big one with a smoking orange top. */
    mountain: (g) => [
        part(cone(0.42, 0.85, 7), 0x7cc26b, g, [0.05, 0, -0.05]),
        part(cone(0.13, 0.2, 7), 0xff8c69, g, [0.05, 0.68, -0.05]),
        part(cone(0.3, 0.55, 7), 0x9bd770, g, [-0.32, 0, 0.15]),
        part(ball(0.08), 0xffffff, g, [0.1, 1.0, -0.05]),
    ],

    /** A bowl of noodles with steam. */
    food: (g) => [
        part(shape('bowl', () => new THREE.SphereGeometry(0.36, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).rotateX(Math.PI).translate(0, 0.36, 0)), 0xffffff, g),
        part(cylinder(0.34, 0.34, 0.03, 14), 0xffc46b, g, [0, 0.33, 0]),
        part(cylinder(0.36, 0.36, 0.04, 14), 0xff7b7b, g, [0, 0.3, 0]),
        part(ball(0.07), 0xffffff, g, [-0.08, 0.5, 0]),
        part(ball(0.06), 0xffffff, g, [0.06, 0.62, 0]),
        part(ball(0.05), 0xffffff, g, [-0.02, 0.74, 0]),
    ],

    /** A Javanese pendopo: a platform, four posts and a tall pointed roof. */
    culture: (g) => [
        part(box(0.86, 0.1, 0.86), 0xe9c58b, g),
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => part(cylinder(0.03, 0.03, 0.35, 6), 0xb07d52, g, [x * 0.3, 0.1, z * 0.3])),
        part(shape('roof', () => new THREE.ConeGeometry(0.62, 0.5, 4).rotateY(Math.PI / 4).translate(0, 0.25, 0)), 0xd9714e, g, [0, 0.42, 0]),
        part(ball(0.04), 0xffd166, g, [0, 0.94, 0]),
    ],

    /** A few round trees. */
    nature: (g) => [
        ...[[0, 0, 1], [0.32, 0.18, 0.75], [-0.3, 0.14, 0.8]].flatMap(([x, z, s]) => [
            part(cylinder(0.04 * s, 0.05 * s, 0.3 * s, 6), 0xb07d52, g, [x, 0, z]),
            part(ball(0.26 * s), s === 1 ? 0x5cbf6a : 0x7cc26b, g, [x, 0.48 * s, z]),
        ]),
    ],
};

export const LANDMARK_KINDS = Object.keys(MODELS);

/** Some models are drawn bigger than the rest: a downtown should tower over a beach umbrella. */
const SIZES = { city: 1.6 };

/** A new model of this kind, or null for kinds we don't draw. */
export function landmark(kind, gradientMap) {
    const make = MODELS[kind];
    if (!make) {
        return null;
    }
    const group = new THREE.Group();
    group.add(...make(gradientMap));
    // Turned a little so two sides show, and leaned back towards the camera (which looks
    // steeply down) so the models stand up on screen like the markers instead of showing their roofs
    group.rotation.set(-0.75, -0.55, 0);
    group.userData.size = SIZES[kind] ?? 1;

    return group;
}
