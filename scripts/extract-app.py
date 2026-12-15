#!/usr/bin/env python3
"""Port the canvas module into src/App.tsx without changing tracker logic."""

from pathlib import Path

source = Path("/agent/uploads/av-impact-canvas-source_1d32.txt").read_text()
start = source.index("import {")
end = source.index("</cursor_untrusted_data")
code = source[start:end].rstrip() + "\n"

old_import = """import {
  Button,
  CodeBlock,
  Input,
  Metrics,
  Page,
  Rows,
  Section,
  Segmented,
  Table,
  Text,
  useEffect,
  useGrokTheme,
  useMemo,
  useRef,
  useState,
} from "grok/canvas";
"""

new_import = """import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Button,
  CodeBlock,
  Input,
  Metrics,
  Page,
  Rows,
  Section,
  Table,
  Text,
  useGrokTheme,
  type TableCell,
} from "./ui";
"""

if old_import not in code:
    raise SystemExit("original import block not found")
code = code.replace(old_import, new_import, 1)

mid = 'import type { CSSProperties, TableCell } from "grok/canvas";\n\n'
if mid not in code:
    raise SystemExit("mid-file type import not found")
code = code.replace(mid, "", 1)

if 'from "grok/canvas"' in code:
    raise SystemExit("grok/canvas import still present")

code += """
export {
  STORAGE_KEY,
  DEFAULT_PLAYERS,
  SET_COLORS,
  PLAYER_COLORS,
  parseVoice,
  formatHitPct,
  formatSrPct,
  formatServePct,
  hitPctTone,
  totalAttempts,
};
"""

out = Path("/agent/repos/tmp-3554c5f9b1617e3c/src/App.tsx")
out.write_text(code)
print(f"wrote {out} ({len(code)} chars)")
