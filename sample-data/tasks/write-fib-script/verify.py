import subprocess, sys
try:
    out = subprocess.check_output([sys.executable, "fib.py"], text=True).strip()
except Exception as e:
    print(f"fib.py failed: {e}"); sys.exit(1)
if out != "55":
    print(f"expected 55, got {out!r}"); sys.exit(1)
try:
    saved = open("out.txt").read().strip()
except Exception as e:
    print(f"out.txt missing: {e}"); sys.exit(1)
if saved != "55":
    print(f"out.txt mismatch: {saved!r}"); sys.exit(1)
print("ok")