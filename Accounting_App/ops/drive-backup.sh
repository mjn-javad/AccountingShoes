#!/usr/bin/env bash
set -euo pipefail
umask 077

config=/etc/solekeeper-backup
queue=/var/lib/solekeeper-backup
install -d -m 700 "$queue"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
archive="$queue/solekeeper-invoices-$stamp.sql.gz.age"
temp=$(mktemp "$queue/.backup.XXXXXX")
trap 'rm -f -- "$temp"' EXIT

# Fail the entire pipeline if the database export, compression, or encryption fails.
"$BACKUP_NODE" server/backup-stream.mjs |
  gzip -c |
  age -R "$config/recovery.pub" > "$temp"
test -s "$temp"
mv -T -- "$temp" "$archive"

# Copy instead of sync, so removing a server copy cannot delete its Drive copy.
# Any file queued during a previous outage will be retried on the next run.
rclone --config "$config/rclone.conf" copy "$queue" shopbackup:Solekeeper-Backups \
  --include 'solekeeper-invoices-*.sql.gz.age' --transfers 1 --checkers 2 \
  --contimeout 15s --timeout 90s --retries 3 --immutable

# Only prune local copies after the complete Drive copy succeeds.
find "$queue" -maxdepth 1 -type f -name 'solekeeper-invoices-*.sql.gz.age' -mmin +2880 -delete
printf 'Backup uploaded: %s\n' "$(basename "$archive")"
