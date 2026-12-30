"""Puts the notifier directory on the import path.

Discovery runs these files as top level modules, so remind.py is not importable
from them without this. Every test module starts with `from context import remind`.
"""

import sys
from pathlib import Path

NOTIFIER = Path(__file__).resolve().parents[1]
REPO = NOTIFIER.parent

if str(NOTIFIER) not in sys.path:
    sys.path.insert(0, str(NOTIFIER))

import remind  # noqa: E402

__all__ = ["remind", "NOTIFIER", "REPO"]
