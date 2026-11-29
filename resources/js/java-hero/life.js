// Spots sit about 0.2° off the coast: the island's sandy bevel covers anything closer.
// Little animated life for the zoomed-in map: a Javan rhino in Ujung Kulon, harbors with
// boats, jumping fish in the Java Sea and surfers on the south coast. Each one is built in
// its own units (one unit ≈ UNIT pixels on screen) and scaled to the zoom every frame.
import * as THREE from 'three';
import { boat, GROUND, onLand, toLocal } from './world.js';

const SEA = -0.055;

/**
 * Where things live: [lng, lat], and which way they face (radians about the vertical).
 * A harbor with `port` is a big container port; without, a small one with sailing boats.
 */
export const SPOTS = [
    { kind: 'rhino', lng: 105.58, lat: -6.7, heading: 0 },
    { kind: 'harbor', lng: 105.38, lat: -6.05, heading: -0.56 },         // Sunda Strait by Merak, facing the coast
    // Tanjung Priok; `viewNorth` (degrees) slides Jakarta's zoomed view up so the harbor shows.
    // `reach: 0` keeps the jetty short: that close up, the beach starts right at the lighthouse.
    { kind: 'harbor', lng: 106.95, lat: -5.77, heading: -Math.PI / 2, region: 'dki-jakarta', viewNorth: 0.05, reach: 0, port: true },
    { kind: 'harbor', lng: 112.4, lat: -6.42, heading: -Math.PI / 2, port: true }, // Gresik, Surabaya's port, shore to the south
    { kind: 'fish', lng: 110.3, lat: -6.4, heading: 0.3 },
    { kind: 'fish', lng: 113.4, lat: -6.6, heading: -0.4 },
    { kind: 'surfer', lng: 108.66, lat: -7.98, heading: 0 },            // Pangandaran
    { kind: 'surfer', lng: 114.25, lat: -8.85, heading: 0.35 },          // G-Land
    { kind: 'surfer', lng: 106.6, lat: -7.58, heading: 0.1 },            // Pelabuhan Ratu
];

function toon(color, gradientMap) {
    // Transparent (at full opacity) so the surfer can fade in and out
    return new THREE.MeshToonMaterial({ color, gradientMap, transparent: true });
}

function mesh(geometry, material, [x, y, z] = [0, 0, 0]) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);

    return m;
}

/* ------------------------------------------------------------- rhino */

