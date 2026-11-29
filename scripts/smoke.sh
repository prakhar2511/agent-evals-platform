#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
export HERMES_BIN=/repo/scripts/hermes-stub.py
export HERMES_GATEWAY_MODE=disabled

cleanup() {
  docker compose down
}
trap cleanup EXIT

echo "==> bringing stack up with stub Hermes"
docker compose up --build -d

echo "==> waiting for API"
for _ in $(seq 1 120); do
  if curl -fsS http://localhost:3000/api/tasks >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
curl -fsS http://localhost:3000/api/tasks >/dev/null

echo "==> seeding"
docker compose exec -T backend node dist/scripts/seed.js

task_count=$(curl -fsS http://localhost:3000/api/tasks | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')
config_count=$(curl -fsS http://localhost:3000/api/configs | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')
echo "tasks=$task_count configs=$config_count"
test "$task_count" -ge 10
test "$config_count" -ge 2

echo "==> creating experiment"
body=$(python3 - <<'PY'
import json, urllib.request
api = "http://localhost:3000/api"
tasks = json.load(urllib.request.urlopen(api + "/tasks"))
configs = json.load(urllib.request.urlopen(api + "/configs"))
print(json.dumps({
    "name": "smoke",
    "configIds": [c["id"] for c in configs[:2]],
    "taskIds": [t["id"] for t in tasks],
    "repetitionsPerTask": 3,
}))
PY
)
exp=$(curl -fsS -H 'content-type: application/json' -d "$body" http://localhost:3000/api/experiments)
exp_id=$(printf '%s' "$exp" | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')
echo "experiment=$exp_id"

echo "==> waiting for completion"
for _ in $(seq 1 180); do
  status=$(curl -fsS http://localhost:3000/api/experiments |
    python3 -c "import json,sys; print(next(e['status'] for e in json.load(sys.stdin) if e['id']=='$exp_id'))")
  echo "  status=$status"
  test "$status" != "FAILED" || exit 1
  test "$status" != "COMPLETED" || break
  sleep 2
done

comparison_count=$(curl -fsS "http://localhost:3000/api/experiments/$exp_id/comparisons" |
  python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')
test "$comparison_count" -ge 1
curl -fsS "http://localhost:3000/api/runs/experiment/$exp_id" |
  python3 -c "import json,sys; runs=json.load(sys.stdin); expected=$task_count * 2 * 3; assert len(runs) == expected, f'expected {expected} runs, got {len(runs)}'; assert all(r['status'] in ('PASSED','FAILED') and r['score'] is not None for r in runs), 'some runs did not produce valid scores'"
echo "==> SMOKE PASS"
