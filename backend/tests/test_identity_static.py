"""Static guard (A7.7): no interpolated SQL and no session-level SET.

text() does not parameterise: an f-string is rendered in Python before the
driver sees it. Identity must only ever travel as a bound parameter to
set_config(..., true).
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

APP = Path(__file__).resolve().parent.parent / "app"
GUARDED = [APP / "identity", APP / "api"]


def _python_files():
    for folder in GUARDED:
        yield from sorted(folder.rglob("*.py"))


def _text_call_arguments(tree):
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Call)
            and getattr(node.func, "id", None) == "text"
            and node.args
        ):
            yield node.args[0]


def test_guarded_folders_exist_and_contain_sql():
    files = list(_python_files())
    assert files, "nothing scanned"
    assert any("text(" in f.read_text() for f in files)


def test_text_arguments_are_plain_string_literals():
    for path in _python_files():
        tree = ast.parse(path.read_text(), filename=str(path))
        for arg in _text_call_arguments(tree):
            # Adjacent literals concatenate into one Constant; anything else
            # (JoinedStr, BinOp with %, .format(), a variable) is refused.
            assert isinstance(arg, ast.Constant) and isinstance(arg.value, str), (
                f"{path.name}:{arg.lineno} text() argument is not a plain literal"
            )


def test_no_session_level_set_or_set_local_statements():
    pattern = re.compile(r"\bSET\s+(LOCAL\s+|SESSION\s+)?(app\.|ROLE\b)", re.IGNORECASE)
    for path in _python_files():
        tree = ast.parse(path.read_text(), filename=str(path))
        for arg in _text_call_arguments(tree):
            assert not pattern.search(arg.value), f"{path.name}:{arg.lineno} uses SET"


def test_set_config_is_always_transaction_local():
    for path in _python_files():
        for match in re.finditer(r"set_config\(([^)]*)\)", path.read_text()):
            args = match.group(1)
            if "app." in args:
                assert args.replace(" ", "").endswith(",true"), (
                    f"{path.name}: set_config without is_local=true: {args}"
                )
