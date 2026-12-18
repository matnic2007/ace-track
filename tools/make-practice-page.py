#!/usr/bin/env python3
"""Writes practice/index.html from index.html. Run after every change to index.html.
The copy loads the same app files (via <base href="../">); app.js sees /practice/ in the address
and switches to practice mode with its own separate storage."""
import os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
s = open(os.path.join(root, 'index.html')).read()
swaps = [
    ('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="../">\n<!-- GENERATED from index.html by tools/make-practice-page.py: do not edit by hand. -->'),
    ('<meta name="apple-mobile-web-app-title" content="Ace Track">', '<meta name="apple-mobile-web-app-title" content="Ace Practice">'),
    ('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="practice/manifest.webmanifest">'),
    ('<title>Ace Track</title>', '<title>Ace Practice</title>'),
]
for a, b in swaps:
    assert s.count(a) == 1, a
    s = s.replace(a, b)
s = s.replace('icons/icon-', 'icons/practice-')
os.makedirs(os.path.join(root, 'practice'), exist_ok=True)
open(os.path.join(root, 'practice', 'index.html'), 'w').write(s)
print('wrote practice/index.html')
