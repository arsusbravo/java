# JavaSunrise

Travel guide and affiliate site for Java, Indonesia. Laravel 12 + Inertia/Vue admin, Blade public site.

- PHP 8.3, Node 22 (`.nvmrc`), MySQL 8.4 in production
- Uploads live in `storage/app` (`public/uploads`, `private/hotels` for the Agoda feed)
- One scheduled task (`agoda:prices`, daily 04:00); no queued jobs

## Development

### With Herd (as before)

```bash
composer install
npm ci
npm run dev          # Vite with hot reload; the site is http://java.test
php artisan test
```

### With Docker

Runs next to Herd: its own project (`java-dev`), its own MySQL 8.4 and its own `node_modules`, and it never writes cached config into the working tree.

```bash
composer install                                   # vendor/ is shared with the container
docker compose -f compose.dev.yaml up -d --build   # app: http://localhost:8090, Vite: localhost:5174
docker compose -f compose.dev.yaml exec app php artisan db:seed   # sample content (empty database first)
docker compose -f compose.dev.yaml logs -f app
docker compose -f compose.dev.yaml down            # add -v to delete the dev database
```

While the Docker Vite server runs it writes `public/hot`, so Herd pages also load their assets from it; stopping it removes the file again.

## Production

The server runs Traefik (network `proxy`) and a shared MySQL 8.4 (network `db`, host `mysql`) separately. The repo is cloned to `/srv/apps/<SITE>`.

```bash
cp .env.production.example .env     # fill in SITE, DOMAIN, APP_KEY, APP_URL, DB_*, MAIL_*, AGODA_*
docker compose up -d --build        # builds the image, migrates, then serves on 8080 behind Traefik
docker compose ps                   # app and scheduler should be "healthy"
docker compose logs -f app
docker compose exec app php artisan about
```

On every start the app container runs `php artisan storage:link`, `php artisan migrate --force` (only new migrations) and `php artisan optimize`. It never runs `migrate:fresh`, seeders or anything that deletes data. In production (`APP_ENV=production`) these commands are blocked outright: `migrate:fresh`, `migrate:refresh`, `migrate:reset`, `migrate:rollback`, `db:wipe` and `db:seed`, and the seeders refuse to run.

Push to `main` deploys through `.github/workflows/deploy.yml` (secrets `DEPLOY_KEY` and `KNOWN_HOSTS`).

## Moving the data from the old server

Do these steps in this order. The dump contains real customer data: keep it out of the project folder, out of Git and out of any image.

1. **Maintenance mode on the old site**, so nothing changes while you copy:

   ```bash
   php artisan down
   ```

2. **Dump the old database** on the old server:

   ```bash
   mysqldump --single-transaction --routines --events --default-character-set=utf8mb4 \
     -u <OLD_USER> -p <OLD_DB_NAME> > ~/java-dump.sql
   ```

   `mysqldump` adds `DROP TABLE IF EXISTS` before each table by default. A **phpMyAdmin export does not** (unless "Add DROP TABLE" is ticked), and then the target database must be **empty**: the import stops at the first `CREATE TABLE` of a table that already exists. The dump must not contain `CREATE DATABASE` or `USE` lines; if it does, delete them, or the data lands in the old database name.

3. **Stop the app on the new server**, so it doesn't migrate an empty database halfway through the import:

   ```bash
   cd /srv/apps/<SITE>
   docker compose stop app scheduler
   ```

   If the app already started once against the new database, it created empty tables. Drop and recreate the database first (with your database script), so it's empty again.

4. **Import** (copy the dump to the new server first, e.g. with `scp`, outside `/srv/apps`):

   ```bash
   docker exec -i mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot <DB_NAME>' < java-dump.sql
   ```

5. **Start the app**. It runs only the migrations that are newer than the old site (none, if the old site was up to date):

   ```bash
   docker compose up -d
   docker compose logs app | grep -A3 "Running migrations"
   ```

6. **Copy the uploads** (`storage/app`) into the `storage` volume. From the new server, straight from the old one:

   ```bash
   ssh <OLD_SERVER> 'tar -C <OLD_APP_PATH>/storage/app -cf - public private' \
     | docker compose exec -T app tar -C /var/www/html/storage/app -xf -
   docker compose exec app du -sh storage/app/public storage/app/private
   ```

7. **Compare row counts** of the main tables. Run this on the old database and on the new one (`docker exec -it mysql mysql -uroot -p <DB_NAME>`); the numbers must match:

   ```sql
   SELECT 'destinations', COUNT(*) FROM destinations UNION ALL
   SELECT 'regions', COUNT(*) FROM regions UNION ALL
   SELECT 'destination_types', COUNT(*) FROM destination_types UNION ALL
   SELECT 'destination_destination_type', COUNT(*) FROM destination_destination_type UNION ALL
   SELECT 'accommodations', COUNT(*) FROM accommodations UNION ALL
   SELECT 'destination_accommodation', COUNT(*) FROM destination_accommodation UNION ALL
   SELECT 'images', COUNT(*) FROM images UNION ALL
   SELECT 'articles', COUNT(*) FROM articles UNION ALL
   SELECT 'restaurants', COUNT(*) FROM restaurants UNION ALL
   SELECT 'tours', COUNT(*) FROM tours UNION ALL
   SELECT 'affiliate_networks', COUNT(*) FROM affiliate_networks UNION ALL
   SELECT 'affiliate_clicks', COUNT(*) FROM affiliate_clicks UNION ALL
   SELECT 'contact_messages', COUNT(*) FROM contact_messages UNION ALL
   SELECT 'users', COUNT(*) FROM users UNION ALL
   SELECT 'migrations', COUNT(*) FROM migrations;
   ```

   `sessions` and `cache` will differ: Laravel deletes expired sessions on its own, and the cache refills itself.

Then point DNS at the new server and delete the dump from both servers.

## Running a test copy

On a copy (staging, or a local import of a live dump), switch off everything that talks to the outside world:

| What | Where | Switch off with |
|---|---|---|
| Agoda price/rating update (scheduled daily 04:00) | `agoda:prices`, `scheduler` service | `docker compose stop scheduler`, or leave `AGODA_API_KEY` empty |
| Agoda live prices on hotel pages and in the Trip Planner | `App\Support\Agoda\AgodaClient` | leave `AGODA_SITE_ID` / `AGODA_API_KEY` empty (pages show stored prices) |
| Emails (password reset, email verification for admin users) | Fortify | `MAIL_MAILER=log` |
| Affiliate links to Agoda and others | `/go/...` | only redirects, nothing is sent; clicks are stored in the copy's own database |
| Search engines | — | use a different `DOMAIN`, and don't submit the copy's sitemap |

There are no payments, webhooks or queued jobs.
