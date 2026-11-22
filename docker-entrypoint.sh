#!/bin/sh
# Hosts such as Render mount persistent disks root-owned. Fix ownership, then drop to the unprivileged user.
mkdir -p /app/.data
chown -R node:node /app/.data 2>/dev/null || true
exec runuser -u node -- node server.js
