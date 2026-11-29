#!/usr/bin/env python3
"""Deterministic local Hermes stub for CI and smoke tests."""
import os, sqlite3, sys
from pathlib import Path

home = os.environ.get('HERMES_HOME')
if not home:
    print('HERMES_HOME not set', file=sys.stderr)
    sys.exit(1)

os.makedirs(home, exist_ok=True)

args = sys.argv[1:]
instruction = ""
model = ""
for i, arg in enumerate(args):
    if arg in ("-z", "--prompt", "--query") and i + 1 < len(args):
        instruction = args[i + 1]
    if arg in ("-m", "--model") and i + 1 < len(args):
        model = args[i + 1]

cwd = Path.cwd()
lower = instruction.lower()
final_text = "stub-final"

# Claude config is the "strong" fixture; GPT is the "baseline" fixture.
strong = "claude" in model

def maybe_write(name, good, bad=None):
    if strong:
        (cwd / name).write_text(good, encoding="utf-8")
    elif bad is not None:
        (cwd / name).write_text(bad, encoding="utf-8")

if "hello world" in lower:
    maybe_write("out.txt", "hello world", "hello")
elif "status" in lower and "result.json" in lower:
    maybe_write("result.json", '{"status":"ok","value":42}', '{"status":"bad"}')
elif "exactly two rows" in lower or "data.csv" in lower:
    maybe_write("data.csv", "name,age\nalice,30\n", "alice,30")
elif "sorted list" in lower and "filenames" in lower:
    maybe_write("files.txt", "files.txt\nout.txt\n", "garbage\n")
elif "3,2,1" in lower:
    maybe_write("rev.txt", "3,2,1", "1,2,3")
elif "17 * 23" in lower or "391" in lower:
    maybe_write("result.txt", "391", "390")
elif "1 + 2 + 3" in lower:
    maybe_write("sum.txt", "6", "5")
elif "n_squared" in lower or "n squared" in lower:
    maybe_write("answer.json", '{"n":5,"n_squared":25}', '{"n":5,"n_squared":24}')
elif "count the words" in lower:
    maybe_write("count.txt", "5", "4")
elif "sort" in lower and "3,1,2" in lower:
    maybe_write("sorted.txt", "1,2,3", "3,1,2")
elif "min=1,max=8" in lower:
    maybe_write("mm.txt", "min=1,max=8", "min=2,max=8")
elif "run.sh" in lower:
    if strong:
        (cwd / "run.sh").write_text("echo ok\n", encoding="utf-8")
        (cwd / "out.txt").write_text("ok\n", encoding="utf-8")
    else:
        (cwd / "run.sh").write_text("echo nope\n", encoding="utf-8")
elif "fibonacci" in lower:
    if strong:
        (cwd / "fib.py").write_text("print(55)\n", encoding="utf-8")
        (cwd / "out.txt").write_text("55\n", encoding="utf-8")
    else:
        (cwd / "fib.py").write_text("print(54)\n", encoding="utf-8")
elif "stock" in lower or "aapl" in lower:
    if strong:
        (cwd / "final.json").write_text('{"symbol":"AAPL","price":225.5}\n', encoding="utf-8")
    else:
        (cwd / "final.json").write_text('{"symbol":"AAPL","price":0}\n', encoding="utf-8")
elif "summarise" in lower or "summarize" in lower:
    final_text = "The article argues that local evaluation improves reliability. Its evidence includes reproducible fixtures and deterministic verification."
else:
    final_text = "ok"
db_path = os.path.join(home, 'state.db')
db = sqlite3.connect(db_path)
db.executescript('''
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, started_at REAL,
  input_tokens INTEGER, output_tokens INTEGER,
  cache_read_tokens INTEGER, cache_write_tokens INTEGER,
  estimated_cost_usd REAL
);
CREATE TABLE IF NOT EXISTS messages (
  session_id TEXT, role TEXT, content TEXT,
  tool_calls TEXT, tool_name TEXT, timestamp REAL,
  active INTEGER DEFAULT 1
);
''')
db.execute('INSERT OR REPLACE INTO sessions VALUES (?,?,?,?,?,?,?)',
           ('stub-1', 0.0, 100, 50, 0, 0, 0.001))
db.execute('INSERT INTO messages VALUES (?,?,?,?,?,?,?)',
           ('stub-1', 'user', 'stub', None, None, 1.0, 1))
db.execute('INSERT INTO messages VALUES (?,?,?,?,?,?,?)',
           ('stub-1', 'assistant', final_text, None, None, 2.0, 1))
db.commit()
db.close()
sys.exit(0)