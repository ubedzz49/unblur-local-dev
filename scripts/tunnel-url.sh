#!/bin/sh
# Prints the public https URL of the running quick tunnel (changes every time it restarts).
docker compose logs tunnel 2>/dev/null | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1
