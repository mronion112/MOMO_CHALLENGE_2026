"""Exercise the Nhịp An trial APK on its designated QA emulator using native IDs."""
import argparse
import json
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
schema = json.loads((ROOT / "contracts/android-journey-v1.json").read_text(encoding="utf8"))
PACKAGE = schema["package"]
parser = argparse.ArgumentParser()
parser.add_argument("--adb", default="adb")
parser.add_argument("--serial", default="emulator-5586")
args = parser.parse_args()
if not re.fullmatch(r"emulator-\d+", args.serial):
    parser.error("Select a dedicated Android emulator.")


def adb(*parts):
    return subprocess.check_output([args.adb, "-s", args.serial, *parts], timeout=45).decode("utf8", "replace")


def nodes():
    for _ in range(5):
        adb("shell", "uiautomator", "dump", "/data/local/tmp/nhipan-qa.xml")
        xml = adb("shell", "cat", "/data/local/tmp/nhipan-qa.xml")
        try:
            root = ET.fromstring(xml)
        except ET.ParseError:
            continue
        out = {n.get("resource-id").split("/")[-1]: n for n in root.iter("node")
               if n.get("package") == PACKAGE and n.get("resource-id", "").startswith(PACKAGE + ":id/")}
        if out:
            return out
        time.sleep(.3)
    raise RuntimeError("Trial Activity not visible")


def node(key):
    found = nodes()
    if key not in found:
        raise AssertionError(f"Missing {key} in {list(found)}")
    return found[key]


def tap(key):
    bounds = list(map(int, re.findall(r"\d+", node(key).get("bounds"))))
    x, y, right, bottom = bounds
    adb("shell", "input", "tap", str((x + right) // 2), str((y + bottom) // 2))


def expect(key, value):
    actual = node(key).get("text")
    assert actual == value, (key, actual, value)


def to_review(amount, collect):
    for i, step in enumerate(schema["steps"][:5]):
        expect("step_title", step["title"])
        if i == 0 and collect:
            tap("consent")
        if i == 3:
            tap(step["input"])
            adb("shell", "input", "text", str(amount))
            adb("shell", "input", "keyevent", "KEYCODE_BACK")
        tap(step["next"])
    expect("step_title", schema["steps"][5]["title"])


adb("shell", "am", "start", "-S", "-n", PACKAGE + "/" + schema["activity"])
to_review(2000000, True)
tap("open_invoice")
expect("step_title", "Hóa đơn học phí mẫu")
tap("close_invoice")
tap("confirm_transfer")
expect("result", schema["terminal"]["completed"])
assert "Số liệu trước xác nhận" in node("evidence").get("text")
tap("new_trial")
to_review(6000000, False)
tap("confirm_transfer")
expect("result", schema["verification"]["title"])
tap("hold_transfer")
expect("result", schema["terminal"]["held"])
assert "evidence" not in nodes()
print("PASS Android: six native screens, invoice round trip, consent, completion and hold.")