function rhino(g) {
    const skin = toon(0x9a9cab, g);
    const group = new THREE.Group();
    const body = new THREE.Group();
    body.add(
        mesh(new THREE.CapsuleGeometry(0.3, 0.55, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.95, 0.85), skin, [0, 0.55, 0]),
        mesh(new THREE.CapsuleGeometry(0.17, 0.22, 4, 8).rotateZ(Math.PI / 2 + 0.5), skin, [0.6, 0.48, 0]),
        mesh(new THREE.ConeGeometry(0.07, 0.24, 6).rotateZ(-0.35), toon(0xf4ead5, g), [0.8, 0.62, 0]),
        mesh(new THREE.ConeGeometry(0.045, 0.12, 6).rotateZ(-0.2), toon(0xf4ead5, g), [0.66, 0.66, 0]),
        mesh(new THREE.ConeGeometry(0.05, 0.12, 5), skin, [0.48, 0.72, 0.09]),
        mesh(new THREE.ConeGeometry(0.05, 0.12, 5), skin, [0.48, 0.72, -0.09]),
        mesh(new THREE.SphereGeometry(0.025, 6, 6), toon(0x2b2d42, g), [0.68, 0.53, 0.12]),
        mesh(new THREE.SphereGeometry(0.025, 6, 6), toon(0x2b2d42, g), [0.68, 0.53, -0.12]),
    );
    const legGeometry = new THREE.CylinderGeometry(0.075, 0.07, 0.34, 6).translate(0, -0.17, 0);
    const legs = [[0.28, 0.15], [0.28, -0.15], [-0.28, 0.15], [-0.28, -0.15]].map(([x, z]) => {
        const leg = mesh(legGeometry, skin, [x, 0.36, z]);
        body.add(leg);

        return leg;
    });
    group.add(body);

    // Wanders slowly around an oval, stopping now and then to look around
    let angle = 0;
    function update(time, delta) {
        const walking = Math.sin(time * 0.35) > -0.55;
        if (walking) {
            angle += delta * 0.25;
        }
        body.position.set(Math.cos(angle) * 1.5, 0, Math.sin(angle) * 0.7);
        body.rotation.y = Math.atan2(-0.7 * Math.cos(angle), -1.5 * Math.sin(angle)) + (walking ? 0 : Math.sin(time * 1.5) * 0.35);
        const step = walking ? time * 7 : 0;
        // Diagonal pairs move together, like a real trot
        legs.forEach((leg, i) => (leg.rotation.z = Math.sin(step + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45));
        body.position.y = walking ? Math.abs(Math.sin(step)) * 0.04 : 0;
    }

    return { group, update, y: GROUND };
}

/* ------------------------------------------------------------ harbor */

/** A chunky container ship, bow along +x: hull, stacks of coloured boxes and the bridge at the stern. */
function containerShip(g, seed) {
    const ship = new THREE.Group();
    const outline = new THREE.Shape([[-1.1, -0.27], [0.85, -0.27], [1.25, 0], [0.85, 0.27], [-1.1, 0.27]].map(([x, z]) => new THREE.Vector2(x, z)));
    const hull = (depth, color, y) => mesh(new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, depth, 0), toon(color, g), [0, y, 0]);
    ship.add(hull(0.12, 0xe85d5d, -0.02), hull(0.2, 0x34507a, 0.1));

    const colors = [0xff6b6b, 0x4fa3ff, 0xffd166, 0x5cc98a, 0xff9f43, 0xb48cff];
    const box = new THREE.BoxGeometry(0.27, 0.15, 0.2);
    let n = seed;
    for (let column = 0; column < 6; column++) {
        const height = 1 + ((column + seed) % 3 === 0 ? 0 : 1);
        for (let row = 0; row < 2; row++) {
            for (let level = 0; level < height; level++) {
                n = (n * 7 + 3) % colors.length;
                ship.add(mesh(box, toon(colors[n], g), [-0.6 + column * 0.29, 0.38 + level * 0.16, row ? 0.11 : -0.11]));
            }
        }
    }
    ship.add(
        mesh(new THREE.BoxGeometry(0.26, 0.42, 0.44), toon(0xffffff, g), [-0.93, 0.5, 0]),
        mesh(new THREE.BoxGeometry(0.27, 0.07, 0.45), toon(0x4d96ff, g), [-0.93, 0.63, 0]),
        mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 8), toon(0xff6b6b, g), [-0.98, 0.8, 0]),
    );

    return ship;
}

/** A dock crane: two legs on the quay and a long arm out over the water (towards -z). */
function crane(g) {
    const steel = toon(0xff7b54, g);
    const group = new THREE.Group();
    [-0.2, 0.2].forEach((x) => group.add(mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), steel, [x, 0.45, 0.1])));
    group.add(
        mesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), steel, [0, 0.9, 0.1]),
        mesh(new THREE.BoxGeometry(0.08, 0.08, 1.3), steel, [0, 0.96, -0.35]),
        mesh(new THREE.BoxGeometry(0.2, 0.14, 0.2), toon(0xffd166, g), [0, 1.06, 0.2]),
    );
    const hook = mesh(new THREE.BoxGeometry(0.22, 0.12, 0.16), toon(0x4fa3ff, g), [0, 0.6, -0.75]);
    group.add(hook);
    group.userData.hook = hook;

    return group;
}

