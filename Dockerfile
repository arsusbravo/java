# syntax=docker/dockerfile:1
#
# Production image: PHP-FPM + NGINX (serversideup/php) on port 8080, running as www-data.
# Layers are ordered so a code change reuses the installed Composer and npm packages.

ARG PHP_VERSION=8.3
ARG NODE_VERSION=22

############################################################################
# 1. PHP libraries (no dev packages). Only composer.json/lock are copied,
#    so this layer is rebuilt only when the dependencies change.
############################################################################
FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
# The composer image runs a newer PHP than production; the final stage checks
# the real platform requirements against PHP ${PHP_VERSION}.
RUN composer install --no-dev --no-interaction --no-progress --prefer-dist \
        --no-scripts --no-autoloader --ignore-platform-reqs

############################################################################
# 2. Node + PHP: the Wayfinder Vite plugin runs `php artisan wayfinder:generate`
#    when the build starts, so the asset build needs PHP next to Node.
#    compose.dev.yaml also uses this stage for the Vite dev server.
############################################################################
FROM node:${NODE_VERSION}-bookworm-slim AS node

FROM php:${PHP_VERSION}-cli-bookworm AS node-php
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx
WORKDIR /app

############################################################################
# 3. Front-end build (public/build)
############################################################################
FROM node-php AS assets
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY --from=vendor /app/vendor ./vendor
COPY . .
# Wayfinder boots artisan, which needs Composer's autoloader and the storage folders
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
RUN mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && composer dump-autoload --no-dev --no-interaction --no-scripts
# Read by resources/js/app.ts for page titles; pass APP_NAME as a build argument
ARG VITE_APP_NAME=JavaSunrise
ENV VITE_APP_NAME=${VITE_APP_NAME}
RUN npm run build

############################################################################
# 4. Runtime
############################################################################
FROM serversideup/php:${PHP_VERSION}-fpm-nginx AS app

ENV PHP_OPCACHE_ENABLE=1 \
    LOG_CHANNEL=stderr

WORKDIR /var/www/html

# Libraries first (changes only with composer.lock), then the code, then the built assets
COPY --chown=www-data:www-data --from=vendor /app/vendor ./vendor
COPY --chown=www-data:www-data . .
COPY --chown=www-data:www-data --from=assets /app/public/build ./public/build

RUN mkdir -p storage/app/public storage/app/private \
        storage/framework/cache/data storage/framework/sessions storage/framework/views \
        storage/logs bootstrap/cache \
    && composer dump-autoload --no-dev --optimize --no-interaction \
    && composer check-platform-reqs --no-dev \
    && rm -f public/hot

USER www-data
