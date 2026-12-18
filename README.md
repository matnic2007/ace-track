# Ace Track

Offline AML payout log for the Ace Casino cage (AGLC rules), built to run on a single iPad in airplane mode.

- Patron names and payouts are stored only on the iPad and erased at the end of each gaming day (5:00 AM).
- The app makes no network requests; it works fully offline once added to the home screen.
- Setup steps: see [IPAD-SETUP.md](IPAD-SETUP.md).

Plain HTML, CSS and JavaScript — no build step. Settings (thresholds, G labels) are in the `CONFIG` block at the top of `app.js`.

Practice app: `practice/index.html` is generated from `index.html` — run `tools/make-practice-page.py` after changing `index.html`. Icons: `tools/make-icons.sh`.
