"""Exercise the public wallet via two real Chromium tabs in a clean mobile-sized profile."""
import argparse
import json
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path
from urllib.parse import quote

from websockets.sync.client import connect


def wait_for(check, name, seconds=35):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        value = check()
        if value:
            return value
        time.sleep(0.2)
    raise RuntimeError(f"Timed out: {name}")


class Tab:
    def __init__(self, ws):
        self.ws = ws
        self.seq = 0
        self.confirms = []
        self.errors = []

    def command(self, method, **params):
        self.seq += 1
        self.ws.send(json.dumps(dict(id=self.seq, method=method, params=params)))
        while True:
            event = json.loads(self.ws.recv(timeout=35))
            if event.get("id") == self.seq:
                if "error" in event:
                    raise RuntimeError(event["error"])
                return event["result"]
            if event.get("method") == "Network.requestWillBeSent":
                req = event["params"]["request"]
                if req["url"].endswith("/confirm") and req["method"] == "POST":
                    self.confirms.append(json.loads(req["postData"])["features"])
            if event.get("method") == "Runtime.exceptionThrown":
                self.errors.append(event["params"]["exceptionDetails"]["text"])

    def js(self, expression):
        result = self.command("Runtime.evaluate", expression=expression, returnByValue=True)
        if "exceptionDetails" in result:
            raise RuntimeError(result["exceptionDetails"]["text"])
        return result["result"].get("value")

    def ready(self, expression):
        return wait_for(lambda: self.js(expression), expression)

    def click(self, selector):
        el = 'document.querySelector(' + json.dumps(selector) + ')'
        self.ready(f'{el} && {el}.getClientRects().length && !{el}.disabled')
        self.js(f'{el}.click()')


def exercise(tab, http, wallet, url):
    tab.command("Network.enable")
    tab.command("Runtime.enable")
    tab.command("Emulation.setDeviceMetricsOverride", width=412, height=915,
                deviceScaleFactor=2.625, mobile=True)
    tab.command("Emulation.setTouchEmulationEnabled", enabled=True)
    tab.command("Page.navigate", url=url)
    tab.click("#recipient-tuition")
    tab.click("#telemetry-consent")
    tab.click("#amount-2m")
    tab.click("#review-button")
    tab.ready("document.querySelector('#review-panel').getClientRects().length && !document.querySelector('#confirm-transfer').disabled")
    assert tab.js("document.documentElement.scrollWidth <= innerWidth")
    # Independently time trusted browser lifecycle events against the app's submitted counters.
    tab.js("""window.qaVisibility=[]; document.addEventListener('visibilitychange', e => {
      if(e.isTrusted) window.qaVisibility.push([document.visibilityState,performance.now()]);
    })""")
    start = time.monotonic()
    invoice = "data:text/html;charset=utf-8," + quote("<title>Hóa đơn học phí mẫu</title><h1>Học phí</h1><p>2.000.000 đồng</p>")
    other = json.loads(http("/json/new?" + quote(invoice, safe=""), "PUT"))
    http("/json/activate/" + other["id"])
    tab.ready("document.hidden")
    print("Wallet hidden by Chromium. Waiting 240 real seconds.", flush=True)
    remaining = tab.js("240000 - (performance.now() - window.qaVisibility[0][1])")
    time.sleep(max(0, remaining / 1000))
    assert tab.js("document.hidden")
    http("/json/activate/" + wallet["id"])
    tab.ready("!document.hidden")
    elapsed = time.monotonic() - start
    transitions = tab.js("window.qaVisibility")
    assert [t[0] for t in transitions] == ["hidden", "visible"], transitions
    hidden_ms = transitions[1][1] - transitions[0][1]
    tab.click("#confirm-transfer")
    tab.ready("document.querySelector('#transfer-status').dataset.status === 'completed'")
    features, = tab.confirms
    assert features["hiddenCount"] == 1 and abs(features["hiddenMs"] - hidden_ms) < 1000, features
    assert 239000 <= hidden_ms <= 265000, hidden_ms
    assert tab.js("document.querySelector('#result-balance').textContent.replace(/[^0-9]/g,'')") == "18000000"
    case_id = tab.js("document.querySelector('#result-case-id').textContent")
    tab.click("#analyst-workspace-button")
    tab.click('[data-action="open-case"]')
    tab.click("#compare-policies")
    tab.ready("document.querySelector('#policy-b-action').textContent.toLowerCase().includes('tiếp tục')")
    print(json.dumps(dict(case=case_id, elapsed_seconds=round(elapsed, 3), browser_hidden_ms=round(hidden_ms), features=features,
                          result="completed", balance=18000000, analyst="continue")), flush=True)
    tab.click("#customer-workspace-button")
    tab.click("#new-transfer")
    if tab.js("document.querySelector('#telemetry-consent').checked"):
        tab.click("#telemetry-consent")
    tab.click("#recipient-new")
    tab.js("const input=document.querySelector('#amount'); input.value='6000000'; input.dispatchEvent(new Event('input',{bubbles:true}))")
    tab.click("#review-button")
    tab.click("#confirm-transfer")
    tab.ready("!document.querySelector('#verification-question').hidden")
    tab.click("#verify-transfer")
    tab.ready("document.querySelector('#transfer-status').dataset.status === 'held'")
    assert tab.confirms == [features, None] and not tab.errors, tab.errors
    assert tab.js("document.querySelector('#result-balance').textContent.replace(/[^0-9]/g,'')") == "18000000"
    print("PASS: consent off, 6m verified then held; balance still 18m.", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--chrome", required=True)
    parser.add_argument("--url", required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="techin-public-qa-", ignore_cleanup_errors=True) as profile:
        proc = subprocess.Popen([args.chrome, "--headless=new", "--no-first-run", "--disable-sync",
                                 "--no-default-browser-check", "--remote-debugging-port=0",
                                 "--user-data-dir=" + profile, "about:blank"],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            file = Path(profile, "DevToolsActivePort")
            port = wait_for(lambda: file.exists() and file.read_text().splitlines()[0], "browser port")

            def http(path, method="GET"):
                req = urllib.request.Request(f"http://127.0.0.1:{port}" + path, method=method)
                with urllib.request.urlopen(req, timeout=10) as response:
                    return response.read()

            wallet = next(t for t in json.loads(http("/json/list")) if t["type"] == "page")
            with connect(wallet["webSocketDebuggerUrl"], proxy=None) as ws:
                try:
                    exercise(Tab(ws), http, wallet, args.url)
                finally:
                    ws.send(json.dumps(dict(id=-1, method="Browser.close")))
        finally:
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()


if __name__ == "__main__":
    main()
