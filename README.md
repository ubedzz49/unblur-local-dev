# Unblur local dev stack

Runs the whole Unblur platform on one machine with Docker: every service, Postgres with pgvector, Redis, an S3-compatible photo store (SeaweedFS) and the web app, all behind one Caddy entry point.

## Layout

The compose file builds each service from a sibling folder, so clone the repos next to this one:

```
unblur-services/
  local-dev/          (this repo)
  gateway-core/
  user-service/
  matching-service/
  ...
  web/
```

## Setup

1. Put your secrets in `~/.unblur/secrets.env` (see `scripts/make-env.sh` for the keys it reads).
2. Run `scripts/make-env.sh` to write `.env` and `s3.json`. Both are gitignored.
3. Run `docker compose up -d --build`.
4. Open http://localhost:8088.

## Routing

| Path | Goes to |
|---|---|
| `/api/*` | gateway, with `/api` stripped (`/api/internal/*` is blocked) |
| `/socket.io/*` | gd-service |
| `/unblur-photos/*` | SeaweedFS (public read) |
| everything else | web app |

## Public URL

`docker compose --profile tunnel up -d tunnel` starts a Cloudflare quick tunnel. `scripts/tunnel-url.sh` prints its URL. Set `PUBLIC_URL` in `.env` to that URL if links in emails or notes should point at it.

## Notes

- Services run with `NODE_ENV=development`, so phone OTP codes come back in the API response. Do not expose this stack as production.
- Daily's free plan does not allow cloud recording, so meeting-service runs with `DAILY_RECORDING_MODE=off`.
