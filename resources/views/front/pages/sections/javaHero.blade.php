{{--
    Home hero: a cute 3D globe that dives into Java, then a scroll story where the
    provinces pop up one by one (resources/js/java-hero). While the 3D loads it shows a
    little spinning globe; without WebGL or with reduced motion it is a plain hero on the
    same sky, with the provinces as cards.
--}}
<section id="home" class="java-hero" data-java-hero aria-label="Discover Java">
    <div class="java-hero__stage">
        <div class="java-hero__sky" aria-hidden="true"></div>

        {{-- Shown until the 3D map is ready (main.js drops it when there will be no 3D) --}}
        <div class="java-hero__loader" data-hero-loader role="status">
            <span class="java-loader__globe" aria-hidden="true"><span class="java-loader__cloud"></span></span>
            <span class="java-loader__text">Flying to Java<span aria-hidden="true" class="java-loader__dots"><i>.</i><i>.</i><i>.</i></span></span>
        </div>
        <script>
            // Before the first paint: show the loader at once when the 3D map is going to load
            (function (hero) {
                try {
                    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && scrollY < innerHeight * 0.5) {
                        hero.classList.add('is-loading');
                        // Should the script never run (blocked, offline), fall back to the plain hero
                        setTimeout(function () {
                            if (!hero.classList.contains('is-3d')) {
                                hero.classList.remove('is-loading');
                            }
                        }, 20000);
                    }
                } catch (e) {}
            })(document.currentScript.closest('[data-java-hero]'));
        </script>
        <div class="java-hero__canvas" data-canvas></div>
        <div class="java-hero__whoosh" data-whoosh aria-hidden="true"></div>

        {{-- Heading --}}
        <div class="java-hero__intro" data-intro>
            <div class="max-w-4xl px-6 text-center java-hero__content">
                <span class="java-chip mb-6 java-hero__chip">🌅 Welcome to Paradise</span>
                <h1 class="font-playfair text-5xl md:text-7xl font-black mb-6 leading-tight java-hero__title">
                    Discover the <span class="text-java-accent">Magic</span><br>of Java Island
                </h1>
                <p class="text-lg md:text-2xl mb-10 font-light max-w-3xl mx-auto leading-relaxed java-hero__lead">
                    Ancient temples, smoking volcanoes, quiet beaches and lively cities: explore Java one province at a time.
                </p>
                <div class="flex flex-col sm:flex-row gap-4 justify-center items-center java-hero__actions">
                    <a href="#destinations" class="group inline-flex items-center gap-3 px-9 py-4 bg-java-accent hover:bg-java-accent/90 text-white rounded-full font-semibold transition-all duration-300 hover:-translate-y-1 shadow-xl">
                        <span>Explore Destinations</span>
                        <svg class="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7l5 5m0 0l-5 5m5-5H6"/></svg>
                    </a>
                    <a href="{{ route('trip-planner') }}" class="java-hero__ghost inline-flex items-center gap-2 px-9 py-4 bg-white/15 backdrop-blur-md hover:bg-white/25 text-white rounded-full font-semibold transition-all duration-300 border-2 border-white/40">
                        <span aria-hidden="true">🧭</span>
                        <span>Plan my trip</span>
                    </a>
                </div>

                {{-- Provinces: cards in the photo hero, a list for screen readers and Google in 3D mode --}}
                <ul class="java-hero__provinces" aria-label="Provinces of Java">
                    @foreach($javaMap['regions'] as $region)
                        <li>
                            <a href="{{ $region['url'] }}" class="java-province-card">
                                @if($region['image'])<img src="{{ $region['image'] }}" alt="" loading="lazy">@endif
                                <span><strong>{{ $region['name'] }}</strong> <small>{{ $region['count'] }} {{ Str::plural('place', $region['count']) }}</small></span>
                            </a>
                        </li>
                    @endforeach
                </ul>
            </div>
        </div>

        {{-- Scroll story: the province now on stage --}}
        <aside class="java-panel" data-panel aria-live="polite" hidden>
            <p class="java-panel__step" data-panel-step></p>
            <h2 class="font-playfair text-2xl md:text-3xl font-bold" data-panel-name></h2>
            <p class="java-panel__blurb" data-panel-blurb></p>
            <div class="java-panel__places" data-panel-places></div>
            <div class="java-panel__actions">
                <button type="button" class="java-btn java-btn--accent" data-panel-zoom>Zoom in</button>
                <a href="{{ route('destinations.index') }}" class="java-btn" data-panel-link>All places →</a>
            </div>
        </aside>

        <nav class="java-dots" data-dots aria-label="Provinces" hidden></nav>

        <button type="button" class="java-back" data-back hidden>← Back to the tour</button>
        <div class="java-card" data-card role="dialog" aria-modal="false" aria-label="Place" hidden></div>

        <a href="#after-hero" class="java-skip" data-skip hidden>Skip ↓</a>
        <div class="java-scroll-hint" data-scroll-hint aria-hidden="true" hidden>
            <span>Scroll to explore</span>
            <span class="java-scroll-hint__mouse"><span></span></span>
        </div>
    </div>
