<?php

use App\Providers\AppServiceProvider;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\RegionSeeder;
use Illuminate\Database\Console\Seeds\SeedCommand;
use Illuminate\Support\Facades\DB;

function pretendProduction(): void
{
    app()->instance('env', 'production');
    (new AppServiceProvider(app()))->boot();
}

afterEach(function () {
    // The prohibitions are static: lift them so later tests can migrate and seed
    DB::prohibitDestructiveCommands(false);
    SeedCommand::prohibit(false);
});

test('destructive database commands are refused in production', function (string $command) {
    pretendProduction();

    $this->artisan($command, ['--force' => true])->assertFailed();
})->with(['migrate:fresh', 'migrate:refresh', 'migrate:reset', 'migrate:rollback', 'db:wipe', 'db:seed']);

test('the commands are allowed outside production', function () {
    (new AppServiceProvider(app()))->boot();

    $this->artisan('db:seed', ['--class' => RegionSeeder::class])->assertSuccessful();
});

test('seeders refuse to run in production', function (string $seeder) {
    app()->instance('env', 'production');

    expect(fn () => app($seeder)->__invoke())->toThrow(RuntimeException::class, 'never run in production');
})->with([DatabaseSeeder::class, RegionSeeder::class]);

test('links use https behind the proxy', function () {
    $this->get('/', ['X-Forwarded-Proto' => 'https', 'X-Forwarded-Host' => 'javasunrise.com', 'X-Forwarded-Port' => '443'])
        ->assertOk()
        ->assertSee('<link rel="canonical" href="https://javasunrise.com"', false);
});
