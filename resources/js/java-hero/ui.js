// HTML pieces of the 3D hero: pins on the map, the province panel and the place card.
// Built with DOM methods (never innerHTML), so names and texts are always plain text.

function el(tag, attributes = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(attributes).forEach(([key, value]) => {
        if (value === null || value === undefined || value === false) {
            return;
        }
        if (key === 'class') {
            node.className = value;
        } else if (key === 'text') {
            node.textContent = value;
        } else {
            node.setAttribute(key, value === true ? '' : value);
        }
    });
    children.filter(Boolean).forEach((child) => node.append(child));

    return node;
}

function photo(className, url) {
    const node = el('span', { class: className, 'aria-hidden': 'true' });
    if (url) {
        node.style.backgroundImage = `url(${JSON.stringify(url)})`;
    }

    return node;
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Pastel marker colours, one per province in admin order. */
export const PIN_COLORS = ['#ff8a65', '#4fa3ff', '#5cc98a', '#ffb84d', '#b48cff', '#ff7eb3'];

/**
 * A chubby teardrop map marker with the photo inside and its point on the spot,
 * plus a soft shadow on the ground. `extra` goes inside the marker (e.g. a count).
 */
function marker(url, color, extra = null) {
    const body = el('span', { class: 'java-pin__body', 'aria-hidden': 'true' }, [
        el('span', { class: 'java-marker' }, [photo('java-marker__photo', url), extra]),
    ]);
    body.style.setProperty('--pin', color);

    return [body, el('span', { class: 'java-pin__shadow', 'aria-hidden': 'true' })];
}

export function regionPin(region, color) {
    return el('button', { type: 'button', class: 'java-pin is-hidden', tabindex: '-1', 'aria-label': `${region.name}: ${plural(region.count, 'place')}. Zoom in` }, [
        el('span', { class: 'java-pin__tag' }, [document.createTextNode(region.name), el('small', { text: String(region.count) })]),
        ...marker(region.image, color),
    ]);
}

export function placePin(place, color) {
    return el('button', { type: 'button', class: 'java-pin java-pin--place is-hidden', tabindex: '-1', 'aria-label': place.name }, [
        el('span', { class: 'java-pin__tag', text: place.name }),
        ...marker(place.image, color),
    ]);
}

export function showPin(pin, shown) {
    if (shown && pin.classList.contains('is-hidden')) {
        pin.classList.remove('is-hidden');
        // Restart the pop animation
        pin.classList.remove('is-shown');
        void pin.offsetWidth;
        pin.classList.add('is-shown');
    } else if (!shown) {
        pin.classList.add('is-hidden');
        pin.classList.remove('is-shown', 'is-active', 'is-small', 'is-dim');
    }
    pin.tabIndex = shown ? 0 : -1;
}

export function renderPanel(panel, region, places, index, total) {
    panel.querySelector('[data-panel-step]').textContent = `Province ${index + 1} of ${total}`;
    panel.querySelector('[data-panel-name]').textContent = region.name;
    panel.querySelector('[data-panel-blurb]').textContent = region.blurb ?? '';
    panel.querySelector('[data-panel-places]').replaceChildren(
        ...places.filter((place) => place.image).slice(0, 4).map((place) =>
            el('a', { href: place.url }, [
                el('img', { src: place.image, alt: place.alt || place.name, loading: 'lazy' }),
                document.createTextNode(place.name),
            ]),
        ),
    );
    const link = panel.querySelector('[data-panel-link]');
    link.href = region.url;
    link.textContent = `All ${plural(region.count, 'place')} →`;
}

export function renderCard(card, place, onClose) {
    const close = el('button', { type: 'button', class: 'java-card__close', 'aria-label': 'Close', text: '✕' });
    close.addEventListener('click', onClose);

    card.replaceChildren(
        place.image ? el('img', { src: place.image, alt: place.alt || place.name }) : null,
        close,
        el('div', { class: 'java-card__body' }, [
            el('h3', { class: 'font-playfair text-2xl font-bold', text: place.name }),
            place.excerpt ? el('p', { class: 'mt-2 text-sm text-gray-600 leading-relaxed', text: place.excerpt }) : null,
            el('div', { class: 'java-panel__actions' }, [
                el('a', { href: place.url, class: 'java-btn java-btn--accent', text: 'View place →' }),
                el('a', { href: place.hotelsUrl, class: 'java-btn', text: 'Hotels nearby' }),
            ]),
        ]),
    );
    card.setAttribute('aria-label', place.name);
    card.hidden = false;
    close.focus({ preventScroll: true });
}

export function dotButton(region, onClick) {
    const button = el('button', { type: 'button', 'aria-label': region.name, title: region.name });
    button.addEventListener('click', onClick);

    return button;
}

/** A bubble for places too close together to show apart: a photo with a count. */
export function clusterPin(places, color) {
    const names = places.map((place) => place.name).join(', ');

    return el('button', { type: 'button', class: 'java-pin java-pin--place java-pin--cluster is-hidden', tabindex: '-1', 'aria-label': `${places.length} places: ${names}. Zoom in` }, [
        el('span', { class: 'java-pin__tag', text: `${places.length} places` }),
        ...marker(places.find((place) => place.image)?.image, color, el('span', { class: 'java-pin__count', text: String(places.length) })),
    ]);
}

/** A card listing places that sit almost on the same spot. */
export function renderList(card, places, onPick, onClose) {
    const close = el('button', { type: 'button', class: 'java-card__close', 'aria-label': 'Close', text: '✕' });
    close.addEventListener('click', onClose);

    card.replaceChildren(
        close,
        el('div', { class: 'java-card__body' }, [
            el('h3', { class: 'font-playfair text-2xl font-bold pr-10', text: `${places.length} places right here` }),
            el('ul', { class: 'java-list' }, places.map((place) => {
                const button = el('button', { type: 'button' }, [
                    photo('java-list__photo', place.image),
                    el('span', { text: place.name }),
                    el('span', { class: 'java-list__arrow', 'aria-hidden': 'true', text: '→' }),
                ]);
                button.addEventListener('click', () => onPick(place));

                return el('li', {}, [button]);
            })),
        ]),
    );
    card.setAttribute('aria-label', `${places.length} places`);
    card.hidden = false;
    close.focus({ preventScroll: true });
}
