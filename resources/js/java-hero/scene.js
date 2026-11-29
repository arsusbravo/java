// The 3D hero: an intro flight from a spinning globe down to Java, then a scroll story
// where the provinces pop up one by one, and a click-to-zoom view of a province's places.
import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { landmark } from './landmarks.js';
import { buildScenery, hash } from './scenery.js';
import { buildLife, SPOTS as LIFE_SPOTS } from './life.js';
import { clusterPin, dotButton, PIN_COLORS, placePin, regionPin, renderCard, renderList, renderPanel, showPin } from './ui.js';
import { animateGlobe, animateIsland, buildGlobe, buildIsland, GROUND, JAVA_FACING_ROTATION, toLocal, toonGradient } from './world.js';

/** Share of the hero's scroll for the opening view, and where the closing overview starts. */
const INTRO_END = 0.07;
const OUTRO_START = 0.88;
const SEEN_KEY = 'javaHero.introSeen';

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (a, b, t) => {
    const x = clamp01((t - a) / (b - a));

    return x * x * (3 - 2 * x);
};
const ease = {
    out: (t) => 1 - Math.pow(1 - t, 3),
    in: (t) => t * t * t,
    backOut: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
};

function storage(action, key) {
    try {
        return action === 'get' ? localStorage.getItem(key) : localStorage.setItem(key, '1');
    } catch {
        return null;
    }
}

