# Babylon offline regressions

Run from the root with Node 22 and system Python 3 with PyYAML.

    node babylon/tests/regression/check.cjs
    /usr/bin/python3 babylon/tests/regression/workflows.py

Run the existing agent gate as well. This job adds syntax checks, local script references,
narrow browser API checks, 32 offline scripts outside the agent gate, sustained fire at
three frame rates, terrain paint and culling tests, and tests for the checker itself.
Add new standalone offline tests to the list in check.cjs. Renaming or deleting one
without updating the list fails the job. New browser scripts and workflows are scanned
automatically. No dependency installation or render changes.

The API rules match specific code patterns. They can miss aliases or flag examples
inside strings. The HTML pass handles ordinary script tags, not generated markup.
The YAML check parses documents and literal workflow path references. It does not
validate the whole Actions schema. Browser startup, visual fidelity and touch behavior
still require the existing WebGL jobs and device review.

## Replay against 53274a1

From a full clone, run the following command to compare static checks on historical
blobs. It does not run historical code. It scans non-merge subjects in babylon/ and
.github/workflows/ for the repair verbs in replay.py, then compares modified files
to their parents. One commit counts once. Added or deleted files and historical
script URLs are not scored. A new clone with later commits can produce different totals.

    /usr/bin/python3 -B babylon/tests/regression/replay.py

The initial scan covered 947 non-merge commits. 128 subjects matched, including
changes to previews, experiments, documentation, tests, and visual design. This proxy
can both miss bugs and include non-bugs. It is not a curated incident database.

| Check | Distinct candidate commits with a failing then passing assertion |
| --- | --- |
| JS, CJS and inline parsing | 8 |
| YAML parse and workflow paths | 4 |
| Browser API rules | 5 |
| Extra offline suites in this job | 95b6cfd, d3ee24d, 0f57450, 1ee9b9d |
| Terrain gradient opacity and culling | 27c837e, 2440e69 |
| Existing integration checks | baff3c6, ff7cd78, d14e8a8, 5dac894, 183064f |

Static replay accounts for 17 cases. The other 11 were checked separately on isolated
before/after trees. For fixes to tests themselves, run the repository test as it was
on each side. For product changes, run the same assertion against both versions.
For 1ee9b9d use the current combat-presentation suite. For the joystick, winding
and HUD changes use the integration test at the fixing commit. For the terrain tests
copy terrain.cjs into both snapshots and compare the two named assertions separately.
The new cadence check also catches ff7cd78, already covered by weapon-balance.
The recorded total is 28/128, including pre-existing checks. This is a lower bound
on verified matches in this candidate list, not a 90% prevention claim.

Four legacy standalone scripts still fail on the base revision (allied-casting,
game-entry, legacy-visual and modern-art). They assert earlier scene or gameplay
contracts. Keep them visible for review before adopting them as required tests.
No existing checks were changed. Playwright-dependent tests belong in browser jobs.
