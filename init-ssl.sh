#!/usr/bin/env bash
#
# init-ssl.sh - Issue a Let's Encrypt certificate and enable HTTPS.
#
# Usage:
#   ./init-ssl.sh                      # uses default email
#   ./init-ssl.sh you@example.com      # custom email
#
set -euo pipefail

EMAIL="${1:-admin@maactscandiagnosticcentre.in}"
DOMAIN="software.maactscandiagnosticcentre.in"
COMPOSE="docker compose"

cd "$(dirname "$0")"

echo "==> Ensuring certbot directories exist..."
mkdir -p certbot/www certbot/conf

echo "==> Making sure app + nginx are running (HTTP)..."
$COMPOSE up -d app nginx
sleep 5

echo "==> Requesting certificate for ${DOMAIN} ..."
$COMPOSE run --rm --entrypoint certbot certbot certonly \
  --webroot -w /var/www/certbot \
  -d "$DOMAIN" \
  --email "$EMAIL" \
  --agree-tos --no-eff-email \
  --non-interactive

echo "==> Switching nginx to HTTPS config..."
cp nginx/ssl.conf.template nginx/default.conf

echo "==> Reloading nginx..."
$COMPOSE exec nginx nginx -s reload || $COMPOSE restart nginx

echo ""
echo "Done! Open https://${DOMAIN}"
