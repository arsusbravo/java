// Home hero loader: starts the 3D story right away (a spinning-globe loader shows meanwhile),
// or drops the loader for the plain hero when there will be no 3D. three.js is only
// downloaded here, as a separate chunk.

const hero = document.querySelector('[data-java-hero]');
const dataElement = document.getElementById('java-map-data');

function supportsWebGL2() {
    try {
        return !!document.createElement('canvas').getContext('webgl2');
    } catch {
        return false;
    }
}

/** No 3D after all: the plain hero (heading and province cards on the sky) instead of the loader. */
function plainHero() {
    hero.classList.remove('is-loading', 'is-3d', 'is-ready');
}

function boot() {
    // Someone who already scrolled past the hero shouldn't have the page jump under them
    if (window.scrollY > window.innerHeight * 0.5) {
        return plainHero();
    }

    let data;
    try {
        data = JSON.parse(dataElement.textContent);
    } catch {
        return plainHero();
    }
    if (!data.regions?.length) {
        return plainHero();
    }

    // A very slow connection shouldn't leave people looking at the loader forever
    const giveUp = setTimeout(() => !hero.classList.contains('is-3d') && plainHero(), 15000);

    import('./scene.js')
        .then(({ start }) => {
            clearTimeout(giveUp);
            if (hero.classList.contains('is-loading')) {
                start(hero, data);
            }
        })
        .catch((error) => {
            console.error('3D hero could not start', error);
            plainHero();
        });
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (hero && dataElement && !reducedMotion && supportsWebGL2()) {
    boot();
} else if (hero) {
    plainHero();
}
