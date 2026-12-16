# Site Blocker

A Chrome extension (Manifest V3) that blocks the sites on your list, either always or on a schedule (days plus a start and end time; overnight windows work).

## Install
1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and pick this folder.
3. Pin the extension, then open **Manage list & schedules**.

## How it works
- `background.js` turns the active sites into `declarativeNetRequest` redirect rules. It does this every minute and whenever the list changes. Tabs already open on a newly blocked site are sent to the block page.
- `schedule.js` holds the shared schedule and domain logic.
- `options.*` is the settings page, `popup.*` is the toolbar popup, and `blocked.*` is the block page. The block page can unblock a site for 1–5 minutes and then return you to the page you were opening; the block comes back by itself.
- Blocking includes subdomains. Timing is accurate to about one minute.

## Tests
`tests/e2e_test.py` loads the extension in Chrome for Testing with Playwright and runs 22 end-to-end checks. One of them waits for a real scheduled window, so the run takes about 4 minutes.

    pip install playwright
    CHROME=/path/to/chrome-for-testing python3 tests/e2e_test.py

Regular Chrome (version 137 and later) won't load unpacked extensions from the command line, so use Chrome for Testing.
