<?php

use App\Http\Controllers\HomeController;
use App\Models\Destination;
use App\Models\DestinationType;
use App\Models\Region;
use Database\Seeders\DatabaseSeeder;

beforeEach(function () {
    $this->seed(DatabaseSeeder::class);
});

/** @return array{regions: array<int, array<string, mixed>>, destinations: array<int, array<string, mixed>>} */
function javaMapData(string $html): array
{
    preg_match('#<script type="application/json" id="java-map-data">(.*?)</script>#s', $html, $match);

    return json_decode($match[1], true, flags: JSON_THROW_ON_ERROR);
}

test('the home hero keeps its heading, buttons and SEO with the 3D map', function () {
    $html = $this->get('/')
        ->assertOk()
        ->assertSee('<h1', false)
        ->assertSee('Magic')
        ->assertSee('Explore Destinations')
        ->assertSee(route('trip-planner'), false)
        ->assertSee('data-java-hero', false)
        ->assertSee('data-hero-loader', false)                   // shown while the 3D loads
        ->assertDontSee('java-hero__poster', false)              // no photo behind the hero any more
        ->assertSee('resources/js/java-hero/main.js', false)
        ->assertDontSee('Watch Video')                            // there was never a video
        ->getContent();

    expect(ldOfType($html, 'WebSite'))->not->toBeNull();
});

test('provinces come in admin order with their places, centre and photo', function () {
    Region::where('slug', 'east-java')->update(['sort_order' => 0]);
    Region::where('slug', '!=', 'east-java')->increment('sort_order', 10);

    $map = javaMapData($this->get('/')->getContent());
    $ordered = Region::ordered()->whereHas('destinations', fn ($query) => $query->whereNotNull('latitude'))->pluck('slug')->all();

    expect(array_column($map['regions'], 'slug'))->toBe($ordered)
        ->and($map['regions'][0]['slug'])->toBe('east-java');

    $eastJava = collect($map['regions'])->firstWhere('slug', 'east-java');
    $places = Destination::whereHas('region', fn ($query) => $query->where('slug', 'east-java'))->whereNotNull('latitude')->get();
    expect($eastJava['count'])->toBe($places->count())
        ->and($eastJava['lat'])->toEqualWithDelta((float) $places->avg('latitude'), 0.001)
        ->and($eastJava['bounds']['minLng'])->toBe((float) $places->min('longitude'))
        ->and($eastJava['url'])->toBe(route('destinations.region', 'east-java'));
});

test('places carry their links and leave out ones without coordinates', function () {
    $place = Destination::with('region')->where('slug', 'yogyakarta')->firstOrFail();
    Destination::create(['region_id' => $place->region_id, 'name' => 'Somewhere unmapped', 'slug' => 'somewhere-unmapped']);

    $map = javaMapData($this->get('/')->getContent());
    $yogya = collect($map['destinations'])->firstWhere('slug', 'yogyakarta');

    expect(collect($map['destinations'])->pluck('slug'))->not->toContain('somewhere-unmapped')
        ->and($yogya['url'])->toBe(route('destinations.show', [$place->region->slug, 'yogyakarta']))
        ->and($yogya['hotelsUrl'])->toBe(route('destinations.hotels', [$place->region->slug, 'yogyakarta']))
        ->and($yogya['lat'])->toBe((float) $place->latitude)
        ->and($yogya['region'])->toBe($place->region->slug);
});

test('every province is also a plain link, for Google, screen readers and the fallback', function () {
    $response = $this->get('/');

    Region::ordered()->whereHas('destinations')->get()->each(
        fn (Region $region) => $response->assertSee('href="'.route('destinations.region', $region->slug).'" class="java-province-card"', false)
    );
});

test('the data in the map is safe to embed', function () {
    Destination::where('slug', 'yogyakarta')->update(['name' => 'Yogya</script><script>alert(1)</script>']);
    cache()->flush();

    $html = $this->get('/')->getContent();

    expect($html)->not->toContain('</script><script>alert(1)')
        ->and(collect(javaMapData($html)['destinations'])->pluck('name'))->toContain('Yogya</script><script>alert(1)</script>');
});

test('the mobile menu links to real pages', function () {
    $html = $this->get('/about')->getContent();
    preg_match('#<div id="mobile-menu".*?</div>#s', $html, $menu);

    expect($menu[0])->not->toContain('href="#')
        ->and($menu[0])->toContain(route('destinations.index'), route('contact'));
});

test('each place gets one map icon from its most telling category', function () {
    $type = fn (string $slug) => DestinationType::firstOrCreate(['slug' => $slug], ['name' => $slug]);
    $temple = Destination::where('slug', 'yogyakarta')->firstOrFail();
    $temple->types()->sync([$type('city-life')->id, $type('heritage-history')->id]);
    $mall = Destination::whereNotNull('latitude')->where('slug', '!=', 'yogyakarta')->firstOrFail();
    $mall->types()->sync([$type('shopping')->id, $type('culinary')->id]);
    $city = Destination::whereNotNull('latitude')->whereNotIn('id', [$temple->id, $mall->id])->firstOrFail();
    $city->types()->sync([$type('city-life')->id, $type('shopping')->id, $type('beach-islands')->id]);
    $plain = Destination::whereNotNull('latitude')->whereNotIn('id', [$temple->id, $mall->id, $city->id])->firstOrFail();
    $plain->types()->sync([]);

    $places = collect(javaMapData($this->get('/')->getContent())['destinations'])->keyBy('slug');

    expect($places[$temple->slug]['icon'])->toBe('temple')
        ->and($places[$mall->slug]['icon'])->toBe('shop')
        ->and($places[$city->slug]['icon'])->toBe('city')
        ->and($places[$plain->slug]['icon'])->toBeNull()
        ->and(array_values(HomeController::MAP_ICONS))->each->toBeIn(['temple', 'beach', 'mountain', 'shop', 'food', 'culture', 'city', 'nature']);
});

test('the cached map never hands https links to an http visitor', function () {
    $this->get('https://localhost/')->assertOk();

    $map = javaMapData($this->get('http://localhost/')->getContent());

    expect($map['regions'][0]['url'])->toStartWith('http://localhost/')
        ->and($map['destinations'][0]['url'])->toStartWith('http://localhost/');
});