export function start(hero, data) {
    const $ = (selector) => hero.querySelector(selector);
    const container = $('[data-canvas]');
    const ui = {
        intro: $('[data-intro]'),
        panel: $('[data-panel]'),
        dots: $('[data-dots]'),
        back: $('[data-back]'),
        card: $('[data-card]'),
        skip: $('[data-skip]'),
        hint: $('[data-scroll-hint]'),
        whoosh: $('[data-whoosh]'),
    };
    const isMobile = () => window.innerWidth < 768;

    hero.classList.add('is-3d');
    ui.intro.style.opacity = '0';

    /* ------------------------------------------------------- renderer */

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.append(renderer.domElement);

    const labels = new CSS2DRenderer();
    Object.assign(labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    container.append(labels.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xb8d4f5, 18, 46);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.005, 200);

    // The little landmark models get their own scene, drawn over the terrain so a volcano never swallows one
    const landmarkScene = new THREE.Scene();
    [scene, landmarkScene].forEach((target) => {
        const sunLight = new THREE.DirectionalLight(0xffe4c4, 2.2);
        sunLight.position.set(5, 10, 7);
        target.add(new THREE.HemisphereLight(0xfff1e0, 0x7fb3d5, 1.6), sunLight);
    });

    const gradientMap = toonGradient();
    const globe = buildGlobe(gradientMap);
    const island = buildIsland(gradientMap, data);
    island.visible = false;
    scene.add(globe, island);

    // Rhino, harbors, jumping fish and surfers: only while a province is zoomed in
    // (drawn with the landmark models, over the terrain: the beach's bevel would bury the piers)
    const life = buildLife(gradientMap);
    life.group.visible = false;

    /* ---------------------------------------------------------- pins */

    const regions = data.regions.map((region, index) => {
        const color = PIN_COLORS[index % PIN_COLORS.length];
        const element = regionPin(region, color);
        const label = new CSS2DObject(element);
        label.center.set(0.5, 1);
        label.position.copy(toLocal(region.lng, region.lat, GROUND));
        island.add(label);
        element.addEventListener('click', () => focusOn(index));

        const { minLng, maxLng, minLat, maxLat } = region.bounds;
        // The whole-province zoom slides north a little when life belongs to it (Jakarta's harbor)
        const viewNorth = Math.max(0, ...LIFE_SPOTS.filter((spot) => spot.region === region.slug).map((spot) => spot.viewNorth));

        return {
            viewNorth,
            region,
            element,
            color,
            center: toLocal((minLng + maxLng) / 2, (minLat + maxLat) / 2),
            span: Math.max(maxLng - minLng, maxLat - minLat),
            places: data.destinations.filter((place) => place.region === region.slug),
            placePins: null,
        };
    });

    const dots = regions.map((entry, index) => {
        const dot = dotButton(entry.region, () => scrollToStep(index));
        ui.dots.append(dot);

        return dot;
    });

    /* -------------------------------------------------------- camera */

    function fitDistance(width) {
        const vertical = THREE.MathUtils.degToRad(camera.fov) / 2;
        const horizontal = Math.atan(Math.tan(vertical) * camera.aspect);

        return width / 2 / Math.tan(horizontal);
    }

    function pose(target, distance, elevationDegrees) {
        const elevation = THREE.MathUtils.degToRad(elevationDegrees);

        return {
            target,
            position: target.clone().add(new THREE.Vector3(0, Math.sin(elevation) * distance, Math.cos(elevation) * distance)),
        };
    }

    function overviewPose(withHeading) {
        const distance = THREE.MathUtils.clamp(fitDistance(isMobile() ? 8.5 : 11.6), 9, 42);
        const target = new THREE.Vector3(0, 0, withHeading ? -distance * 0.13 : 0.15);

        return pose(target, distance * (withHeading ? 1 : 1.04), 52);
    }

    function regionPose(entry) {
        const distance = THREE.MathUtils.clamp(entry.span * 2.4 + 2.6, 3.6, 7.5) * (isMobile() ? 1.35 : 1);
        const target = entry.center.clone();
        if (isMobile()) {
            target.z += distance * 0.2; // the panel covers the bottom of the screen
        } else {
            target.x += distance * 0.2; // the panel covers the right side
        }

        return pose(target, distance, 54);
    }

    /** Close enough that the province's places (or the group zoomed into) fill about two thirds of the screen. */
    function focusPose(entry) {
        const { minLng, maxLng, minLat, maxLat } = focusBounds ?? entry.region.bounds;
        const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        const share = isMobile() ? 0.62 : 0.66;
        const forWidth = fitDistance((maxLng - minLng) / share);
        const forHeight = (maxLat - minLat) / share / 2 / vertical / Math.sin(THREE.MathUtils.degToRad(60));
        const distance = THREE.MathUtils.clamp(Math.max(forWidth, forHeight), 0.05, 6);

        // Aim at the island's surface, not sea level: very close up, sea level is inside the island
        return pose(toLocal((minLng + maxLng) / 2, (minLat + maxLat) / 2 + (focusBounds ? 0 : entry.viewNorth), GROUND), distance, 60);
    }

    const cameraNow = { position: new THREE.Vector3(0, 1.4, 17), target: new THREE.Vector3() };

    function placeCamera() {
        camera.position.copy(cameraNow.position);
        camera.lookAt(cameraNow.target);
    }

    /* --------------------------------------------------------- intro */

    let mode = 'intro';
    let introProgress = 0;
    let introDuration = storage('get', SEEN_KEY) ? 1.8 : 5.4;

    function playIntro(delta) {
        introProgress = clamp01(introProgress + delta / introDuration);
        const t = introProgress;

        if (t < 0.72) {
            globe.visible = true;
            island.visible = false;
            const turn = ease.out(clamp01(t / 0.55));
            globe.rotation.y = JAVA_FACING_ROTATION - (1 - turn) * Math.PI * 2.4;
            globe.rotation.x = -0.127 * turn; // bring Java (7° south) to the middle

            if (t < 0.55) {
                cameraNow.position.lerpVectors(new THREE.Vector3(0, 1.4, 17), new THREE.Vector3(0, 0.1, 8.5), turn);
            } else {
                const dive = ease.in(clamp01((t - 0.55) / 0.17));
                cameraNow.position.lerpVectors(new THREE.Vector3(0, 0.1, 8.5), new THREE.Vector3(0, 0, 3.4), dive);
            }
            cameraNow.target.set(0, 0, 0);
        } else {
            globe.visible = false;
            island.visible = true;
            const land = ease.out(clamp01((t - 0.72) / 0.28));
            const end = overviewPose(true);
            const startPosition = end.target.clone().add(new THREE.Vector3(0, end.position.distanceTo(end.target) * 2.1, 0.5));
            cameraNow.position.lerpVectors(startPosition, end.position, land);
            cameraNow.target.copy(end.target);
            island.userData.land.scale.y = Math.max(0.05, ease.backOut(clamp01((t - 0.74) / 0.22)));
        }

        ui.whoosh.style.opacity = String(t < 0.72 ? smooth(0.6, 0.72, t) : 1 - smooth(0.72, 0.87, t));
        ui.intro.style.opacity = String(smooth(0.8, 1, t));
        placeCamera();

        if (t >= 1) {
            mode = 'story';
            storage('set', SEEN_KEY);
            island.userData.land.scale.y = 1;
            ui.whoosh.style.opacity = '0';
            ui.dots.hidden = false;
            ui.skip.hidden = false;
            ui.hint.hidden = false;
        }
    }

    // Scrolling during the intro skips to the landing
    window.addEventListener('scroll', () => {
        if (mode === 'intro' && window.scrollY > 10) {
            introProgress = Math.max(introProgress, 0.66);
            introDuration = Math.min(introDuration, 1.4);
        }
    }, { passive: true });

    /* --------------------------------------------------------- story */

    let step = null;
    const totalScroll = () => Math.max(1, hero.offsetHeight - window.innerHeight);
    const progress = () => clamp01(-hero.getBoundingClientRect().top / totalScroll());
    const stepSize = (OUTRO_START - INTRO_END) / regions.length;

    function stepFor(p) {
        if (p < INTRO_END) {
            return -1;
        }
        if (p >= OUTRO_START) {
            return regions.length;
        }

        return Math.min(regions.length - 1, Math.floor((p - INTRO_END) / stepSize));
    }

    /** Scroll position of a stop: -1 the opening view, 0…n-1 a province, n the closing overview. */
    function stopTop(index) {
        const heroTop = hero.getBoundingClientRect().top + window.scrollY;
        let share;
        if (index < 0) {
            share = 0;
        } else if (index >= regions.length) {
            share = OUTRO_START + (1 - OUTRO_START) * 0.25;
        } else {
            share = INTRO_END + (index + 0.5) * stepSize;
        }

        return Math.round(heroTop + share * totalScroll());
    }

    let gliding = null;
    let glideStarted = 0;

    function scrollToStep(index) {
        gliding = stopTop(index);
        glideStarted = performance.now();
        window.scrollTo({ top: gliding, behavior: 'smooth' });
    }

    /** Still gliding towards a stop? (Gives up after a while: the scrollbar or a link may have moved the page.) */
    function isGliding() {
        if (gliding !== null && (Math.abs(window.scrollY - gliding) < 2 || performance.now() - glideStarted > 1200)) {
            gliding = null;
        }

        return gliding !== null;
    }

    /* ------------------------------------------- one province per scroll */

    // However hard someone scrolls, each gesture (wheel flick, swipe, key) moves one stop.
    // Before the first stop and after the last one, the page scrolls normally.
    const GESTURE_GAP_MS = 220;    // a pause this long starts a new gesture
    const MIN_STEP_MS = 650;       // and stops never come faster than this
    let lastWheel = 0;
    let gestureUsed = false;
    let lastStepAt = 0;

    function inStory() {
        const top = hero.getBoundingClientRect().top;

        return top <= 1 && top > -totalScroll() + 1;
    }

    function currentStop() {
        const p = progress();
        const exact = [-1, ...regions.map((_, i) => i), regions.length].reduce((best, index) =>
            Math.abs(stopTop(index) - window.scrollY) < Math.abs(stopTop(best) - window.scrollY) ? index : best, -1);

        return p >= OUTRO_START ? regions.length : exact;
    }

    /** Should a scroll in this direction (1 down, -1 up) be held to one stop? */
    function holds(direction) {
        if (mode === 'intro' || mode === 'focus') {
            return true;
        }
        if (!inStory() && !(window.scrollY <= stopTop(-1) + 1 && direction > 0)) {
            return false;
        }
        const stop = currentStop();

        return !(stop >= regions.length && direction > 0) && !(stop <= -1 && direction < 0);
    }

    function move(direction) {
        const now = performance.now();
        if (now - lastStepAt < MIN_STEP_MS || isGliding()) {
            return;
        }
        lastStepAt = now;

        if (mode === 'intro') {
            introProgress = Math.max(introProgress, 0.66);
            introDuration = Math.min(introDuration, 1.4);
            return;
        }
        if (mode === 'focus') {
            goBack();
            return;
        }
        const next = Math.max(-1, Math.min(regions.length, currentStop() + direction));
        scrollToStep(next);
    }

    window.addEventListener('wheel', (event) => {
        if (Math.abs(event.deltaY) < 2 || event.ctrlKey) {
            return;
        }
        const direction = Math.sign(event.deltaY);
        const now = performance.now();
        if (now - lastWheel > GESTURE_GAP_MS && !isGliding()) {
            gestureUsed = false;
        }
        lastWheel = now;

        // The rest of a flick that already moved one stop (its momentum) is swallowed
        if (gestureUsed) {
            event.preventDefault();
            return;
        }
        if (!holds(direction)) {
            return;
        }
        event.preventDefault();
        gestureUsed = true;
        move(direction);
    }, { passive: false });

    let touchStartY = null;
    let touchHeld = false;
    window.addEventListener('touchstart', (event) => {
        touchStartY = event.touches[0].clientY;
        touchHeld = false;
    }, { passive: true });
    window.addEventListener('touchmove', (event) => {
        if (touchStartY === null) {
            return;
        }
        const dragged = touchStartY - event.touches[0].clientY;
        if (Math.abs(dragged) < 6) {
            return;
        }
        touchHeld = touchHeld || holds(Math.sign(dragged));
        if (touchHeld) {
            event.preventDefault();
        }
    }, { passive: false });
    window.addEventListener('touchend', (event) => {
        const dragged = touchStartY === null ? 0 : touchStartY - event.changedTouches[0].clientY;
        if (touchHeld && Math.abs(dragged) > 40) {
            move(Math.sign(dragged));
        }
        touchStartY = null;
    }, { passive: true });

    document.addEventListener('keydown', (event) => {
        const keys = { ArrowDown: 1, PageDown: 1, ' ': 1, ArrowUp: -1, PageUp: -1 };
        const direction = keys[event.key];
        if (!direction || event.target.closest?.('a, button, input, textarea, select, [contenteditable]') || !holds(direction)) {
            return;
        }
        event.preventDefault();
        move(direction);
    });

    function setGlow(entry, padding = 0.45) {
        const glow = island.userData.spot;
        glow.userData.target = entry ? 0.4 : 0;
        if (entry) {
            glow.position.x = entry.center.x;
            glow.position.z = entry.center.z;
            glow.userData.radius = entry.span / 2 + padding;
        }
    }

    function showStep(next) {
        step = next;
        const all = next >= regions.length;
        regions.forEach((entry, index) => {
            const visible = all || index <= next;
            showPin(entry.element, visible);
            entry.element.classList.toggle('is-active', index === next);
            entry.element.classList.toggle('is-small', visible && !all && index < next);
        });
        dots.forEach((dot, index) => dot.setAttribute('aria-current', index === next ? 'true' : 'false'));

        const entry = regions[next];
        setGlow(entry);
        ui.panel.hidden = !entry;
        if (entry) {
            renderPanel(ui.panel, entry.region, entry.places, next, regions.length);
            // Replay the panel's pop
            ui.panel.style.animation = 'none';
            void ui.panel.offsetWidth;
            ui.panel.style.animation = '';
        }
        ui.hint.hidden = next >= 0;
    }

    ui.panel.querySelector('[data-panel-zoom]').addEventListener('click', () => step >= 0 && step < regions.length && focusOn(step));

    /* --------------------------------------------------------- focus */

    let focused = null;
    let focusScroll = 0;
    let focusBounds = null; // zoomed into a group of places inside the province
    let bubbles = [];       // group bubbles now on the map
    const placeLayer = new THREE.Group();
    const landmarkLayer = new THREE.Group(); // little 3D models next to the markers
    island.add(placeLayer);
    landmarkScene.add(landmarkLayer, life.group);
    let scenery = null; // roads, trees and houses of the zoomed-in view

    function clearScenery() {
        if (scenery) {
            island.remove(scenery.group);
            scenery.dispose();
            scenery = null;
        }
    }

    /** Fresh countryside sized for where the camera is heading, around the markers in `groups`. */
    function addScenery(entry, groups) {
        clearScenery();
        const goal = focusPose(entry);
        const { clientWidth: width, clientHeight: height } = container;
        const perPixel = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * goal.position.distanceTo(goal.target)) / height;
        const spots = groups.map((group) => {
            const places = group.map((i) => entry.places[i]);
            const lng = places.reduce((sum, place) => sum + place.lng, 0) / places.length;
            const lat = places.reduce((sum, place) => sum + place.lat, 0) / places.length;

            return toLocal(lng, lat, 0);
        });
        scenery = buildScenery({
            gradientMap,
            spots,
            target: goal.target,
            perPixel,
            width,
            height,
            seed: hash(entry.region.slug + JSON.stringify(focusBounds)),
            now: time,
        });
        island.add(scenery.group);
    }

    /** Each place's pin stands right on its real spot; the camera zooms in far enough to give them room. */
    function buildPlacePins(entry) {
        return entry.places.map((place) => {
            const element = placePin(place, entry.color);
            element.addEventListener('click', (event) => {
                event.stopPropagation();
                openCard(place);
            });
            const label = new CSS2DObject(element);
            label.center.set(0.5, 1);
            label.position.copy(toLocal(place.lng, place.lat, GROUND));
            placeLayer.add(label);

            return { element };
        });
    }

    /** Palms, boats and clouds would look giant this close: they step aside while zoomed in. */
    function showScenery(visible) {
        const { palmGroup, boats, clouds } = island.userData;
        palmGroup.visible = visible;
        clouds.visible = visible;
        boats.forEach((b) => (b.visible = visible));
    }

    function focusOn(index) {
        const entry = regions[index];
        if (focused && focused !== entry) {
            hidePlaces(focused);
        }
        focused = entry;
        focusScroll = window.scrollY;
        entry.placePins ??= buildPlacePins(entry);

        regions.forEach((other) => {
            if (other === entry) {
                showPin(other.element, false);
            } else {
                other.element.classList.add('is-dim');
            }
        });
        focusBounds = null;
        mode = 'focus';
        layoutPins();
        setGlow(entry, 0.04);
        showScenery(false);
        ui.panel.hidden = true;
        ui.back.hidden = false;
        updateBack();
    }

    function updateBack() {
        ui.back.textContent = focusBounds ? `← All of ${focused.region.name}` : '← Back to the tour';
        ui.back.setAttribute('aria-label', focusBounds ? `Show all of ${focused.region.name}` : `Leave ${focused.region.name} and go back to the tour`);
    }

    /** Pixel position of each place as seen from where the camera is heading. */
    function screenSpots(places) {
        const goal = focusPose(focused);
        const probe = camera.clone();
        probe.position.copy(goal.position);
        probe.lookAt(goal.target);
        probe.updateMatrixWorld();
        const { clientWidth: width, clientHeight: height } = container;

        return places.map((place) => {
            const point = toLocal(place.lng, place.lat, GROUND).project(probe);

            return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height };
        });
    }

    /**
     * Shows each place's pin on its real spot. Places too close to tell apart become one
     * bubble with a count, like on a map; clicking it zooms into them.
     */
    function layoutPins() {
        const entry = focused;
        bubbles.forEach((bubble) => placeLayer.remove(bubble));
        bubbles = [];
        landmarkLayer.clear();

        const spots = screenSpots(entry.places);
        const radius = isMobile() ? 52 : 64; // about one marker wide
        const grouped = new Set();
        const groups = [];
        spots.forEach((spot, i) => {
            if (grouped.has(i)) {
                return;
            }
            const group = [i];
            grouped.add(i);
            spots.forEach((other, j) => {
                if (!grouped.has(j) && Math.hypot(other.x - spot.x, other.y - spot.y) < radius) {
                    group.push(j);
                    grouped.add(j);
                }
            });
            groups.push(group);
        });

        addScenery(entry, groups);

        let delay = 250;
        const reveal = (element, places) => {
            setTimeout(() => focused === entry && showPin(element, true), delay);
            addLandmark(places, delay);
            delay += 60;
        };
        groups.forEach((group) => {
            if (group.length === 1) {
                reveal(entry.placePins[group[0]].element, [entry.places[group[0]]]);
                return;
            }
            group.forEach((i) => showPin(entry.placePins[i].element, false));
            const places = group.map((i) => entry.places[i]);
            const element = clusterPin(places, entry.color);
            element.addEventListener('click', (event) => {
                event.stopPropagation();
                openGroup(places);
            });
            const bubble = new CSS2DObject(element);
            bubble.center.set(0.5, 1);
            const lng = places.reduce((sum, place) => sum + place.lng, 0) / places.length;
            const lat = places.reduce((sum, place) => sum + place.lat, 0) / places.length;
            bubble.position.copy(toLocal(lng, lat, GROUND));
            placeLayer.add(bubble);
            bubbles.push(bubble);
            reveal(element, places);
        });
    }

    /**
     * A small model of what the place is (temple, shop, beach…) beside its marker.
     * A bubble gets one model, of the kind most of its places share.
     */
    function addLandmark(places, delay) {
        const kinds = places.map((place) => place.icon).filter(Boolean);
        const kind = kinds.sort((a, b) => kinds.filter((k) => k === b).length - kinds.filter((k) => k === a).length)[0];
        const model = kind && landmark(kind, gradientMap);
        if (!model) {
            return;
        }
        const lng = places.reduce((sum, place) => sum + place.lng, 0) / places.length;
        const lat = places.reduce((sum, place) => sum + place.lat, 0) / places.length;
        model.userData = { ...model.userData, spot: toLocal(lng, lat, GROUND), bornAt: time + delay / 1000 + 0.1 };
        model.scale.setScalar(0.0001);
        landmarkLayer.add(model);
    }

    /** World size of one screen pixel at a point (farther away, each pixel covers more). */
    function pixelSizeAt(point) {
        return (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.position.distanceTo(point)) / container.clientHeight;
    }

    /** World size of one screen pixel where the camera is looking now. */
    function pixelSize() {
        return (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.position.distanceTo(cameraNow.target)) / container.clientHeight;
    }

    /** Keeps the models the same size on screen at any zoom, just right of the marker's point. */
    function updateLandmarks() {
        if (!landmarkLayer.children.length) {
            return;
        }
        const pixels = isMobile() ? 40 : 52;
        const perPixel = pixelSize();
        const size = pixels * perPixel;
        landmarkLayer.children.forEach((model) => {
            const grow = ease.backOut(clamp01((time - model.userData.bornAt) / 0.5));
            const scale = model.userData.size; // bigger models stand a little further from the marker
            model.scale.setScalar(Math.max(0.0001, size * scale * grow));
            model.position.copy(model.userData.spot);
            model.position.x += (isMobile() ? 40 : 54) * perPixel * (1 + (scale - 1) * 0.6);
            model.position.y += 4 * perPixel; // leaning back, the rear edge would dip into the ground
        });
    }

    /** Zoom into a bubble's places, or list them when they can't be told apart even up close. */
    function openGroup(places) {
        const distance = (pose) => pose.position.distanceTo(pose.target);
        const before = focusBounds;
        const now = distance(focusPose(focused));
        const pad = 0.003;
        focusBounds = {
            minLng: Math.min(...places.map((place) => place.lng)) - pad,
            maxLng: Math.max(...places.map((place) => place.lng)) + pad,
            minLat: Math.min(...places.map((place) => place.lat)) - pad,
            maxLat: Math.max(...places.map((place) => place.lat)) + pad,
        };

        if (distance(focusPose(focused)) < now * 0.75) {
            closeCard();
            setGlow(null); // this close, the province glow would fill the whole screen
            layoutPins();
            updateBack();
        } else {
            focusBounds = before;
            renderList(ui.card, places, openCard, closeCard);
        }
    }

    /** One level back: card → whole province → the tour. */
    function goBack() {
        if (!ui.card.hidden) {
            closeCard();
        } else if (focusBounds) {
            focusBounds = null;
            setGlow(focused, 0.04);
            layoutPins();
            updateBack();
        } else {
            leaveFocus();
        }
    }

    function hidePlaces(entry) {
        entry.placePins?.forEach(({ element }) => showPin(element, false));
        landmarkLayer.clear();
        clearScenery();
        bubbles.forEach((bubble) => placeLayer.remove(bubble));
        bubbles = [];
    }

    function leaveFocus() {
        if (!focused) {
            return;
        }
        hidePlaces(focused);
        focused = null;
        focusBounds = null;
        closeCard();
        ui.back.hidden = true;
        regions.forEach((entry) => entry.element.classList.remove('is-dim'));
        showScenery(true);
        mode = 'story';
        showStep(stepFor(progress()));
    }

    ui.back.addEventListener('click', goBack);

    function openCard(place) {
        renderCard(ui.card, place, closeCard);
    }

    function closeCard() {
        ui.card.hidden = true;
        ui.card.replaceChildren();
    }

    renderer.domElement.addEventListener('click', closeCard);
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') {
            return;
        }
        if (!ui.card.hidden || focused) {
            goBack();
        }
    });

    /* ---------------------------------------------------------- loop */

    function followStory(delta) {
        const p = progress();

        if (mode === 'focus' && Math.abs(window.scrollY - focusScroll) > 80) {
            leaveFocus();
        }
        if (mode === 'story') {
            const next = stepFor(p);
            if (next !== step) {
                showStep(next);
            }
        }

        let goal;
        if (mode === 'focus') {
            goal = focusPose(focused);
        } else if (step >= 0 && step < regions.length) {
            goal = regionPose(regions[step]);
        } else {
            goal = overviewPose(step < 0);
        }

        // Glide to the goal, then stop completely, so pins stand still and are easy to click
        const k = 1 - Math.exp(-delta * 3.5);
        cameraNow.position.lerp(goal.position, k);
        cameraNow.target.lerp(goal.target, k);
        if (cameraNow.position.distanceToSquared(goal.position) < 1e-6 && cameraNow.target.distanceToSquared(goal.target) < 1e-6) {
            cameraNow.position.copy(goal.position);
            cameraNow.target.copy(goal.target);
        }
        placeCamera();
        updateLandmarks();
        scenery?.update(time);
        life.group.visible = mode === 'focus';
        if (life.group.visible) {
            life.update(time, pixelSizeAt, isMobile() ? 30 : 40);
        }

        const headingOpacity = mode === 'focus' ? 0 : 1 - smooth(0.012, 0.05, p);
        ui.intro.style.opacity = String(headingOpacity);
        ui.intro.style.visibility = headingOpacity < 0.02 ? 'hidden' : 'visible';
    }

    function resize() {
        const { clientWidth: width, clientHeight: height } = container;
        renderer.setSize(width, height, false);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        labels.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(container);
    resize();

    const clock = new THREE.Clock();
    let time = 0;
    let running = false;
    let firstFrame = true;

    function frame() {
        if (!running) {
            return;
        }
        requestAnimationFrame(frame);
        const delta = Math.min(clock.getDelta(), 0.05);
        time += delta;

        if (globe.visible) {
            animateGlobe(globe, time, delta);
        }
        if (island.visible) {
            animateIsland(island, time, delta);
        }
        if (mode === 'intro') {
            playIntro(delta);
        } else {
            followStory(delta);
        }

        renderer.render(scene, camera);
        if (landmarkLayer.children.length || life.group.visible) {
            renderer.autoClear = false;
            renderer.clearDepth();
            renderer.render(landmarkScene, camera);
            renderer.autoClear = true;
        }
        labels.render(scene, camera);

        if (firstFrame) {
            firstFrame = false;
            hero.classList.add('is-ready');
        }
    }

    // Only animate while the hero is on screen and the tab is visible
    let onScreen = true;
    const setRunning = () => {
        const shouldRun = onScreen && !document.hidden;
        if (shouldRun && !running) {
            running = true;
            clock.getDelta();
            requestAnimationFrame(frame);
        } else if (!shouldRun) {
            running = false;
        }
    };
    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        setRunning();
    }).observe(hero);
    document.addEventListener('visibilitychange', setRunning);
    setRunning();
}
