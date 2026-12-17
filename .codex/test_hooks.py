"""Exercise the configured Codex commands with synthetic hook events."""
import json
import re
import subprocess
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
HOOKS = json.loads((HERE / "hooks.json").read_text())["hooks"]
TOKEN = "sk-" + "X" * 40


def invoke(tool="", command=""):
    event = "PreToolUse" if tool else "SessionStart"
    payload = {"hook_event_name": event, "tool_name": tool, "tool_input": {"command": command}}
    group, = [g for g in HOOKS[event] if re.search(g.get("matcher", ""), tool)]
    result = subprocess.run(
        group["hooks"][0]["command"], shell=True, cwd=HERE,
        input=json.dumps(payload), text=True, stdout=subprocess.PIPE, check=True,
    )
    return json.loads(result.stdout or "{}").get("hookSpecificOutput", {})


class Hooks(unittest.TestCase):
    def test_start(self):
        progress = (HERE.parent / ".memory-bank/progress.md").read_text().strip()
        self.assertIn(progress[:4000], invoke()["additionalContext"])

    def test_shell(self):
        self.assertEqual(invoke("Bash", "git status"), {})
        for command in ["git reset --hard", "git push --force", "rm -rf /"]:
            self.assertEqual(invoke("Bash", command)["permissionDecision"], "deny")

    def test_patch(self):
        patch = "*** Begin Patch\n*** Add File: .env\n+KEY=" + TOKEN + "\n"
        self.assertEqual(invoke("apply_patch", patch + "*** End Patch"), {})
        for path in ["main.py", ".env.example"]:
            mixed = patch + f"*** Add File: {path}\n+KEY={TOKEN}\n*** End Patch"
            self.assertEqual(invoke("apply_patch", mixed)["permissionDecision"], "deny")
        removal = f"*** Begin Patch\n*** Update File: app\n@@\n-{TOKEN}\n+safe\n*** End Patch"
        self.assertEqual(invoke("apply_patch", removal), {})


if __name__ == "__main__":
    unittest.main()
