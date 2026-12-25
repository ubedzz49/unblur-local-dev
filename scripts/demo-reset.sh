#!/bin/sh
# Wipes all activity from the local stack so it can be re-seeded for a demo. Keeps the expertise
# taxonomy, admin accounts and the users listed in KEEP_USER_IDS (comma separated, optional).
# Takes a pg_dump backup first. Run from local-dev: scripts/demo-reset.sh
set -e
cd "$(dirname "$0")/.."
mkdir -p "$HOME/.unblur/backups"
backup="$HOME/.unblur/backups/unblur-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -Fc unblur' > "$backup"
echo "backup: $backup"

keep=$(echo "${KEEP_USER_IDS:-}" | sed "s/[^0-9a-f,-]//g; s/,/','/g")
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d unblur -q' <<SQL
BEGIN;
TRUNCATE bookings, complaints, doubt_expertise_levels, doubts, gd_participants, gd_speaker_points, gd_votes, gds,
  notifications, payments, payouts, ratings, resolution_requests, seminar_registrations, seminars,
  ai_notes_deliveries, admin_audit_log,
  answer_clips, answer_clip_unlocks, clip_embeddings, credit_ledger, credit_accounts, parent_links, parent_invites,
  board_events;
DELETE FROM users WHERE id::text NOT IN ('$keep');
UPDATE user_stats SET minutes_resolved = 0, avg_rating = 0, rating_count = 0, minutes_listener = 0, gd_points = 0;
COMMIT;
SQL
# cached feeds and rate limits go too; redis-cli exits 0 on auth errors, so check the reply
[ "$(docker compose exec -T redis sh -c 'redis-cli -a "$REDIS_PASSWORD" --no-auth-warning FLUSHALL')" = "OK" ] || { echo "redis flush failed"; exit 1; }
echo "reset done"
