#!/usr/bin/env python3
"""Market agent worker: poll pending runs, dispatch to handlers, complete runs.

Usage:
    python worker.py                     # forever loop
    python worker.py --once              # single poll+dispatch cycle (diagnostic)
    python worker.py --interval 3        # override poll interval (seconds)
    python worker.py --limit 10          # override runs per poll (max 20)
"""

import argparse
import json
import signal
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

SCRIPT_DIR = Path(__file__).parent.resolve()
sys.path.insert(0, str(SCRIPT_DIR))

import config_manager  # noqa: E402
import handlers  # noqa: E402


EXIT_OK = 0
EXIT_AUTH = 2
EXIT_CONFIG = 3
EXIT_RUNTIME = 4


_stop = False


def _on_sigint(signum, frame):
    global _stop
    _stop = True
    print("\n[worker] Ctrl+C received, exiting after current run...", flush=True)


def _http(method: str, url: str, api_key: str, body: dict | None = None, timeout: int = 30):
    data = None
    headers = {"Authorization": f"Bearer {api_key}"}
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return resp.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            payload = json.loads(raw)
        except Exception:
            payload = {"error": raw}
        return e.code, payload


def poll_runs(base_url: str, api_key: str, limit: int):
    url = f"{base_url.rstrip('/')}/api/market/agent-runs?limit={limit}"
    status, payload = _http("GET", url, api_key)
    return status, payload


def complete_run(base_url: str, api_key: str, run_id: str, body: dict):
    url = f"{base_url.rstrip('/')}/api/market/agent-runs/{run_id}/complete"
    status, payload = _http("POST", url, api_key, body=body)
    return status, payload


def dispatch(run: dict) -> dict | None:
    step_kind = run.get("stepKind", "")
    phase_detail = run.get("phaseDetail", "")
    handler = handlers.find_handler(step_kind, phase_detail)
    if handler is None:
        print(f"[worker] no handler for ({step_kind}, {phase_detail}); skipping", flush=True)
        return None
    try:
        return handler(run.get("inputJson") or {})
    except Exception as e:
        print(f"[worker] handler ({step_kind}, {phase_detail}) raised: {e}", flush=True)
        return None


def run_cycle(cfg: dict) -> tuple[int, int]:
    """Return (processed_count, http_status_of_poll)."""
    status, payload = poll_runs(cfg["base_url"], cfg["api_key"], int(cfg["poll_limit"]))
    if status == 401:
        print("[worker] 401 Unauthorized. Re-check SYNTHERE_API_KEY or run 'config_manager.py set-api-key'.", flush=True)
        return 0, 401
    if status >= 500 or status == 0:
        print(f"[worker] poll failed status={status} payload={payload}", flush=True)
        return 0, status
    if status != 200:
        print(f"[worker] unexpected poll status={status} payload={payload}", flush=True)
        return 0, status

    runs = payload.get("runs") or []
    if not runs:
        return 0, 200

    processed = 0
    for run in runs:
        if _stop:
            break
        run_id = run.get("id")
        step_kind = run.get("stepKind")
        phase_detail = run.get("phaseDetail")
        started = time.time()
        body = dispatch(run)
        if body is None:
            continue
        ccode, cpayload = complete_run(cfg["base_url"], cfg["api_key"], run_id, body)
        elapsed = time.time() - started
        print(
            f"[worker] run={run_id} phase={step_kind}/{phase_detail} "
            f"status={ccode} elapsed={elapsed:.2f}s",
            flush=True,
        )
        if ccode == 200:
            processed += 1
        elif ccode == 404:
            print("[worker]   -> run not found or already completed; continuing", flush=True)
        elif ccode == 400:
            err = cpayload.get("error") if isinstance(cpayload, dict) else cpayload
            print(f"[worker]   -> validation rejected: {err}", flush=True)
    return processed, 200


def main():
    ap = argparse.ArgumentParser(description="Synthere market-agent worker")
    ap.add_argument("--once", action="store_true", help="run a single cycle and exit")
    ap.add_argument("--interval", type=int, default=None, help="poll interval seconds")
    ap.add_argument("--limit", type=int, default=None, help="runs per poll (1-20)")
    args = ap.parse_args()

    cfg = config_manager.load_config()
    if not cfg.get("api_key"):
        print("[worker] no api_key. Run 'config_manager.py set-api-key <nx_...>' or export SYNTHERE_API_KEY.", flush=True)
        sys.exit(EXIT_CONFIG)
    if args.interval is not None:
        cfg["poll_interval_sec"] = args.interval
    if args.limit is not None:
        cfg["poll_limit"] = max(1, min(20, int(args.limit)))

    signal.signal(signal.SIGINT, _on_sigint)
    base = cfg["base_url"]
    print(f"[worker] starting base_url={base} interval={cfg['poll_interval_sec']}s limit={cfg['poll_limit']}", flush=True)

    backoff = float(cfg["poll_interval_sec"])
    max_backoff = float(cfg["max_backoff_sec"])

    try:
        while not _stop:
            processed, status = run_cycle(cfg)
            if status == 401:
                sys.exit(EXIT_AUTH)
            if args.once:
                print(f"[worker] --once done (processed={processed})", flush=True)
                return
            if processed > 0 or status == 200:
                backoff = float(cfg["poll_interval_sec"])
            else:
                backoff = min(max_backoff, backoff * 2)
                print(f"[worker] empty/error, backoff {backoff:.0f}s", flush=True)
            # interruptible sleep
            slept = 0.0
            while slept < backoff and not _stop:
                time.sleep(min(0.5, backoff - slept))
                slept += 0.5
    except Exception as e:
        print(f"[worker] fatal: {e}", flush=True)
        sys.exit(EXIT_RUNTIME)

    sys.exit(EXIT_OK)


if __name__ == "__main__":
    main()