</section>
<span id="after-hero"></span>

<script type="application/json" id="java-map-data">@json($javaMap)</script>

<style>
    /* dvh: on phones 100vh is taller than the screen while the address bar shows, which cut off the panel */
    .java-hero { position: relative; height: 100vh; height: 100dvh; min-height: 560px; background: #a8c5ff; }
    .java-hero.is-3d { height: 760vh; }
    .java-hero__stage { position: sticky; top: 0; height: 100vh; height: 100dvh; min-height: 560px; overflow: hidden; }
    .java-hero__sky { position: absolute; inset: 0;
        background: radial-gradient(ellipse at 50% 110%, #ffd9a8 0%, #ffb4a2 22%, #a8c5ff 55%, #6c8fe0 100%); }

    /* Loader: a little toy globe spinning while three.js and the map load */
    .java-hero__loader { position: absolute; inset: 0; z-index: 6; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 1.4rem; transition: opacity .6s ease; }
    .java-hero.is-loading .java-hero__loader { display: flex; }
    .java-hero.is-ready .java-hero__loader { opacity: 0; pointer-events: none; }
    .java-loader__globe { position: relative; width: 110px; height: 110px; border-radius: 50%; border: 4px solid #fff;
        background: radial-gradient(circle at 18% 30%, #b9e8a2 0 13%, transparent 14%), radial-gradient(circle at 55% 62%, #b9e8a2 0 17%, transparent 18%),
                    radial-gradient(circle at 82% 26%, #b9e8a2 0 9%, transparent 10%), radial-gradient(circle at 70% 85%, #ffb26b 0 6%, transparent 7%), #8ec9ff;
        background-size: 220px 110px; animation: java-loader-spin 3.2s linear infinite, java-loader-bob 1.6s ease-in-out infinite;
        box-shadow: inset -14px -10px 0 rgba(14,42,71,.12), inset 10px 10px 0 rgba(255,255,255,.35), 0 14px 30px rgba(14,42,71,.25); }
    .java-loader__cloud { position: absolute; top: 50%; left: 50%; width: 34px; height: 14px; margin: -7px 0 0 -17px; border-radius: 999px; background: #fff;
        box-shadow: 8px -6px 0 -1px #fff, -6px -4px 0 -2px #fff; animation: java-loader-orbit 2.4s linear infinite; }
    .java-loader__text { color: #1f3a5f; font: 600 1.05rem/1 Poppins, sans-serif; text-shadow: 0 0 12px rgba(255,255,255,.9); }
    .java-loader__dots i { font-style: normal; display: inline-block; animation: java-loader-dot 1.2s ease-in-out infinite; }
    .java-loader__dots i:nth-child(2) { animation-delay: .15s; }
    .java-loader__dots i:nth-child(3) { animation-delay: .3s; }
    @keyframes java-loader-spin { to { background-position: -220px 0; } }
    @keyframes java-loader-bob { 50% { translate: 0 -8px; } }
    @keyframes java-loader-orbit { from { transform: rotate(0deg) translateX(74px) rotate(0deg); } to { transform: rotate(360deg) translateX(74px) rotate(-360deg); } }
    @keyframes java-loader-dot { 0%, 60%, 100% { translate: 0 0; } 30% { translate: 0 -6px; } }
    /* The heading waits for the 3D intro, which fades it in */
    .java-hero.is-loading:not(.is-3d) .java-hero__intro { visibility: hidden; }
    /* isolate: the pins' inline z-index (set by three.js) stays inside the map, under the card and panel */
    .java-hero__canvas { position: absolute; inset: 0; opacity: 0; transition: opacity .9s ease; isolation: isolate; }
    .java-hero.is-ready .java-hero__canvas { opacity: 1; }
    .java-hero__canvas canvas { display: block; }
    .java-hero__whoosh { position: absolute; inset: -10%; pointer-events: none; opacity: 0;
        background: radial-gradient(circle at 30% 40%, #fff 0 18%, transparent 19%), radial-gradient(circle at 65% 55%, #fff 0 22%, transparent 23%),
                    radial-gradient(circle at 45% 70%, #fff 0 20%, transparent 21%), radial-gradient(circle at 80% 25%, #fff 0 15%, transparent 16%),
                    radial-gradient(circle at 15% 75%, #fff 0 16%, transparent 17%), #fff; filter: blur(6px); }

    .java-hero__intro { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding-top: 4rem; color: #1f3a5f; z-index: 5; }
    .java-hero.is-3d .java-hero__intro { align-items: flex-start; padding-top: 7.5rem; pointer-events: none; }
    .java-hero.is-3d .java-hero__intro a { pointer-events: auto; }
    /* Over the bright sky and toy sea: dark text with a soft white glow */
    .java-hero__title, .java-hero__lead { text-shadow: 0 0 2px #fff, 0 0 18px rgba(255,255,255,.95), 0 0 36px rgba(255,255,255,.8); }
    .java-hero__lead { font-weight: 500; }
    .java-hero .java-hero__ghost { background: rgba(255,255,255,.92); color: #1f3a5f; border-color: #fff; box-shadow: 0 8px 20px rgba(14,42,71,.15); }
    .java-chip { display: inline-block; padding: .45rem 1.1rem; border-radius: 999px; background: rgba(255,255,255,.9); color: #e67e22; font-weight: 600; font-size: .875rem; box-shadow: 0 6px 18px rgba(0,0,0,.12); }

    .java-hero__provinces { display: flex; flex-wrap: wrap; justify-content: center; gap: .6rem; margin-top: 2.5rem; }
    .java-province-card { display: inline-flex; align-items: center; gap: .55rem; padding: .3rem .9rem .3rem .3rem; border-radius: 999px; background: rgba(255,255,255,.92); color: #1f2d3d; font-size: .875rem; box-shadow: 0 6px 16px rgba(0,0,0,.15); transition: transform .2s ease; }
    .java-province-card:hover { transform: translateY(-2px) scale(1.03); }
    .java-province-card img { width: 2.1rem; height: 2.1rem; border-radius: 999px; object-fit: cover; }
    .java-province-card small { color: #6b7280; margin-left: .25rem; }
    .java-hero.is-3d .java-hero__provinces { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

    /* Pins on the map (CSS2D): chubby teardrop markers whose point sits on the spot */
    .java-pin { --size: 74px; position: relative; display: flex; flex-direction: column; align-items: center; gap: .35rem; border: 0; background: none; padding: 6px 10px 0; cursor: pointer; pointer-events: auto; transform-origin: 50% 100%; }
    .java-pin--place { --size: 58px; }
    .java-pin__body { display: block; padding-bottom: calc(var(--size) * .2); transform-origin: 50% 100%; transition: scale .25s ease; }
    .java-marker { position: relative; display: block; width: var(--size); height: var(--size); border-radius: 50% 50% 50% 0; rotate: -45deg;
        background: var(--pin); border: 3px solid #fff;
        box-shadow: inset -7px 7px 0 rgba(255,255,255,.3), inset 7px -8px 0 rgba(0,0,0,.13), 0 8px 16px rgba(14,42,71,.3);
        transition: box-shadow .2s ease, filter .2s ease; }
    .java-marker__photo { position: absolute; inset: 20%; border-radius: 50%; rotate: 45deg; background: #fff3e0 center/cover; box-shadow: 0 0 0 2px rgba(255,255,255,.9); overflow: hidden; }
    .java-marker__photo::after { content: ''; position: absolute; top: 9%; left: 16%; width: 34%; height: 20%; border-radius: 50%; background: rgba(255,255,255,.55); rotate: -25deg; }
    .java-pin__shadow { position: absolute; left: 50%; bottom: -4px; translate: -50% 0; width: calc(var(--size) * .62); height: calc(var(--size) * .17); border-radius: 50%; background: rgba(14,42,71,.28); filter: blur(2px); pointer-events: none; }
    .java-pin__tag { padding: .22rem .75rem; border-radius: 999px; background: #fff; color: #1f2d3d; font: 600 .8rem/1.3 Poppins, sans-serif; white-space: nowrap; box-shadow: 0 4px 10px rgba(0,0,0,.15); }
    .java-pin__tag small { color: #e67e22; font-weight: 700; margin-left: .3rem; }
    .java-pin__count { position: absolute; top: -9px; right: -9px; rotate: 45deg; min-width: 24px; height: 24px; padding: 0 5px; border-radius: 999px; background: #fff; color: #1f2d3d; border: 2px solid var(--pin); font: 800 .75rem/20px Poppins, sans-serif; text-align: center; box-shadow: 0 3px 6px rgba(0,0,0,.15); }

    /* Pop in once with a squishy bounce, then stay still so the pins are easy to click */
    .java-pin.is-shown { animation: java-pin-pop .6s cubic-bezier(.34,1.56,.64,1) both; }
    .java-pin.is-hidden { opacity: 0; scale: 0; pointer-events: none; transition: opacity .25s, scale .25s; }
    .java-pin.is-small .java-pin__body { scale: .72; }
    .java-pin.is-small .java-pin__tag small { display: none; }
    .java-pin.is-active .java-pin__body { scale: 1.12; }
    .java-pin.is-active .java-marker { box-shadow: inset -5px 5px 0 rgba(255,255,255,.28), inset 5px -6px 0 rgba(0,0,0,.12), 0 0 0 6px rgba(255,255,255,.65), 0 8px 18px rgba(14,42,71,.3); }
    .java-pin.is-dim { opacity: .35; }
    /* Close pins can overlap: the one under the mouse comes to the front (three.js sets z-index inline) */
    .java-pin:hover, .java-pin:focus-visible { z-index: 1000000 !important; }
    /* Hover glows instead of growing, so the pin never moves away from the mouse */
    .java-pin:hover .java-marker, .java-pin:focus-visible .java-marker { filter: brightness(1.08) saturate(1.1); box-shadow: inset -5px 5px 0 rgba(255,255,255,.28), inset 5px -6px 0 rgba(0,0,0,.12), 0 0 0 6px rgba(255,209,102,.75), 0 8px 18px rgba(14,42,71,.3); }
    .java-pin:focus-visible { outline: none; }
    .java-pin--place .java-pin__tag { position: absolute; bottom: calc(100% + 2px); left: 50%; translate: -50% 0; opacity: 0; transform: translateY(4px); transition: opacity .2s, transform .2s; font-size: .72rem; pointer-events: none; }
    .java-pin--place:hover .java-pin__tag, .java-pin--place:focus-visible .java-pin__tag { opacity: 1; transform: none; }
    @keyframes java-pin-pop { 0% { scale: .2 0; opacity: 0 } 45% { scale: 1.15 .85; opacity: 1 } 70% { scale: .92 1.1 } 100% { scale: 1 } }
    .java-list { margin-top: .75rem; display: flex; flex-direction: column; gap: .4rem; max-height: 280px; overflow-y: auto; }
    .java-list button { width: 100%; display: flex; align-items: center; gap: .7rem; padding: .4rem; border-radius: 1rem; text-align: left; font-weight: 600; font-size: .9rem; color: #1f2d3d; transition: background .2s; }
    .java-list button:hover, .java-list button:focus-visible { background: #fff4e6; }
    .java-list__photo { width: 44px; height: 44px; flex: none; border-radius: 999px; background: #ffe3c2 center/cover; border: 2px solid #fff; box-shadow: 0 3px 8px rgba(0,0,0,.15); }
    .java-list__arrow { margin-left: auto; color: #e67e22; }
    /* Only `scale`/`rotate`: three.js positions the pins with `transform`, which an animated transform would override */
    @keyframes java-pop { 0% { scale: 0; opacity: 0 } 60% { scale: 1.15; opacity: 1 } 100% { scale: 1 } }

    /* Province panel */
    .java-panel { position: absolute; z-index: 6; right: 2rem; top: 50%; translate: 0 -50%; width: min(360px, 90vw); padding: 1.4rem; border-radius: 1.75rem; background: rgba(255,255,255,.94); color: #1f2d3d; box-shadow: 0 20px 50px rgba(14,42,71,.25); animation: java-pop .5s cubic-bezier(.34,1.56,.64,1) both; }
    .java-panel__step { color: #e67e22; font-weight: 600; font-size: .8rem; text-transform: uppercase; letter-spacing: .06em; }
    .java-panel__blurb { margin-top: .4rem; color: #4b5563; font-size: .9rem; line-height: 1.5; }
    .java-panel__places { display: grid; grid-template-columns: repeat(4, 1fr); gap: .5rem; margin-top: 1rem; }
    .java-panel__places a { display: block; text-align: center; font-size: .68rem; line-height: 1.2; color: #374151; }
    .java-panel__places img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 1rem; margin-bottom: .25rem; box-shadow: 0 4px 10px rgba(0,0,0,.12); transition: transform .2s; }
    .java-panel__places a:hover img { transform: scale(1.06) rotate(-2deg); }
    .java-panel__actions { display: flex; gap: .5rem; margin-top: 1.1rem; flex-wrap: wrap; }
    .java-btn { display: inline-flex; align-items: center; padding: .55rem 1.1rem; border-radius: 999px; font-weight: 600; font-size: .85rem; background: #eef2f7; color: #1f2d3d; transition: transform .2s; }
    .java-btn:hover { transform: translateY(-2px); }
    .java-btn--accent { background: #e67e22; color: #fff; }

    .java-dots { position: absolute; z-index: 6; left: 1.5rem; top: 50%; translate: 0 -50%; display: flex; flex-direction: column; gap: .7rem; }
    .java-dots button { width: 14px; height: 14px; border-radius: 999px; background: rgba(255,255,255,.55); border: 2px solid #fff; transition: all .3s cubic-bezier(.34,1.56,.64,1); }
    .java-dots button[aria-current="true"] { background: #e67e22; transform: scale(1.35); }

    .java-back { position: absolute; z-index: 7; left: 50%; top: 6.5rem; translate: -50% 0; padding: .6rem 1.3rem; border-radius: 999px; background: #fff; color: #1f2d3d; font-weight: 600; box-shadow: 0 8px 20px rgba(0,0,0,.15); }
    .java-card { position: absolute; z-index: 8; left: 50%; bottom: 2rem; translate: -50% 0; width: min(380px, 92vw); border-radius: 1.75rem; overflow: hidden; background: #fff; color: #1f2d3d; box-shadow: 0 24px 60px rgba(14,42,71,.35); animation: java-pop .45s cubic-bezier(.34,1.56,.64,1) both; }
    .java-card img { width: 100%; height: 170px; object-fit: cover; }
    .java-card__body { padding: 1.1rem 1.25rem 1.25rem; }
    .java-card__close { position: absolute; top: .6rem; right: .6rem; width: 2.2rem; height: 2.2rem; border-radius: 999px; background: rgba(255,255,255,.95); font-size: 1.1rem; box-shadow: 0 4px 10px rgba(0,0,0,.15); }

    .java-skip { position: absolute; z-index: 7; right: 1.5rem; bottom: 1.5rem; padding: .45rem 1rem; border-radius: 999px; background: rgba(255,255,255,.85); color: #1f2d3d; font-size: .8rem; font-weight: 600; }
    .java-scroll-hint { position: absolute; z-index: 5; left: 50%; bottom: 1.75rem; translate: -50% 0; display: flex; flex-direction: column; align-items: center; gap: .5rem; color: #fff; font-size: .8rem; font-weight: 600; text-shadow: 0 2px 8px rgba(0,0,0,.3); transition: opacity .4s; }
    .java-scroll-hint__mouse { width: 24px; height: 38px; border: 2px solid #fff; border-radius: 999px; display: flex; justify-content: center; }
    .java-scroll-hint__mouse span { width: 4px; height: 8px; margin-top: 6px; border-radius: 4px; background: #fff; animation: java-scroll 1.6s ease-in-out infinite; }
    @keyframes java-scroll { 0% { transform: translateY(0); opacity: 1 } 100% { transform: translateY(12px); opacity: 0 } }

    @media (max-width: 767px) {
        /* Phones in 3D: just the heading on top and two compact buttons at the bottom, so the island shows in between */
        .java-hero.is-3d .java-hero__intro { padding-top: 5.5rem; }
        .java-hero.is-3d .java-hero__content { height: 100%; display: flex; flex-direction: column; padding-bottom: 3.6rem; }
        .java-hero.is-3d .java-hero__chip, .java-hero.is-3d .java-hero__lead { display: none; }
        .java-hero.is-3d .java-hero__title { font-size: clamp(1.75rem, 8.4vw, 2.4rem); line-height: 1.15; margin: 0; }
        .java-hero.is-3d .java-hero__actions { margin-top: auto; flex-direction: row; flex-wrap: wrap; gap: .5rem; }
        .java-hero.is-3d .java-hero__actions a { padding: .65rem 1.1rem; font-size: .875rem; gap: .4rem; border-width: 0; box-shadow: 0 6px 16px rgba(14,42,71,.18); }
        .java-hero.is-3d .java-hero__actions svg { display: none; }
        .java-scroll-hint { bottom: .9rem; }
        .java-scroll-hint__mouse { display: none; }
        .java-dots { gap: .55rem; }
        .java-dots button { width: 11px; height: 11px; }
        .java-panel { right: .75rem; left: .75rem; width: auto; top: auto; bottom: .75rem; translate: none; padding: 1rem 1.1rem; }
        .java-panel__blurb { display: none; }
        .java-panel h2, .java-panel h3 { font-size: 1.35rem; line-height: 1.2; }
        .java-panel__places { gap: .4rem; margin-top: .7rem; }
        .java-panel__places a { font-size: .62rem; }
        .java-panel__places span { overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
        .java-panel__places img { border-radius: .8rem; }
        .java-panel__actions { margin-top: .75rem; }
        /* The panel already says "Province 4 of 6"; the dots would only run into it */
        .java-hero:has([data-panel]:not([hidden])) .java-dots { display: none; }
        .java-dots { left: .6rem; }
        .java-pin { --size: 56px; }
        .java-pin--place { --size: 46px; }
        .java-pin__tag { font-size: .7rem; }
        .java-skip { bottom: .6rem; right: .75rem; }
        .java-hero:has([data-panel]:not([hidden])) .java-skip, .java-hero:has([data-card]:not([hidden])) .java-skip { display: none; }
        .java-card { bottom: .75rem; }
    }
</style>
