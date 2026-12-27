#!/usr/bin/env python3
"""Bind a HatCast worktree to one BMad 7 ticket and guard local closure."""
import argparse
import importlib.util
import json
import os
import re
import subprocess
import sys
import tomllib
import unicodedata
from pathlib import Path

TREE = Path("_bmad-output/initiative-hatcast/tickets")
KEY = re.compile(r"[0-9]+-[0-9]+[a-z]?(?:-[a-z0-9]+)+")
STATES = {"draft", "ready-for-dev", "in-progress", "in-review", "built", "done", "blocked", "dropped"}


def slug(value):
    ascii_value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub("[^a-z0-9]+", "-", ascii_value.lower()).strip("-")


def find(key):
    if not KEY.fullmatch(key):
        raise ValueError("STORY_KEY_INVALID")
    epic, ident, _ = key.split("-", 2)
    folder = TREE / f"epic-{epic}" / "tickets"
    entries = tomllib.loads((folder / "tickets.toml").read_text())["entry"]
    matches = [e for e in entries if str(e["id"]) == ident]
    if len(matches) != 1:
        raise ValueError("TICKET_UNKNOWN_OR_AMBIGUOUS")
    entry = matches[0]
    canonical = slug(entry.get("v6_key") or f"{epic}-{ident}-{entry['title']}")
    if canonical != key:
        raise ValueError("STORY_KEY_MISMATCH")
    return folder, entry


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def tickets(*args):
    command = [sys.executable] if importlib.util.find_spec("yaml") else ["uv", "run"]
    result = subprocess.run(command + ["_bmad/method/scripts/tickets.py", "--project-root", ".", *args],
                            text=True, stdout=subprocess.PIPE, check=True)
    return json.loads(result.stdout)


def resolve(key):
    folder, entry = find(key)
    ref = ".".join(key.split("-")[:2])
    ticket = tickets("find", ref)
    raw = Path(ticket["plan"])
    path = raw.resolve().relative_to(Path.cwd())
    if path.parent != folder or raw.is_symlink():
        raise ValueError("TICKET_PATH_INVALID")
    return ref, ticket, path


def ensure_startable(key):
    ref, ticket, path = resolve(key)
    if ticket["state"] in ("done", "dropped") or ticket.get("unknown"):
        raise ValueError("TICKET_NOT_AVAILABLE")
    if ticket["state"] in ("planned", "backlog"):
        ready = tickets("next")["ready_to_start"]
        if not any(row["ref"] == ref for row in ready):
            raise ValueError("TICKET_NOT_READY")
    return ref, ticket, path


def bind(key):
    ref, ticket, path = ensure_startable(key)
    branch = "feat/" + key
    if git("branch", "--show-current") != branch:
        raise ValueError("WRONG_WORKTREE")
    if path.exists():
        text = path.read_text()
        if re.search(r"(?m)^feature_branch: " + re.escape(branch) + "$", text):
            print("TRACKING=present")
            return
        if ticket["state"] not in ("planned", "backlog"):
            raise ValueError("EXISTING_PLAN_NEEDS_REVIEW")
    else:
        path = path.parent / f"story-{ticket['id']}-plan.md"
        if path.exists() or path.is_symlink():
            raise ValueError("PLAN_ALREADY_EXISTS")
        text = f'---\nticket: "{ticket["id"]}"\ntype: feature\nstatus: ready-for-dev\n---\n'
    baseline = git("config", "--local", "--get", f"hatcast.story.{key}.baseline")
    if not re.fullmatch("[a-f0-9]{40}", baseline):
        raise ValueError("INVALID_BASELINE")
    subprocess.run(["git", "merge-base", "--is-ancestor", baseline, "HEAD"], check=True)
    if not text.startswith("---\n") or re.search(r"(?m)^(feature_branch|baseline_revision|prior_e2e_evidence):", text):
        raise ValueError("PLAN_ALREADY_BOUND")
    fields = (f"feature_branch: {branch}\nbaseline_revision: {baseline}\n"
              f"prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/{key}.json\n")
    if git("status", "--porcelain", "--", str(path)):
        raise ValueError("UNCOMMITTED_PLAN")
    path.write_text(text.replace("---\n", "---\n" + fields, 1))
    print("TRACKING=added")
    print(f"TRACKING_PATH={path}")


def update(value):
    key, separator, state = value.partition("=")
    state = {"review": "in-review", "cancelled": "dropped"}.get(state, state)
    if not separator or state not in STATES:
        raise ValueError("STATUS_UPDATE_INVALID")
    ref, ticket, path = resolve(key)
    if ticket["status"] == state:
        print("TRACKING=present")
        return
    if ticket["state"] in ("done", "dropped") or ticket.get("unknown"):
        raise ValueError("TICKET_NOT_AVAILABLE")
    if git("branch", "--show-current") != "feat/" + key or not path.is_file():
        raise ValueError("WRONG_WORKTREE")
    if state == "done":
        if ticket["status"] not in ("built", "in-review"):
            raise ValueError("REVIEW_REQUIRED")
        before = path.read_bytes()
        if f"feature_branch: feat/{key}\n".encode() not in before:
            raise ValueError("TICKET_BRANCH_MISMATCH")
        worktree = git("status", "--porcelain", "--untracked-files=all")
        revision = git("rev-parse", "HEAD")
        subprocess.run([sys.executable, "scripts/v2/story-checks.py"], check=True)
        if (path.read_bytes() != before or git("rev-parse", "HEAD") != revision
                or git("status", "--porcelain", "--untracked-files=all") != worktree):
            raise ValueError("TICKET_CHANGED_DURING_CHECKS")
    tickets("mark", ref, state)
    print(f"STATUS={key}:{state}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--project-root", type=Path, default=Path.cwd())
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--story-key")
    group.add_argument("--check-key")
    group.add_argument("--set-status")
    args = parser.parse_args()
    try:
        os.chdir(args.project_root)
        if args.check_key:
            ensure_startable(args.check_key)
        elif args.story_key:
            bind(args.story_key)
        else:
            update(args.set_status)
    except (OSError, ValueError, KeyError, subprocess.CalledProcessError) as error:
        print(f"ERROR={error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
