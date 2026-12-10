#!/usr/bin/env python3
"""Refresh generated sections in HANDOVER.md using only the standard library."""

from __future__ import annotations

import fnmatch
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HANDOVER_PATH = ROOT / "HANDOVER.md"
SKIP_DIRECTORIES = {
    ".git",
    "__pycache__",
    "dist",
    "node_modules",
    "venv",
    ".venv",
}
AUTO_SECTIONS = ("TREE", "API", "DB", "ENV", "FRONTEND", "GIT")


def _is_skipped(path: Path) -> bool:
    """Return whether a directory or file should be omitted from generated output."""
    if path.is_dir() and path.name in SKIP_DIRECTORIES:
        return True
    return path.is_file() and fnmatch.fnmatch(path.name, "*.db")


def _tree_lines(directory: Path, indent: str = "") -> list[str]:
    """Render a directory tree while omitting dependencies and generated artifacts."""
    entries = sorted(
        (entry for entry in directory.iterdir() if not _is_skipped(entry)),
        key=lambda entry: (entry.name.casefold(), entry.name),
    )
    lines: list[str] = []
    for index, entry in enumerate(entries):
        is_last = index == len(entries) - 1
        connector = "`-- " if is_last else "|-- "
        suffix = "/" if entry.is_dir() else ""
        lines.append(f"{indent}{connector}{entry.name}{suffix}")
        if entry.is_dir():
            extension = "    " if is_last else "|   "
            lines.extend(_tree_lines(entry, indent + extension))
    return lines


def _tree_section() -> str:
    lines = [f"{ROOT.name}/", *_tree_lines(ROOT)]
    return "```text\n" + "\n".join(lines) + "\n```"


def _router_prefixes(source: str) -> dict[str, str]:
    """Find literal APIRouter prefixes by assigned variable name."""
    routers: dict[str, str] = {}
    pattern = re.compile(
        r"\b(?P<name>[A-Za-z_]\w*)\s*=\s*APIRouter\s*\((?P<args>[^)]*)\)",
        re.DOTALL,
    )
    for match in pattern.finditer(source):
        prefix_match = re.search(
            r"\bprefix\s*=\s*(['\"])(?P<value>.*?)\1", match.group("args")
        )
        routers[match.group("name")] = (
            prefix_match.group("value") if prefix_match else ""
        )
    return routers


def _api_section() -> str:
    route_pattern = re.compile(
        r"@(?P<router>[A-Za-z_]\w*)\."
        r"(?P<method>get|post|put|delete)\s*"
        r"\(\s*(?P<quote>['\"])(?P<path>[^'\"]+)(?P=quote)",
        re.IGNORECASE,
    )
    rows: list[tuple[str, str, str]] = []
    router_dir = ROOT / "backend" / "app" / "routers"
    for source_path in sorted(router_dir.glob("*.py")):
        source = source_path.read_text(encoding="utf-8")
        prefixes = _router_prefixes(source)
        for match in route_pattern.finditer(source):
            prefix = prefixes.get(match.group("router"), "").rstrip("/")
            route_path = match.group("path")
            full_path = f"{prefix}/{route_path.lstrip('/')}" if prefix else route_path
            rows.append(
                (match.group("method").upper(), full_path, source_path.relative_to(ROOT).as_posix())
            )

    if not rows:
        return "No matching router endpoints found."
    lines = ["| Method | Path | File |", "| --- | --- | --- |"]
    lines.extend(f"| {method} | `{path}` | `{file_path}` |" for method, path, file_path in rows)
    return "\n".join(lines)


def _matching_parenthesis(source: str, opening: int) -> int | None:
    """Find a closing SQL parenthesis while respecting quoted strings."""
    depth = 0
    quote: str | None = None
    index = opening
    while index < len(source):
        char = source[index]
        if quote is not None:
            if char == quote:
                if index + 1 < len(source) and source[index + 1] == quote:
                    index += 1
                else:
                    quote = None
        elif char in {"'", '"', "`"}:
            quote = char
        elif char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
            if depth == 0:
                return index
        index += 1
    return None


