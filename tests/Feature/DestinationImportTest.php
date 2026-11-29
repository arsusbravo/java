<?php

use App\Models\Destination;
use App\Models\DestinationType;
use App\Models\Region;
use App\Models\User;
use App\Support\Csv;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Http\UploadedFile;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->seed(DatabaseSeeder::class);
    $this->actingAs(User::firstOrFail());
});

function csvUpload(string $contents): UploadedFile
{
    return UploadedFile::fake()->createWithContent('places.csv', $contents);
}

test('the destinations list offers the import with its columns', function () {
    $this->get('/admin/destinations')
        ->assertInertia(fn (Assert $page) => $page
            ->where('resource.importable', true)
            ->has('importColumns.name')
            ->has('importColumns.region'));

    $this->get('/admin/tags')->assertInertia(fn (Assert $page) => $page->where('resource.importable', false));
    $this->post('/admin/tags/import')->assertNotFound();
});

test('the example csv downloads and imports cleanly', function () {
    $response = $this->get('/admin/destinations/import/example')->assertOk();

    expect($response->headers->get('content-disposition'))->toContain('destinations-import-example.csv');

    $this->post('/admin/destinations/import', ['file' => csvUpload($response->getContent())])
        ->assertRedirect()
        ->assertSessionHas('success', 'Imported 2 destinations.');

    $sewu = Destination::where('slug', 'candi-sewu')->firstOrFail();
    expect($sewu->region->slug)->toBe('central-java')
        ->and($sewu->types->pluck('slug')->sort()->values()->all())->toBe(['culture-arts', 'heritage-history'])
        ->and($sewu->description)->toStartWith('<p>The second largest')
        ->and($sewu->description)->toContain('<h2>Why go</h2>')->toContain('<strong>249 temples</strong>')
        ->and((float) $sewu->latitude)->toBe(-7.7437)
        ->and($sewu->is_featured)->toBeFalse()
        ->and($sewu->order)->toBe(10);

    $klayar = Destination::where('slug', 'klayar-beach')->firstOrFail();
    expect($klayar->region->slug)->toBe('east-java')
        ->and($klayar->is_featured)->toBeTrue()
        ->and($klayar->order)->toBe(0)
        ->and($klayar->description)->toContain('<li>Come at low tide</li>')
        ->and($klayar->featured_image)->toBeNull();
});

test('places that already exist are skipped', function () {
    $existing = Destination::firstOrFail();
    $csv = Csv::write(['name', 'region', 'description'], [
        ['name' => $existing->name, 'region' => $existing->region->name, 'description' => '<p>Again.</p>'],
        ['name' => 'Kawah Wurung', 'region' => 'East Java', 'description' => '<p>A green crater.</p>'],
    ]);

    $this->post('/admin/destinations/import', ['file' => csvUpload($csv)])
        ->assertSessionHas('success', 'Imported 1 destination. 1 skipped because they already exist.');

    expect(Destination::where('name', $existing->name)->count())->toBe(1);

    $this->post('/admin/destinations/import', ['file' => csvUpload($csv)])
        ->assertSessionHas('info', 'Imported 0 destinations. 2 skipped because they already exist.');
});

test('nothing is imported when a row has an error', function () {
    $count = Destination::count();
    $csv = Csv::write(['name', 'region', 'types', 'latitude', 'description'], [
        ['name' => 'Good Place', 'region' => 'West Java', 'types' => '', 'latitude' => '-6.1', 'description' => '<p>Fine.</p>'],
        ['name' => 'Lost Place', 'region' => 'Bali', 'types' => '', 'latitude' => '', 'description' => '<p>Fine.</p>'],
        ['name' => '', 'region' => 'West Java', 'types' => 'Skiing', 'latitude' => '120', 'description' => '<p>Fine.</p>'],
        ['name' => 'Empty Place', 'region' => 'West Java', 'types' => '', 'latitude' => '', 'description' => '<p> </p>'],
    ]);

    $this->post('/admin/destinations/import', ['file' => csvUpload($csv)])
        ->assertSessionHasErrors(['file', 'rows.3', 'rows.4', 'rows.5']);

    $errors = session('errors')->getBag('default');
    expect($errors->first('rows.3'))->toContain('Row 3:')->toContain('Unknown region "Bali"')
        ->and($errors->first('rows.4'))->toContain('name field is required')->toContain('Unknown type "Skiing"')->toContain('latitude')
        ->and($errors->first('rows.5'))->toContain('The description is required')
        ->and(Destination::count())->toBe($count);
});

test('excel style files with semicolons, a bom and loose headers are read', function () {
    $type = DestinationType::where('slug', 'beach-islands')->firstOrFail();
    $csv = "\xEF\xBB\xBFName;Region;Types;Is Featured;Description\r\nPantai Pangandaran;west-java;Beach & Islands, nature-adventure;YES;\"<p>Calm bay; <a href=\"\"https://example.com\"\" onclick=\"\"x()\"\">link</a></p>\"\r\n;;;;\r\n";

    $this->post('/admin/destinations/import', ['file' => csvUpload($csv)])
        ->assertSessionHas('success', 'Imported 1 destination.');

    $place = Destination::where('slug', 'pantai-pangandaran')->firstOrFail();
    expect($place->region_id)->toBe(Region::where('slug', 'west-java')->value('id'))
        ->and($place->types->pluck('id'))->toContain($type->id)
        ->and($place->types)->toHaveCount(2)
        ->and($place->is_featured)->toBeTrue()
        ->and($place->description)->toContain('Calm bay; <a href="https://example.com"')->not->toContain('onclick');
});

test('the upload must be a csv with known columns and rows', function (string $contents, string $message) {
    $this->post('/admin/destinations/import', ['file' => csvUpload($contents)])
        ->assertSessionHasErrors('file');

    expect(session('errors')->first('file'))->toContain($message);
})->with([
    'unknown column' => ["name,region,colour\nX,West Java,red\n", 'Unknown column "colour"'],
    'image columns' => ["name,region,description,featured_image\nX,West Java,<p>Y</p>,https://example.com/x.jpg\n", 'Unknown column "featured_image"'],
    'only a header' => ["name,region\n", 'The file has no rows below the header.'],
]);

test('a file is required', function () {
    $this->post('/admin/destinations/import')->assertSessionHasErrors('file');
    $this->post('/admin/destinations/import', ['file' => UploadedFile::fake()->image('photo.png')])->assertSessionHasErrors('file');
});
