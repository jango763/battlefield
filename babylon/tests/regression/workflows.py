"""Check syntax without executing workflow expressions or installing Actions."""
from pathlib import Path
import yaml


def check(text, exists=Path.is_file):
    doc = yaml.safe_load(text)
    # PyYAML resolves an unquoted "on" as True under YAML 1.1.
    if not isinstance(doc, dict) or not doc.get("jobs") or not ("on" in doc or True in doc):
        raise ValueError("Expected workflow triggers and jobs")

    triggers = doc.get("on", doc.get(True))
    if isinstance(triggers, dict):
        for config in triggers.values():
            if not isinstance(config, dict):
                continue
            for entry in config.get("paths", []):
                if entry.startswith(".github/workflows/") and not any(c in entry for c in "*?["):
                    if not exists(Path(entry)):
                        raise ValueError(f"Unknown workflow in path filter: {entry}")


if __name__ == "__main__":
    files = sorted(Path(".github/workflows").glob("*.y*ml"))
    if not files:
        raise SystemExit("No workflows found")
    for path in files:
        try:
            check(path.read_text(encoding="utf-8"))
        except (ValueError, yaml.YAMLError) as exc:
            raise SystemExit(f"{path}: {exc}") from exc
    print(f"Checked {len(files)} workflows")