def _split_sql_columns(definition: str) -> list[str]:
    """Split a table definition on commas outside nested expressions."""
    items: list[str] = []
    start = 0
    depth = 0
    quote: str | None = None
    index = 0
    while index < len(definition):
        char = definition[index]
        if quote is not None:
            if char == quote:
                if index + 1 < len(definition) and definition[index + 1] == quote:
                    index += 1
                else:
                    quote = None
        elif char in {"'", '"', "`"}:
            quote = char
        elif char == "(":
            depth += 1
        elif char == ")":
            depth -= 1
        elif char == "," and depth == 0:
            items.append(definition[start:index].strip())
            start = index + 1
        index += 1
    tail = definition[start:].strip()
    if tail:
        items.append(tail)
    return items


def _database_section() -> str:
    """Parse CREATE TABLE statements and list declared column names."""
    source_path = ROOT / "backend" / "app" / "db.py"
    source = source_path.read_text(encoding="utf-8")
    table_pattern = re.compile(
        r"\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"
        r"[`\"\[]?(?P<table>[A-Za-z_]\w*)[`\"\]]?\s*\(",
        re.IGNORECASE,
    )
    constraints = {"PRIMARY", "FOREIGN", "UNIQUE", "CHECK", "CONSTRAINT"}
    tables: list[tuple[str, list[str]]] = []
    for match in table_pattern.finditer(source):
        opening = match.end() - 1
        closing = _matching_parenthesis(source, opening)
        if closing is None:
            continue
        columns: list[str] = []
        for item in _split_sql_columns(source[opening + 1 : closing]):
            column_match = re.match(r'[`"\[]?([A-Za-z_]\w*)[`"\]]?\s+', item)
            if column_match and column_match.group(1).upper() not in constraints:
                columns.append(column_match.group(1))
        tables.append((match.group("table"), columns))

    if not tables:
        return "No CREATE TABLE statements found in `backend/app/db.py`."
    lines = ["| Table | Columns |", "| --- | --- |"]
    for table, columns in tables:
        lines.append(f"| `{table}` | {', '.join(f'`{name}`' for name in columns)} |")
    return "\n".join(lines)


def _environment_section() -> str:
    """List variable names and safe defaults from example files only."""
    env_files = (
        (ROOT / ".env.example", ".env.example"),
        (ROOT / "frontend" / ".env.example", "frontend/.env.example"),
    )
    rows: list[tuple[str, str, str]] = []
    secret_name = re.compile(r"(KEY|SECRET|TOKEN|PASSWORD)", re.IGNORECASE)
    for path, label in env_files:
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            name, value = stripped.split("=", 1)
            name = name.strip()
            default, _, comment = value.partition("#")
            default = default.strip()
            if secret_name.search(name):
                display = "[redacted]" if default else "(empty)"
            else:
                display = default or "(empty)"
                if comment.strip():
                    display += f" - {comment.strip()}"
            rows.append((label, name, display))

    if not rows:
        return "No variables found in the environment example files."
    lines = ["| Example file | Variable | Default or comment |", "| --- | --- | --- |"]
    lines.extend(
        f"| `{file_name}` | `{name}` | `{default}` |"
        for file_name, name, default in rows
    )
    return "\n".join(lines)


def _frontend_section() -> str:
    """List page and component source files."""
    categories = (
        ("Pages", ROOT / "frontend" / "src" / "pages"),
        ("Components", ROOT / "frontend" / "src" / "components"),
    )
    lines = ["| Category | File |", "| --- | --- |"]
    found = False
    for category, directory in categories:
        files = sorted(
            (path for path in directory.iterdir() if path.is_file()),
            key=lambda path: path.name.casefold(),
        ) if directory.exists() else []
        for path in files:
            found = True
            relative = path.relative_to(ROOT).as_posix()
            lines.append(f"| {category} | `{relative}` |")
    return "\n".join(lines) if found else "No page or component files found."