/** `reach`: world distance from the lighthouse to the beach, which the jetty spans at any zoom. */
function harbor(g, { reach, port }) {
    const group = new THREE.Group();
    const wood = toon(0xc58b5a, g);
    // A jetty from the lighthouse (x < 0, open water) to the beach (x > 0)
    const jetty = mesh(new THREE.BoxGeometry(1, 0.1, 0.5).translate(0.5, 0, 0), wood, [-0.7, 0.22, 0]);
    group.add(jetty);
    const posts = [];
    for (let x = -0.6; x < 8; x += 0.6) {
        [-0.22, 0.22].forEach((z) => {
            const post = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.35, 5), toon(0x8d5a3b, g), [x, 0.08, z]);
            posts.push(post);
            group.add(post);
        });
    }
    group.add(
        mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 10), toon(0xffffff, g), [-0.55, 0.7, 0]),
        mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.16, 10), toon(0xff6b6b, g), [-0.55, 0.62, 0]),
        mesh(new THREE.ConeGeometry(0.22, 0.25, 10), toon(0xff6b6b, g), [-0.55, 1.33, 0]),
    );
    const lamp = mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true }), [-0.55, 1.18, 0]);
    group.add(lamp);

    // A port gets container ships (and a crane loading the moored one); a small harbor sailing boats
    const boats = [0xff7b54, 0x4d96ff, 0xffb84d].map((color, i) => {
        if (port && i !== 1) {
            const ship = containerShip(g, i + 1);
            group.add(ship);
            return ship;
        }
        const b = boat(g, color);
        b.scale.setScalar(3.4);
        b.traverse((part) => part.material && (part.material.transparent = true));
        group.add(b);

        return b;
    });
    const dockCrane = port ? crane(g) : null;
    if (dockCrane) {
        dockCrane.position.set(-0.1, 0.27, 0);
        dockCrane.rotation.y = 0;
        group.add(dockCrane);
    }

    function update(time, delta, scale) {
        const length = THREE.MathUtils.clamp(reach / scale, 0.9, 8);
        jetty.scale.x = length + 0.7;
        posts.forEach((post) => (post.visible = post.position.x < length));
        lamp.material.opacity = 0.55 + Math.max(0, Math.sin(time * 3)) * 0.45;
        // Two moored along the pier, one sailing slow loops in front of the harbor.
        // A big ship lies alongside the pier head, out in deep water, under the crane's arm.
        const moored = port ? [[-0.9, -0.75], [Math.max(0.1, length - 0.6), 0.62]] : [[0.1, 0.62], [Math.max(0.1, length - 0.6), -0.62]];
        moored.forEach(([x, z], i) => {
            const roll = port && i === 0 ? 0.3 : 1; // big ships barely rock
            boats[i].position.set(x, Math.sin(time * 2 + i) * 0.03 * roll, z);
            boats[i].rotation.set(Math.sin(time * 1.6 + i) * 0.06 * roll, 0, Math.sin(time * 1.9 + i) * 0.05 * roll);
        });
        if (dockCrane) {
            // The crane lifts a container up and down onto the ship
            dockCrane.userData.hook.position.y = 0.55 + (Math.sin(time * 0.9) + 1) * 0.15;
        }
        const a = time * (port ? 0.12 : 0.3);
        const sailing = boats[2];
        const [rx, rz] = port ? [1.2, 2.6] : [0.8, 1.9];
        const centre = port ? -3.2 : -1.5;
        sailing.position.set(centre + Math.cos(a) * rx, Math.sin(time * 2.2) * 0.03 * (port ? 0.3 : 1), Math.sin(a) * rz);
        sailing.rotation.set(0, Math.atan2(-Math.cos(a) * rz, -Math.sin(a) * rx), Math.sin(time * 1.7) * (port ? 0.015 : 0.06));
    }

    return { group, update, y: SEA };
}

/* -------------------------------------------------------------- fish */

