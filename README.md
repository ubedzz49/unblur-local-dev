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

## Demo data

`scripts/demo-reset.sh` backs up Postgres to `~/.unblur/backups/`, then clears all activity (doubts, sessions, payments, seminars, GDs, notifications). It keeps the taxonomy, admin accounts and any users listed in `KEEP_USER_IDS`. `node scripts/seed-demo.mjs` then creates a small cast through the API: five helpers with expertise, four learners, seven open doubts, two seminars and two group discussions. Earned stats (minutes resolved, ratings) are written straight to Postgres because only real sessions can earn them. Treat them as demo data, not usage.

## Local AI fallbacks

Embeddings, AI notes and transcripts use Cloudflare Workers AI, whose free plan has a daily allowance. When a call fails (for example once the allowance is used up), matching-service and ai-notes-service switch to local models on this Mac for five minutes before trying Cloudflare again. Those models are bge-m3 (the same embedding model, so stored vectors stay comparable) and qwen2.5:7b served by Ollama, plus whisper.cpp for transcripts. `scripts/local-ai.sh` installs the models and starts both servers (needs `brew install ollama whisper-cpp`). `LOCAL_AI_URL` and `LOCAL_WHISPER_URL` in `.env` point them at another host. To turn them off, remove the `*_FALLBACK_*` settings from docker-compose.yml.
