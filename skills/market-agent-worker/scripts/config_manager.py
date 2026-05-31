#!/usr/bin/env python3
"""Config manager for market-agent-worker.

Stores base_url and api_key in a gitignored local JSON file. Env vars
(SYNTHERE_BASE_URL, SYNTHERE_API_KEY) take precedence over the file.
"""

import argparse
import json
import os
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).parent.resolve()
SKILL_DIR = SCRIPT_DIR.parent
CONFIG_FILE = SKILL_DIR / "config.local.json"

DEFAULTS = {
    "base_url": "http://localhost:3000",
    "api_key": "",
    "poll_interval_sec": 5,
    "poll_limit": 5,
    "max_backoff_sec": 60,
}


def load_config():
    cfg = dict(DEFAULTS)
    if CONFIG_FILE.exists():
        with open(CONFIG_FILE, "r", encoding="utf-8") as f:
            cfg.update(json.load(f))
    env_base = os.environ.get("SYNTHERE_BASE_URL")
    if env_base:
        cfg["base_url"] = env_base
    env_key = os.environ.get("SYNTHERE_API_KEY")
    if env_key:
        cfg["api_key"] = env_key
    return cfg


def save_config(cfg):
    CONFIG_FILE.parent.mkdir(parents=True, exist_ok=True)
    with open(CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)


def redact(cfg):
    out = dict(cfg)
    key = out.get("api_key", "")
    if key:
        out["api_key"] = key[:6] + "..." if len(key) > 6 else "***"
    return out


def cmd_init():
    if CONFIG_FILE.exists():
        print(f"EXISTS: {CONFIG_FILE}")
        return
    save_config(dict(DEFAULTS))
    print(f"OK created {CONFIG_FILE}")


def cmd_show():
    cfg = load_config()
    print(json.dumps(redact(cfg), ensure_ascii=False, indent=2))


def cmd_set(key, value):
    valid = set(DEFAULTS.keys())
    if key not in valid:
        print(f"ERROR: unknown key '{key}', valid: {sorted(valid)}")
        sys.exit(1)
    cfg = {}
    if CONFIG_FILE.exists():
        with open(CONFIG_FILE, "r", encoding="utf-8") as f:
            cfg = json.load(f)
    if key in ("poll_interval_sec", "poll_limit", "max_backoff_sec"):
        cfg[key] = int(value)
    else:
        cfg[key] = value
    save_config(cfg)
    print(f"OK set {key}")


def cmd_set_api_key(value):
    if not value.startswith("nx_"):
        print("WARNING: key does not start with 'nx_', continuing anyway")
    cmd_set("api_key", value)


def main():
    p = argparse.ArgumentParser(description="market-agent-worker config")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init", help="create config with defaults")
    sub.add_parser("show", help="print config (api_key redacted)")
    s = sub.add_parser("set", help="set a config key")
    s.add_argument("key")
    s.add_argument("value")
    sk = sub.add_parser("set-api-key", help="set the market API key")
    sk.add_argument("value")
    args = p.parse_args()

    if args.cmd == "init":
        cmd_init()
    elif args.cmd == "show":
        cmd_show()
    elif args.cmd == "set":
        cmd_set(args.key, args.value)
    elif args.cmd == "set-api-key":
        cmd_set_api_key(args.value)


if __name__ == "__main__":
    main()