/** A round, cute fish facing +x: big shiny eyes, pink cheeks, fins and a wiggly tail. */
function cuteFish(g, color) {
    const fishy = new THREE.Group();
    const skin = toon(color, g);
    const belly = toon(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55), g);
    const white = toon(0xffffff, g);
    const dark = toon(0x2b2d42, g);
    const cheek = toon(0xff9fb5, g);
    const fin = new THREE.MeshToonMaterial({ color, gradientMap: g, transparent: true, side: THREE.DoubleSide });

    fishy.add(
        mesh(new THREE.SphereGeometry(0.22, 18, 14).scale(1.25, 1, 0.82), skin),
        mesh(new THREE.SphereGeometry(0.2, 16, 12).scale(1.1, 0.72, 0.8), belly, [0.02, -0.07, 0]),
        mesh(new THREE.CircleGeometry(0.1, 12, 0, Math.PI), fin, [-0.02, 0.19, 0]),
    );
    [-1, 1].forEach((side) => {
        fishy.add(
            mesh(new THREE.SphereGeometry(0.07, 12, 10), white, [0.15, 0.05, side * 0.13]),
            mesh(new THREE.SphereGeometry(0.042, 10, 8), dark, [0.185, 0.05, side * 0.16]),
            mesh(new THREE.SphereGeometry(0.015, 6, 6), white, [0.21, 0.07, side * 0.185]),
            mesh(new THREE.SphereGeometry(0.035, 8, 6).scale(1, 0.6, 0.5), cheek, [0.14, -0.04, side * 0.165]),
            mesh(new THREE.SphereGeometry(0.06, 8, 6).scale(1.3, 0.35, 1), fin, [-0.02, -0.08, side * 0.17]),
        );
    });
    const tailShape = new THREE.Shape([[0, 0], [-0.24, 0.17], [-0.18, 0], [-0.24, -0.17]].map(([x, y]) => new THREE.Vector2(x, y)));
    const tail = mesh(new THREE.ShapeGeometry(tailShape), fin, [-0.24, 0, 0]);
    fishy.add(tail);
    fishy.userData.tail = tail;

    return fishy;
}

function fish(g) {
    const group = new THREE.Group();
    const ringGeometry = new THREE.RingGeometry(0.12, 0.2, 24).rotateX(-Math.PI / 2);
    const dropGeometry = new THREE.SphereGeometry(0.035, 6, 6);
    const jumpers = [0xffa94d, 0x74c0fc, 0xf783ac].map((color, i) => {
        const body = cuteFish(g, color);
        const spot = new THREE.Group();
        const splash = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
        const rings = [-0.55, 0.55].map((x) => {
            const ring = mesh(ringGeometry, splash(), [x, 0.01, 0]);
            spot.add(ring);
            return ring;
        });
        // A few droplets thrown up where it leaves the water
        const drops = [0, 1, 2, 3].map((k) => {
            const drop = mesh(dropGeometry, splash());
            drop.userData.angle = (k / 4) * Math.PI * 2 + 0.4;
            spot.add(drop);
            return drop;
        });
        spot.position.set([-0.9, 0.7, 0.1][i], 0, [0.2, -0.5, 0.8][i]);
        spot.rotation.y = [0.2, 2.6, -0.9][i];
        spot.scale.setScalar(2.4);
        spot.add(body);
        group.add(spot);

        return { body, rings, drops, offset: i * 1.13 };
    });

    function update(time) {
        jumpers.forEach(({ body, rings, drops, offset }) => {
            const p = ((time + offset) % 3.4) / 3.4;
            const jump = p / 0.32;                                     // in the air for the first third
            body.visible = jump < 1;
            if (jump < 1) {
                body.position.set(-0.55 + jump * 1.1, Math.sin(jump * Math.PI) * 0.8, 0);
                body.rotation.z = Math.cos(jump * Math.PI) * 0.8;
                body.userData.tail.rotation.y = Math.sin(time * 18) * 0.5;
            }
            // A splash ring where it leaves the water and where it dives back in
            [0, 0.32].forEach((at, k) => {
                const t = ((p - at + 1) % 1) / 0.3;
                const ring = rings[k];
                ring.visible = t < 1;
                if (t < 1) {
                    ring.scale.setScalar(0.6 + t * 1.8);
                    ring.material.opacity = (1 - t) * 0.85;
                }
            });
            const t = p / 0.2;
            drops.forEach((drop) => {
                drop.visible = t < 1;
                if (t < 1) {
                    const { angle } = drop.userData;
                    drop.position.set(-0.55 + Math.cos(angle) * t * 0.25, Math.sin(t * Math.PI) * 0.3, Math.sin(angle) * t * 0.25);
                    drop.material.opacity = 1 - t * 0.6;
                }
            });
        });
    }

    return { group, update, y: SEA };
}

