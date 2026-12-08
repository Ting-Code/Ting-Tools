#!/usr/bin/env python3
"""仓库根启动器：python ting.py <工具> <子命令> [参数...]"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from ting_tools.cli import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
