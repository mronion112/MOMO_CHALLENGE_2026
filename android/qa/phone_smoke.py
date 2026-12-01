"""Exercise the TechIn Bank trial APK on its designated QA emulator using native IDs."""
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
BACKGROUND_SECONDS = 240
DURATION_TOLERANCE_SECONDS = 15
DEADLINE = time.monotonic() + 900

parser = argparse.ArgumentParser()
parser.add_argument("--adb", default="adb")
parser.add_argument("--serial", default="emulator-5586")
args = parser.parse_args()
if not re.fullmatch(r"emulator-\d+", args.serial):
    parser.error("Select a dedicated Android emulator.")


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def adb(*parts):
    remaining = DEADLINE - time.monotonic()
    if remaining <= 0:
        raise TimeoutError("Android smoke test exceeded its 900-second budget")
    return subprocess.check_output(
        [args.adb, "-s", args.serial, *parts],
        timeout=min(30, remaining),
        stderr=subprocess.STDOUT,
    ).decode("utf8", "replace")


def snapshot():
    for _ in range(3):
        adb("shell", "uiautomator", "dump", "/data/local/tmp/techin-qa.xml")
        xml = adb("shell", "cat", "/data/local/tmp/techin-qa.xml")
        try:
            root = ET.fromstring(xml)
        except ET.ParseError:
            time.sleep(0.2)
            continue
        if any(n.get("package") == PACKAGE for n in root.iter("node")):
            return root
        time.sleep(0.2)
    raise AssertionError("Trial Activity not visible")


def indexed(root):
    prefix = PACKAGE + ":id/"
    return {
        n.get("resource-id")[len(prefix):]: n
        for n in root.iter("node")
        if n.get("package") == PACKAGE
        and n.get("resource-id", "").startswith(prefix)
    }


def bounds(n):
    values = list(map(int, re.findall(r"-?\d+", n.get("bounds", ""))))
    require(len(values) == 4, "Invalid UI bounds")
    return values


def scroll(root, forward):
    containers = [
        n for n in root.iter("node")
        if n.get("package") == PACKAGE and n.get("scrollable") == "true"
    ]
    if not containers:
        return False
    left, top, right, bottom = bounds(containers[0])
    x = (left + right) // 2
    low = top + (bottom - top) * 4 // 5
    high = top + (bottom - top) // 5
    start, end = (low, high) if forward else (high, low)
    adb("shell", "input", "swipe", str(x), str(start), str(x), str(end), "250")
    return True


def node(key):
    for direction in (True, False):
        for _ in range(5):
            root = snapshot()
            found = indexed(root)
            if key in found:
                left, top, right, bottom = bounds(found[key])
                if right > left and bottom > top:
                    return found[key]
            if not scroll(root, direction):
                break
    raise AssertionError(f"Missing or inaccessible native ID: {key}")


