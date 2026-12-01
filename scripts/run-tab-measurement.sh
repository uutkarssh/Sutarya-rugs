#!/bin/bash
# Start the production server, run the tab measurement, stop the server.
# CRITICAL: kill any orphaned next-server first — a stale server from a
# previous build serves chunk names that no longer exist (404s → hard
# navigations → bogus measurements).
set -u
cd /home/z/my-project/sutarya-rugs

export APPWRITE_ENDPOINT=https://sgp.cloud.appwrite.io/v1
export APPWRITE_PROJECT_ID=6b0db006003103d13e8e
export APPWRITE_API_KEY=standard_61072aa3a722ac21bfc1ef3930946a93e1739a3b8fafceed4d546bb2c1387c4404692abad64ac2d2766510d8927abc82c8f4c5803407cd96bcd73c4e34e35a8cc6341b4bf9afdc6d32f9c3d660519c5a158efcc2410dd0780e2b06ab2a7e526da34c1fa71875a4ac9debeef3d1e76006ac2948da84bce000df0a8a5914706be3
export APPWRITE_DATABASE_ID=sutarya
export FAMGATEWAY_API_KEY=fam_2b272245a405440ae2b7f8b320899bb131938e38
export ADMIN_EMAIL=step.tech.h@gmail.com

LABEL="$1"
OUT="/tmp/tabs-$LABEL.json"

pkill -f next-server 2>/dev/null
sleep 1

bun run start > /tmp/sutarya-server.log 2>&1 &
SERVER_PID=$!
for i in $(seq 1 40); do curl -s -o /dev/null http://localhost:3000/ && break; sleep 1; done
echo "=== server ready ($LABEL) ==="

node scripts/measure-tabs.mjs http://localhost:3000 "$OUT" || echo "measurement failed"

kill $SERVER_PID 2>/dev/null
sleep 1
pkill -f next-server 2>/dev/null
echo "=== done ($LABEL) — results in $OUT ==="
