"""Reproduce the desktop GM-407 tier comparison with Playwright and Chromium."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

TIERS = ['ultra', 'veryHigh', 'high', 'medium', 'low']
ROUTE = {'parked','boarding','closing','ignition','takeoff','maneuver',
         'boost','cruise','approach','landing'}


def benchmark(pw, opts):
    chrome = pw.chromium.launch(
        headless=True,
        chromium_sandbox=True,
        executable_path=opts.browser,
        ignore_default_args=['--use-angle'],
        args=['--enable-gpu','--enable-webgl'] +
             (['--use-angle=' + opts.angle] if opts.angle else []),
    )
    try:
        page = chrome.new_page(viewport={'width':opts.width,'height':opts.height},
                               device_scale_factor=opts.dpr)
        issues = []
        page.on('pageerror', lambda error: issues.append(str(error)))
        page.on('console', lambda msg: issues.append(msg.text) if msg.type=='error' else None)
        page.goto(f'http://127.0.0.1:{opts.port}/preview/shuttle?quality=ultra&stats=1')
        page.wait_for_selector('#benchmark')
        for tier in TIERS:
            if tier!='ultra':
                page.select_option('#quality', tier)
            page.wait_for_timeout(550)
            page.locator('#benchmark').click()
            page.wait_for_function(
                "document.getElementById('message').innerText.includes('测试完成')",
                timeout=180_000,
            )
            with page.expect_download() as saved:
                page.locator('#saveReport').click()
            report = json.loads(saved.value.path().read_text())
            if issues:
                raise RuntimeError(issues[:3])
            if (report['quality']!=tier or not report['finished'] or
                    set(report['byAction'])!=ROUTE):
                raise RuntimeError(f'Incomplete {tier} report')
            opts.out.mkdir(exist_ok=True,parents=True)
            (opts.out/(tier+'.json')).write_text(json.dumps(report,indent=2,ensure_ascii=False))
            m=report['overall']
            print(f"{tier:10} {m['fps']:.2f} fps   p95 {m['p95']:.2f} ms   "
                  f"p99 {m['p99']:.2f} ms   slow {m['slow']}/{m['frames']}", flush=True)
    finally:
        chrome.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=5186)
    parser.add_argument('--browser',help='Optional Chromium executable')
    parser.add_argument('--angle',help='Optional graphics backend, e.g. metal on macOS')
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--width',type=int,default=1666)
    parser.add_argument('--height',type=int,default=920)
    parser.add_argument('--dpr',type=float,default=2)
    with sync_playwright() as pw:
        benchmark(pw,parser.parse_args())