def tap(key):
    target = node(key)
    require(target.get("enabled") == "true", f"{key} is disabled")
    left, top, right, bottom = bounds(target)
    adb("shell", "input", "tap", str((left + right) // 2), str((top + bottom) // 2))


def expect(key, value):
    actual = node(key).get("text", "")
    require(actual == value, f"{key}: expected {value!r}, observed {actual!r}")


def page_text():
    texts = set()
    ids = set()
    for direction in (False, True):
        previous = None
        for _ in range(6):
            root = snapshot()
            ids.update(indexed(root))
            texts.update(
                n.get("text", "")
                for n in root.iter("node")
                if n.get("package") == PACKAGE
            )
            signature = ET.tostring(root)
            if signature == previous:
                break
            previous = signature
            if not scroll(root, direction):
                break
    return "\n".join(sorted(texts)), ids


def expect_balance(value):
    text, _ = page_text()
    matches = re.findall(r"Số dư thử\s*·\s*([\d.,\s\u00a0\u202f]+)\s*₫", text)
    observed = [int(re.sub(r"\D", "", match)) for match in matches]
    require(value in observed, f"Expected balance {value}, observed {observed}")


def dismiss_ime():
    state = adb("shell", "dumpsys", "input_method")
    shown = re.search(
        r"\b(?:mInputShown|mIsInputViewShown|isInputViewShown)\s*=\s*true\b",
        state,
    )
    if shown:
        adb("shell", "input", "keyevent", "KEYCODE_BACK")
        time.sleep(0.2)
    # Never send an unconditional Back: the Activity treats it as cancellation.
    expect("step_title", schema["steps"][3]["title"])


def to_review(amount, collect):
    for i, step in enumerate(schema["steps"][:5]):
        expect("step_title", step["title"])
        if i == 0:
            checked = node("consent").get("checked")
            require(checked in ("true", "false"), "Consent checkbox state unavailable")
            if (checked == "true") != collect:
                tap("consent")
            require(
                node("consent").get("checked") == str(collect).lower(),
                "Consent did not match requested state",
            )
        if i == 3:
            input_id = step["input"]
            tap(input_id)
            adb("shell", "input", "text", str(amount))
            expect(input_id, str(amount))
            dismiss_ime()
        tap(step["next"])
    expect("step_title", schema["steps"][5]["title"])


def interruption_evidence():
    text = node("evidence").get("text", "")
    require("Số liệu trước xác nhận" in text, "Missing pre-confirmation evidence")
    match = re.search(
        r"Rời màn hình xem lại:\s*(\d+)\s*lần\s*·\s*(\d+)\s*ms",
        text,
    )
    require(match is not None, f"Missing interruption counters: {text!r}")
    return int(match.group(1)), int(match.group(2))


def complete_transfer():
    tap("confirm_transfer")
    status = node("result").get("text", "")
    require(status == schema["terminal"]["completed"], f"Unexpected extra prompt: {status}")
    return status


def main():
    component = PACKAGE + "/" + schema["activity"]
    adb("shell", "am", "start", "-W", "-S", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER", "-n", component)

    # A real Home interruption, with the existing review draft retained.
    to_review(2000000, True)
    started = time.monotonic()
    adb("shell", "input", "keyevent", "KEYCODE_HOME")
    home_returned = time.monotonic()
    home_state = adb("shell", "dumpsys", "activity", "activities")
    resumed = [
        line for line in home_state.splitlines()
        if re.search(r"(?:mResumedActivity|topResumedActivity)\s*[:=]", line)
    ]
    require(resumed, "Could not establish the foreground Activity after Home")
    require(
        all(PACKAGE + "/" not in line for line in resumed),
        "Trial Activity remained resumed after Home",
    )

    # Sleep for an actual 240 seconds after Home completed; no clock simulation.
    print("Wallet is in background. Waiting 240 real seconds.", flush=True)
    wake_at = home_returned + BACKGROUND_SECONDS
    while time.monotonic() < wake_at:
        time.sleep(max(0, min(1, wake_at - time.monotonic())))
    resume_requested = time.monotonic()
    adb(
        "shell", "am", "start",
        "-a", "android.intent.action.MAIN",
        "-c", "android.intent.category.LAUNCHER",
        "--activity-reset-task-if-needed",
        "-n", component,
    )
    expect("step_title", schema["steps"][5]["title"])
    external_status = complete_transfer()
    count, duration_ms = interruption_evidence()
    print(
        f"External: interruptions={count}, observed_duration_ms={duration_ms}, "
        f"home_wait_seconds={resume_requested - home_returned:.3f}, "
        f"initial_status={external_status!r}, "
        f"final_status={schema['terminal']['completed']!r}",
        flush=True,
    )
    require(count == 1, f"Expected one real interruption, observed {count}")
    duration_seconds = duration_ms / 1000
    require(
        abs(duration_seconds - BACKGROUND_SECONDS) <= DURATION_TOLERANCE_SECONDS,
        f"Background duration outside tolerance: {duration_seconds:.3f}s",
    )
    require(
        abs(duration_seconds - (resume_requested - started))
        <= DURATION_TOLERANCE_SECONDS,
        "Reported interruption duration disagrees with host elapsed time",
    )
    expect_balance(18000000)

    # An internal invoice round trip must not create a real interruption.
    tap("new_trial")
    to_review(2000000, True)
    tap("open_invoice")
    expect("step_title", "Hóa đơn học phí mẫu")
    tap("close_invoice")
    expect("step_title", schema["steps"][5]["title"])
    internal_status = complete_transfer()
    count, duration_ms = interruption_evidence()
    print(
        f"Internal: interruptions={count}, observed_duration_ms={duration_ms}, "
        f"initial_status={internal_status!r}, "
        f"final_status={schema['terminal']['completed']!r}",
        flush=True,
    )
    require((count, duration_ms) == (0, 0), "Internal invoice counted as background")
    expect_balance(16000000)

    # High amount must still offer verification with measurement disabled.
    tap("new_trial")
    to_review(6000000, False)
    tap("confirm_transfer")
    expect("result", schema["verification"]["title"])
    _, ids = page_text()
    require("evidence" not in ids, "Evidence displayed with consent off")
    tap("hold_transfer")
    expect("result", schema["terminal"]["held"])
    expect_balance(16000000)
    _, ids = page_text()
    require("evidence" not in ids, "Held transaction displayed evidence without consent")
    print(
        f"High amount: consent=off, status={schema['terminal']['held']!r}, "
        "balance=16000000",
        flush=True,
    )
    print(
        "PASS Android: actual 240-second Home interruption, retained review draft, "
        "18m first balance, internal 2m completion, and consent-off 6m hold.",
        flush=True,
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"FAIL Android: {type(exc).__name__}: {exc}", flush=True)
        raise