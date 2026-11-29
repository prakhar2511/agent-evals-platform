import json, sys
try:
    data = json.load(open("final.json"))
except Exception as e:
    print(f"load failed: {e}"); sys.exit(1)
if data.get("symbol") != "AAPL":
    print("wrong symbol"); sys.exit(1)
price = data.get("price")
if not isinstance(price, (int, float)) or price <= 0:
    print("bad price"); sys.exit(1)
print("ok")