# /// script
# requires-python = ">=3.10"
# dependencies = ["matchering==2.0.6", "numba>=0.60"]
# ///
import json, sys
import matchering as mg

print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    if not line.strip():
        continue
    try:
        spec = json.loads(line)
        mg.process(target=spec["target"], reference=spec["reference"], results=[mg.Result(spec["out"], subtype="FLOAT", use_limiter=True, normalize=True)])
        print(json.dumps({"ok": True}), flush=True)
    except Exception as err:
        print(json.dumps({"ok": False, "error": str(err)}), flush=True)
