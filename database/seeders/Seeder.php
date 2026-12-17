<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder as BaseSeeder;
use RuntimeException;

/**
 * Base for every seeder here. Seeders create sample content and the admin user, so they
 * refuse to run in production, where the live admin is the source of truth.
 */
abstract class Seeder extends BaseSeeder
{
    /**
     * @param  array<string, mixed>  $parameters
     */
    public function __invoke(array $parameters = []): mixed
    {
        if (app()->isProduction()) {
            throw new RuntimeException(static::class.' refused to run: seeders never run in production.');
        }

        return parent::__invoke($parameters);
    }
}
