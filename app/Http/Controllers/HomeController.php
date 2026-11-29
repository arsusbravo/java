<?php

namespace App\Http\Controllers;

use App\Models\Accommodation;
use App\Models\Article;
use App\Models\Destination;
use App\Models\Region;
use App\Models\Tour;
use App\Support\Seo;
use Illuminate\Support\Facades\Cache;

class HomeController extends Controller
{
    /** How long the 3D map data for the home hero is reused, in seconds. */
    public const JAVA_MAP_CACHE_SECONDS = 600;

    /**
     * Destination type slug → 3D model on the hero map. The first match wins, so the
     * most telling kinds come first (a temple in a city shows the temple, a city with malls its skyline).
     *
     * @var array<string, string>
     */
    public const MAP_ICONS = [
        'heritage-history' => 'temple',
        'city-life' => 'city',
        'beach-islands' => 'beach',
        'mountains-volcanoes' => 'mountain',
        'shopping' => 'shop',
        'culinary' => 'food',
        'culture-arts' => 'culture',
        'nature-adventure' => 'nature',
    ];

    public function index()
    {
        $homeFeaturedArticles = Article::published()
            ->orderBy('published_at', 'desc')
            ->take(3)
            ->get();
        $homeFeaturedDestinations = Destination::where('is_featured', true)
            ->orderBy('created_at', 'desc')
            ->take(3)
            ->get();

        $stats = [
            'destinations' => Destination::count(),
            'articles' => Article::published()->count(),
            'accommodations' => Accommodation::where('status', 'published')->count(),
            'tours' => Tour::where('status', 'published')->count(),
        ];

        // The data holds absolute URLs, so http://, https:// and other hosts each get their own copy
        $javaMap = Cache::remember('home.java_map:'.url('/'), self::JAVA_MAP_CACHE_SECONDS, fn () => $this->javaMap());

        return view('front.pages.home', compact('homeFeaturedArticles', 'homeFeaturedDestinations', 'stats', 'javaMap'));
    }

    public function about()
    {
        return view('front.pages.about');
    }

    /**
     * The little 3D model next to a place on the zoomed-in map, from its most telling category.
     */
    protected function mapIcon(Destination $place): ?string
    {
        $slugs = $place->types->pluck('slug');

        foreach (self::MAP_ICONS as $slug => $icon) {
            if ($slugs->contains($slug)) {
                return $icon;
            }
        }

        return null;
    }

    /**
     * Provinces and places for the 3D map in the home hero, in admin order.
     *
     * @return array{regions: array<int, array<string, mixed>>, destinations: array<int, array<string, mixed>>}
     */
    protected function javaMap(): array
    {
        $regions = Region::ordered()
            ->with(['destinations' => fn ($query) => $query->whereNotNull('latitude')->whereNotNull('longitude')->with('images', 'types')->orderBy('order')->orderBy('name')])
            ->get()
            ->filter(fn (Region $region) => $region->destinations->isNotEmpty())
            ->values();

        $photo = fn (?string $url): ?string => $url && ! str_ends_with(parse_url($url, PHP_URL_PATH) ?? '', '.svg') ? $url : null;

        return [
            'regions' => $regions->map(fn (Region $region) => [
                'slug' => $region->slug,
                'name' => $region->name,
                'url' => route('destinations.region', $region->slug),
                'lat' => round($region->destinations->avg('latitude'), 4),
                'lng' => round($region->destinations->avg('longitude'), 4),
                'bounds' => [
                    'minLat' => (float) $region->destinations->min('latitude'),
                    'maxLat' => (float) $region->destinations->max('latitude'),
                    'minLng' => (float) $region->destinations->min('longitude'),
                    'maxLng' => (float) $region->destinations->max('longitude'),
                ],
                'count' => $region->destinations->count(),
                'image' => $region->image
                    ? image_url($region->image, 'region')
                    : $region->destinations->map(fn ($place) => $photo($place->featured_image_url))->filter()->first(),
                'blurb' => Seo::description($region->meta_description ?: $region->description, 120),
            ])->all(),
            'destinations' => $regions->flatMap(fn (Region $region) => $region->destinations->map(fn (Destination $place) => [
                'slug' => $place->slug,
                'name' => $place->name,
                'region' => $region->slug,
                'lat' => (float) $place->latitude,
                'lng' => (float) $place->longitude,
                'image' => $photo($place->featured_image_url),
                'alt' => $place->featured_image_alt,
                'excerpt' => text_excerpt($place->description, 140),
                'url' => route('destinations.show', [$region->slug, $place->slug]),
                'hotelsUrl' => route('destinations.hotels', [$region->slug, $place->slug]),
                'icon' => $this->mapIcon($place),
            ]))->values()->all(),
        ];
    }
}
