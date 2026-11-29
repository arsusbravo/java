<?php

namespace App\Admin\Resources;

use App\Admin\Column;
use App\Admin\Field;
use App\Admin\Resource;
use App\Models;
use App\Support\RichText;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class DestinationResource extends Resource
{
    public static string $model = Models\Destination::class;

    public static string $key = 'destinations';

    public static string $label = 'Destinations';

    public static string $singular = 'Destination';

    public static string $icon = 'MapPin';

    public static string $group = 'Places';

    public static array $search = ['name', 'description'];

    public static array $with = ['region', 'types'];

    public static string $sort = 'order';

    public static string $direction = 'asc';

    public function fields(): array
    {
        return [
            Field::text('name')->required(),
            Field::slug(),
            Field::belongsTo('region_id', Models\Region::class)->required(),
            Field::number('order', 'Sort Order')->default(0)->help('Lower numbers are listed first.'),
            Field::boolean('is_featured', 'Featured'),
            Field::belongsToMany('types', Models\DestinationType::class, 'Types')
                ->help('What kind of trip it suits. Pick as many as apply.'),
            Field::html('description'),
            Field::text('best_time_to_visit', 'Best Time to Visit')->placeholder('e.g. April - October'),
            Field::text('average_cost', 'Average Cost')->placeholder('e.g. $50-100/day'),
            Field::decimal('latitude')->rules(['between:-90,90']),
            Field::decimal('longitude')->rules(['between:-180,180']),
            Field::image('featured_image'),
            Field::text('image_alt', 'Image description (alt text)')
                ->rules(['nullable', 'string', 'max:255'])
                ->help('What the photo shows, for Google Images and blind visitors. Example: "Stupas of Borobudur Temple at sunrise". Empty uses the name.'),
            Field::gallery(),
            Field::text('meta_title', 'Meta Title')->wide(),
            Field::textarea('meta_description', 'Meta Description'),
        ];
    }

    public function columns(): array
    {
        return [
            Column::make('featured_image', 'Image', 'image'),
            Column::make('name')->sortable(),
            Column::make('region.name', 'Region'),
            Column::make('types', 'Types')->value(fn ($destination) => $destination->types->pluck('name')->implode(', ')),
            Column::make('is_featured', 'Featured', 'boolean')->sortable()->toggleable(),
            Column::make('order', 'Order', 'number')->sortable(),
            Column::make('views_count', 'Views', 'number')->sortable(),
        ];
    }

    public function filters(): array
    {
        return [
            'region_id' => Models\Region::ordered()->pluck('name', 'id')->all(),
            'is_featured' => [1 => 'Featured', 0 => 'Not featured'],
            'types' => Models\DestinationType::ordered()->pluck('name', 'id')->all(),
        ];
    }

    public function applyFilter(Builder $query, string $name, mixed $value): void
    {
        if ($name === 'types') {
            $query->whereHas('types', fn ($types) => $types->whereKey($value));

            return;
        }

        parent::applyFilter($query, $name, $value);
    }

    public function importColumns(): array
    {
        return [
            'name' => 'Required. The name of the place.',
            'region' => 'Required. Province name or slug, e.g. "Central Java" or "central-java".',
            'types' => 'Destination types, by name or slug, separated by "|", e.g. "Heritage & History|Culture & Arts".',
            'description' => 'Required. HTML, e.g. "<p>First paragraph.</p><h2>Getting there</h2><p>…</p>". Cleaned like text from the admin editor.',
            'latitude' => 'Decimal degrees, e.g. -7.6079.',
            'longitude' => 'Decimal degrees, e.g. 110.2038.',
            'best_time_to_visit' => 'e.g. April - October.',
            'average_cost' => 'e.g. $20-50/day.',
            'is_featured' => 'yes or no (empty is no).',
            'order' => 'Sort order, a whole number (empty is 0).',
            'slug' => 'URL name. Empty makes it from the name. Places whose slug already exists are skipped.',
            'meta_title' => 'SEO title.',
            'meta_description' => 'SEO description.',
        ];
    }

    public function importExample(): array
    {
        return [
            [
                'name' => 'Candi Sewu',
                'region' => 'Central Java',
                'types' => 'Heritage & History|Culture & Arts',
                'description' => '<p>The second largest Buddhist temple complex in Java, just north of Prambanan.</p><h2>Why go</h2><p>Quieter than its famous neighbour, with <strong>249 temples</strong> around a central hall.</p>',
                'latitude' => '-7.7437',
                'longitude' => '110.4925',
                'best_time_to_visit' => 'April - October',
                'average_cost' => '$5-15/day',
                'is_featured' => 'no',
                'order' => '10',
                'slug' => '',
                'meta_title' => 'Candi Sewu Temple, Central Java',
                'meta_description' => 'Visit Candi Sewu, the quiet Buddhist temple complex next to Prambanan.',
            ],
            [
                'name' => 'Pantai Klayar',
                'region' => 'east-java',
                'types' => 'beach-islands',
                'description' => '<p>A white-sand beach near Pacitan with a natural sea fountain between the rocks.</p><ul><li>Come at low tide</li><li>Bring sandals for the rocks</li></ul>',
                'latitude' => '-8.2236',
                'longitude' => '110.9455',
                'best_time_to_visit' => 'May - September',
                'average_cost' => '',
                'is_featured' => 'yes',
                'order' => '',
                'slug' => 'klayar-beach',
                'meta_title' => '',
                'meta_description' => '',
            ],
        ];
    }

    public function importRow(array $row): bool
    {
        $regions = once(fn () => Models\Region::query()->get());
        $types = once(fn () => Models\DestinationType::query()->get());
        $find = fn ($models, string $value) => $models->first(
            fn ($model) => strcasecmp($model->name, $value) === 0 || strcasecmp($model->slug, $value) === 0,
        );

        $row['slug'] = filled($row['slug'] ?? null) ? Str::slug($row['slug']) : Str::slug($row['name'] ?? '');
        $row['description'] = (string) RichText::sanitize($row['description'] ?? null);
        $row['is_featured'] = strtolower($row['is_featured'] ?? '');
        $typeNames = array_values(array_filter(array_map('trim', preg_split('/[|,]/', $row['types'] ?? ''))));

        Validator::make($row, [
            'name' => ['required', 'string', 'max:255'],
            'region' => ['required', 'string', function ($attribute, $value, $fail) use ($find, $regions) {
                if (! $find($regions, $value)) {
                    $fail("Unknown region \"{$value}\". Use one of: {$regions->pluck('name')->implode(', ')}.");
                }
            }],
            'types' => ['nullable', 'string', function ($attribute, $value, $fail) use ($find, $types, $typeNames) {
                $unknown = array_filter($typeNames, fn ($name) => ! $find($types, $name));
                if ($unknown) {
                    $fail('Unknown type "'.implode('", "', $unknown)."\". Use: {$types->pluck('name')->implode(', ')}.");
                }
            }],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'description' => ['required', 'string'],
            'best_time_to_visit' => ['nullable', 'string', 'max:255'],
            'average_cost' => ['nullable', 'string', 'max:255'],
            'is_featured' => ['nullable', 'in:yes,no,1,0,true,false'],
            'order' => ['nullable', 'integer'],
            'slug' => ['required', 'max:191'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string'],
        ], [
            'slug.required' => 'The name needs letters or numbers to make a URL from.',
            'description.required' => 'The description is required (HTML, e.g. <p>…</p>).',
        ])->validate();

        if (Models\Destination::query()->where('slug', $row['slug'])->exists()) {
            return false;
        }

        $destination = Models\Destination::create([
            'name' => $row['name'],
            'slug' => $row['slug'],
            'region_id' => $find($regions, $row['region'])->id,
            'description' => $row['description'],
            'latitude' => filled($row['latitude'] ?? null) ? $row['latitude'] : null,
            'longitude' => filled($row['longitude'] ?? null) ? $row['longitude'] : null,
            'best_time_to_visit' => ($row['best_time_to_visit'] ?? '') ?: null,
            'average_cost' => ($row['average_cost'] ?? '') ?: null,
            'is_featured' => in_array($row['is_featured'], ['yes', '1', 'true'], true),
            'order' => (int) ($row['order'] ?? 0),
            'meta_title' => ($row['meta_title'] ?? '') ?: null,
            'meta_description' => ($row['meta_description'] ?? '') ?: null,
        ]);

        $destination->types()->sync(collect($typeNames)->map(fn ($name) => $find($types, $name)->id)->unique()->all());

        return true;
    }

    public function publicUrl(Model $model): ?string
    {
        return route('destinations.show', [$model->region->slug, $model->slug]);
    }
}
