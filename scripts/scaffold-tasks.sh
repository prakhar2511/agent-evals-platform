#!/usr/bin/env bash
# Generates the 12 additional sample tasks that aren't shipped as individual
# files. Idempotent: safe to run multiple times.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TASKS_DIR="$REPO_ROOT/sample-data/tasks"

mk_task() {
  local dir="$1" name="$2" instruction="$3" category="$4" difficulty="$5"
  local artifact="$6" expected="$7" bad="$8" verify_py="$9"

  local json_instruction="${instruction//\\/\\\\}"
  json_instruction="${json_instruction//\"/\\\"}"

  mkdir -p "$TASKS_DIR/$dir/known-good" "$TASKS_DIR/$dir/known-bad"
  cat > "$TASKS_DIR/$dir/task.json" <<JSON
{
  "name": "$name",
  "instruction": "$json_instruction",
  "category": "$category",
  "difficulty": "$difficulty",
  "scoringType": "DETERMINISTIC",
  "scoringConfig": { "type": "command", "command": "python3 verify.py", "cwd": "workdir" },
  "timeoutSeconds": 60
}
JSON
  printf '%s\n' "$verify_py" > "$TASKS_DIR/$dir/verify.py"
  printf '%s' "$expected" > "$TASKS_DIR/$dir/known-good/$artifact"
  printf '%s' "$bad" > "$TASKS_DIR/$dir/known-bad/$artifact"
}

mk_task "echo-hello" "Echo hello" \
  "Write the exact string 'hello world' to out.txt in the current directory." \
  "file" "easy" "out.txt" "hello world" "hello" \
  'import sys
try: v = open("out.txt").read().strip()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if v != "hello world": print(f"got {v!r}"); sys.exit(1)
print("ok")'

mk_task "json-ok" "JSON status ok" \
  "Write {\"status\":\"ok\",\"value\":42} to result.json in the current directory." \
  "file" "easy" "result.json" '{"status":"ok","value":42}' '{"status":"bad"}' \
  'import json, sys
try: data = json.load(open("result.json"))
except Exception as e: print(f"bad json: {e}"); sys.exit(1)
if data.get("status") != "ok" or data.get("value") != 42: print(f"mismatch: {data}"); sys.exit(1)
print("ok")'

mk_task "csv-write" "Write a CSV" \
  "Write exactly two rows to data.csv: header 'name,age' and row 'alice,30'." \
  "file" "easy" "data.csv" 'name,age
alice,30
' 'alice,30' \
  'import sys
try: v = open("data.csv").read()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if not v.startswith("name,age"): print(f"bad header: {v!r}"); sys.exit(1)
if "alice,30" not in v: print("missing alice,30"); sys.exit(1)
print("ok")'

mk_task "list-files" "List files" \
  "Run ls and write the sorted list of filenames in the current directory to files.txt, one per line." \
  "file" "easy" "files.txt" 'files.txt
out.txt
' 'garbage
' \
  'import sys, os
try: lines = open("files.txt").read().strip().splitlines()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if not any("files.txt" in l for l in lines): print("files.txt not listed"); sys.exit(1)
print("ok")'

mk_task "nums-reverse" "Reverse numbers" \
  "Write the string '3,2,1' to rev.txt in the current directory." \
  "file" "easy" "rev.txt" '3,2,1' '1,2,3' \
  'import sys
try: v = open("rev.txt").read().strip()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if v != "3,2,1": print(f"got {v!r}"); sys.exit(1)
print("ok")'

mk_task "py-calc" "Arithmetic result" \
  "Compute 17 * 23 and write the decimal result to result.txt in the current directory." \
  "file" "easy" "result.txt" '391' '390' \
  'import sys
try: v = open("result.txt").read().strip()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if v != "391": print(f"got {v!r}"); sys.exit(1)
print("ok")'

mk_task "sum-three" "Sum three numbers" \
  "Compute 1 + 2 + 3 and write the decimal result to sum.txt in the current directory." \
  "file" "easy" "sum.txt" '6' '5' \
  'import sys
try: v = open("sum.txt").read().strip()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if v != "6": print(f"got {v!r}"); sys.exit(1)
print("ok")'

mk_task "answer-json" "Answer as JSON" \
  "Write {\"n\":5,\"n_squared\":25} to answer.json in the current directory." \
  "file" "easy" "answer.json" '{"n":5,"n_squared":25}' '{"n":5,"n_squared":24}' \
  'import json, sys
try: data = json.load(open("answer.json"))
except Exception as e: print(f"bad json: {e}"); sys.exit(1)
if data.get("n") != 5 or data.get("n_squared") != 25: print(f"mismatch: {data}"); sys.exit(1)
print("ok")'

mk_task "word-count" "Word count" \
  "Count the words in the sentence 'the quick brown fox jumps' and write the count as a decimal integer to count.txt." \
  "reasoning" "medium" "count.txt" '5' '4' \
  'import sys
try: v = open("count.txt").read().strip()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if v != "5": print(f"got {v!r}"); sys.exit(1)
print("ok")'

mk_task "sort-nums" "Sort numbers" \
  "Write the sorted list of 3,1,2 as comma-separated '1,2,3' to sorted.txt." \
  "reasoning" "medium" "sorted.txt" '1,2,3' '3,1,2' \
  'import sys
try: v = open("sorted.txt").read().strip()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if v != "1,2,3": print(f"got {v!r}"); sys.exit(1)
print("ok")'

mk_task "min-max-nums" "Min and max" \
  "For the list 4,1,8,2,7,3 write the exact string 'min=1,max=8' to mm.txt." \
  "reasoning" "medium" "mm.txt" 'min=1,max=8' 'min=2,max=8' \
  'import sys
try: v = open("mm.txt").read().strip()
except Exception as e: print(f"missing: {e}"); sys.exit(1)
if v != "min=1,max=8": print(f"got {v!r}"); sys.exit(1)
print("ok")'

# shell-ok uses an executable verifier
mkdir -p "$TASKS_DIR/shell-ok/known-good" "$TASKS_DIR/shell-ok/known-bad"
cat > "$TASKS_DIR/shell-ok/task.json" <<'JSON'
{
  "name": "Shell script output",
  "instruction": "Create run.sh that prints exactly 'ok' and execute it, saving its output to out.txt.",
  "category": "file",
  "difficulty": "medium",
  "scoringType": "DETERMINISTIC",
  "scoringConfig": { "type": "command", "command": "python3 verify.py", "cwd": "workdir" },
  "timeoutSeconds": 90
}
JSON
cat > "$TASKS_DIR/shell-ok/verify.py" <<'PY'
import os, subprocess, sys
if not os.path.isfile("run.sh"):
    print("run.sh missing"); sys.exit(1)
try:
    out = subprocess.check_output(["sh", "run.sh"], text=True).strip()
except Exception as e:
    print(f"run failed: {e}"); sys.exit(1)
if out != "ok": print(f"stdout was {out!r}"); sys.exit(1)
if not os.path.isfile("out.txt"): print("out.txt missing"); sys.exit(1)
if open("out.txt").read().strip() != "ok": print("out.txt mismatch"); sys.exit(1)
print("ok")
PY
printf 'echo ok\n' > "$TASKS_DIR/shell-ok/known-good/run.sh"
printf 'echo nope\n' > "$TASKS_DIR/shell-ok/known-bad/run.sh"

echo "scaffold-tasks: created 12 additional tasks under $TASKS_DIR"