/* ------------------------------------------------------------ surfer */

function surfer(g) {
    const group = new THREE.Group();
    const rider = new THREE.Group();
    const parts = [
        mesh(new THREE.CapsuleGeometry(0.07, 0.6, 4, 8).rotateZ(Math.PI / 2).scale(1, 0.35, 1.3), toon(0xffd166, g), [0, 0.02, 0]),
        mesh(new THREE.CapsuleGeometry(0.07, 0.2, 4, 8).rotateZ(0.25), toon(0xff6b6b, g), [0, 0.27, 0]),
        mesh(new THREE.SphereGeometry(0.075, 8, 8), toon(0xe9b98f, g), [-0.04, 0.48, 0]),
        mesh(new THREE.CapsuleGeometry(0.03, 0.34, 4, 6).rotateX(Math.PI / 2), toon(0xe9b98f, g), [0, 0.32, 0]),
    ];
    rider.add(...parts);
    const foam = mesh(new THREE.CapsuleGeometry(0.12, 1.4, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.45, 1), toon(0xffffff, g), [0, 0, 0.18]);
    const wave = new THREE.Group();
    wave.add(rider, foam);
    wave.scale.setScalar(1.5);
    group.add(wave);
    const materials = [...parts, foam].map((part) => part.material);

    // Rides the wave along the coast, fades out at the end of the run, and paddles back for the next
    function update(time) {
        const p = (time * 0.12) % 1;
        const x = -2 + p * 4;
        const fade = Math.min(1, p / 0.12, (1 - p) / 0.12);
        rider.position.set(x, 0.06 + Math.sin(time * 3) * 0.05, Math.sin(p * Math.PI * 2) * 0.25);
        rider.rotation.set(Math.sin(time * 2.4) * 0.12, Math.cos(p * Math.PI * 2) * -0.3, 0);
        foam.position.x = x - 0.4;
        foam.scale.set(0.8 + fade * 0.4, 1, 1);
        materials.forEach((material) => (material.opacity = fade));
    }

    return { group, update, y: SEA };
}

const BUILDERS = { rhino, harbor, fish, surfer };

/** How far the spot looks out on the water before the beach starts, in the direction it faces. */
function reachOf(spot) {
    const start = toLocal(spot.lng, spot.lat);
    const direction = new THREE.Vector3(Math.cos(spot.heading), 0, -Math.sin(spot.heading));
    let distance = 0;
    while (distance < 2 && !onLand(start.clone().addScaledVector(direction, distance))) {
        distance += 0.005;
    }

    return Math.max(0, distance - 0.2); // the sandy bevel starts before the outline
}

/**
 * All the animated life; call `update` every frame with a function giving the world size of
 * one screen pixel at a point (it depends on the distance: close up, perspective is strong).
 */
export function buildLife(gradientMap) {
    const group = new THREE.Group();
    const things = SPOTS.map((spot) => {
        const thing = BUILDERS[spot.kind](gradientMap, { reach: spot.reach ?? reachOf(spot), port: spot.port });
        thing.group.position.copy(toLocal(spot.lng, spot.lat, thing.y));
        thing.group.rotation.y = spot.heading;
        group.add(thing.group);

        return thing;
    });

    let last = 0;
    function update(time, pixelSizeAt, unitPixels) {
        const delta = Math.min(0.05, Math.max(0, time - last));
        last = time;
        things.forEach((thing) => {
            const scale = pixelSizeAt(thing.group.position) * unitPixels;
            thing.group.scale.setScalar(scale);
            thing.update(time, delta, scale);
        });
    }

    return { group, update };
}
