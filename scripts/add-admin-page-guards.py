#!/usr/bin/env python3
"""Insert requireAdmin() at the top of every admin page component.

Why: Next.js renders a layout and its page in parallel. notFound() thrown by
the admin LAYOUT sets the 404 status, but the page's own RSC output (with DB
queries already executed) still streams into the response payload. Guarding
every page component directly means the page throws BEFORE any query runs,
so no admin data can leak in the flight payload.

Usage: python3 scripts/add-admin-page-guards.py
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "src" / "app" / "admin"

IMPORT_LINE = 'import { requireAdmin } from "@/lib/auth/require-admin";'

pages = sorted(ROOT.rglob("page.tsx"))
changed, skipped = [], []

for path in pages:
    src = path.read_text(encoding="utf-8")

    if "requireAdmin" in src:
        skipped.append((path, "already guarded"))
        continue

    m = re.search(
        r"export default (async )?function ([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*\{",
        src,
    )
    if not m:
        skipped.append((path, "no default export match"))
        continue

    is_async = bool(m.group(1))

    # 1) Ensure the function is async (guard needs await).
    if not is_async:
        src = src.replace(
            f"export default function {m.group(2)}",
            f"export default async function {m.group(2)}",
            1,
        )

    # Re-match after the (possible) async rewrite.
    m = re.search(
        r"export default async function ([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*\{",
        src,
    )
    assert m, f"lost match after async rewrite in {path}"

    # 2) Insert the guard as the first statement of the component body.
    fn_start = src.index(m.group(0))
    body_open = src.index("{", fn_start + len(m.group(0)) - 1)
    src = (
        src[: body_open + 1]
        + "\n  // Page-level admin guard: Next renders layout and page in parallel, so\n"
        + "  // the layout's notFound() alone cannot stop this component's queries\n"
        + "  // from streaming into the response (defense in depth, spec Section H).\n"
        + "  await requireAdmin();\n"
        + src[body_open + 1 :]
    )

    # 3) Add the import after the last top-of-file import line.
    lines = src.splitlines(keepends=True)
    last_import = max(
        (i for i, line in enumerate(lines) if line.startswith("import ")),
        default=-1,
    )
    lines.insert(last_import + 1, IMPORT_LINE + "\n")
    src = "".join(lines)

    path.write_text(src, encoding="utf-8")
    changed.append(path.relative_to(ROOT))

print(f"Guarded {len(changed)} pages:")
for p in changed:
    print(f"  + {p}")
if skipped:
    print(f"Skipped {len(skipped)}:")
    for p, reason in skipped:
        print(f"  - {p}: {reason}")