def _git_section() -> str:
    """Return up to fifteen commits, or a clear unavailable note."""
    command = [
        "git",
        "log",
        "-15",
        "--pretty=format:%h %ad %an %s",
        "--date=short",
    ]
    try:
        result = subprocess.run(
            command,
            cwd=ROOT,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            check=False,
        )
    except OSError:
        return "Git history unavailable (Git could not be run)."
    if result.returncode != 0:
        return "Git history unavailable (this folder has no readable Git history)."
    commits = [line for line in result.stdout.splitlines() if line.strip()]
    if not commits:
        return "No commits found."
    return "\n".join(f"- `{commit}`" for commit in commits)


def _generated_sections() -> dict[str, str]:
    return {
        "TREE": _tree_section(),
        "API": _api_section(),
        "DB": _database_section(),
        "ENV": _environment_section(),
        "FRONTEND": _frontend_section(),
        "GIT": _git_section(),
    }


def _replace_section(text: str, name: str, body: str, newline: str) -> str:
    """Replace only the body between one pair of AUTO markers."""
    start_marker = f"<!-- AUTO:{name}:START -->"
    end_marker = f"<!-- AUTO:{name}:END -->"
    start_index = text.find(start_marker)
    if start_index < 0:
        raise ValueError(f"Missing marker: {start_marker}")
    end_index = text.find(end_marker, start_index + len(start_marker))
    if end_index < 0:
        raise ValueError(f"Missing marker: {end_marker}")
    content_start = start_index + len(start_marker)
    if text.startswith("\r\n", content_start):
        content_start += 2
        newline = "\r\n"
    elif text.startswith("\n", content_start):
        content_start += 1
        newline = "\n"
    else:
        raise ValueError(f"Marker {start_marker} must end its own line.")
    if end_index > content_start and text[end_index - 1] == "\r":
        end_index -= 1
    return text[:content_start] + body.rstrip("\r\n") + newline + text[end_index:]


def _set_timestamp(text: str, timestamp: str, newline: str) -> str:
    """Update or prepend the required UTC timestamp line."""
    timestamp_line = f"Last auto-updated: {timestamp}"
    first_line_end = text.find("\n")
    if text.startswith("Last auto-updated:"):
        if first_line_end < 0:
            return timestamp_line
        line_ending = "\r\n" if first_line_end > 0 and text[first_line_end - 1] == "\r" else "\n"
        return timestamp_line + line_ending + text[first_line_end + 1 :]
    return timestamp_line + newline + text


def update_handover() -> bool:
    """Refresh all marked sections and the UTC update line."""
    if not HANDOVER_PATH.exists():
        return False
    with HANDOVER_PATH.open("r", encoding="utf-8", newline="") as handover_file:
        original = handover_file.read()

    has_markers = any(
        f"<!-- AUTO:{name}:{edge} -->" in original
        for name in AUTO_SECTIONS
        for edge in ("START", "END")
    )
    if not has_markers:
        return False

    newline = "\r\n" if "\r\n" in original else "\n"
    updated = original
    for name, body in _generated_sections().items():
        updated = _replace_section(updated, name, body, newline)
    timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds").replace(
        "+00:00", "Z"
    )
    updated = _set_timestamp(updated, timestamp, newline)
    if updated == original:
        print("HANDOVER.md is already up to date.")
        return False

    with HANDOVER_PATH.open("w", encoding="utf-8", newline="") as handover_file:
        handover_file.write(updated)
    print("Updated HANDOVER.md: refreshed six AUTO sections and the UTC timestamp.")
    return True


def main() -> int:
    try:
        update_handover()
    except (OSError, ValueError) as error:
        print(f"Could not update HANDOVER.md: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
