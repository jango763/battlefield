"""Measure static checks on historical Git blobs. Never run old application code."""
import json
from pathlib import Path
import re
import subprocess

from workflows import check, yaml


def git(*args):
    return subprocess.check_output(["git", *args], text=True)


def valid_workflow(blob, revision):
    def exists(path):
        return str(path) in git("ls-tree", "-r", "--name-only", revision, "--",
                                ".github/workflows").splitlines()
    try:
        check(git("cat-file", "blob", blob), exists)
        return True
    except (ValueError, yaml.YAMLError):
        return False


pattern = re.compile(r"\b(fix|repair|correct|prevent|restore|resolve|avoid|rollback|revert)\b", re.I)
if git("rev-parse", "--is-shallow-repository").strip() == "true":
    raise SystemExit("Full history required")
log = git("log", "--no-merges", "--format=%H %s", "--", "babylon", ".github/workflows")
candidates = [line.split()[0] for line in log.splitlines() if pattern.search(line.split(" ", 1)[1])]
hits = set()
pairs = []
for commit in candidates:
    changes = git("diff-tree", "--no-commit-id", "--no-abbrev", "-r", "--diff-filter=M",
                  commit, "--", "babylon", ".github/workflows")
    for line in changes.splitlines():
        meta, name = line.split("\t", 1)
        old, new = meta.split()[2:4]
        if name.endswith((".yml", ".yaml")) and name.startswith(".github/workflows/"):
            if not valid_workflow(old, commit+"^") and valid_workflow(new, commit):
                hits.add(commit)
                print(commit[:7], name)
        elif name.endswith((".js", ".cjs", ".mjs", ".html")):
            pairs.append([commit, name, old, new])

checker = Path(__file__).with_name("replay.cjs")
rows = subprocess.check_output(["node", str(checker)], text=True, input=json.dumps(pairs))
for commit, name, error in json.loads(rows):
    hits.add(commit)
    print(commit[:7], name, error)
print(f"{len(hits)} / {len(candidates)} candidate commits caught by static checks")
