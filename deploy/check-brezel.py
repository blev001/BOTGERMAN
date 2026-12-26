"""External public HTTPS probe. Rotate local history and retry a failed sample once."""
import datetime
import json
import logging
import logging.handlers
import pathlib
import subprocess
import time

root = pathlib.Path.home() / "Library/Logs/Brezel"
root.mkdir(exist_ok=True, parents=True)
log = logging.getLogger("brezel")
log.setLevel(logging.INFO)
log.addHandler(logging.handlers.RotatingFileHandler(root / "https.log", maxBytes=2_000_000, backupCount=5))
base = "https://bot-nemeckij-blev01.msk1.amvera.tech"
fields = ["remote_ip", "http_code", "time_namelookup", "time_connect", "time_appconnect", "time_starttransfer", "time_total"]


def probe(path):
    start = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    result = subprocess.run(["/usr/bin/curl", "-sS", "--connect-timeout", "6", "--max-time", "12",
                             "--write-out", "\n" + "|".join("%{" + f + "}" for f in fields), base + path],
                            text=True, capture_output=True)
    body, _, metrics = result.stdout.rpartition("\n")
    data = dict(zip(fields, metrics.split("|")))
    valid = "<title>Brezel Worlds</title>" in body
    if path == "/healthz":
        try:
            valid = json.loads(body) == {"service": "brezel-miniapp", "frontend": True}
        except ValueError:
            valid = False
    ok = result.returncode == 0 and data.get("http_code") == "200" and valid
    log.info(json.dumps(dict(at=start, path=path, ok=ok, curl=result.returncode,
                             error=result.stderr.strip()[:200], **data)))
    return ok


if __name__ == "__main__":
    healthy = True
    for endpoint in ("/healthz", "/"):
        if not probe(endpoint):
            time.sleep(2)
            healthy = probe(endpoint) and healthy
    raise SystemExit(0 if healthy else 1)
