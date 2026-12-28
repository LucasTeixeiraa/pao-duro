#!/usr/bin/env python3
"""Lê e toca a tela pelo texto, sem adivinhar coordenadas.

ui.py dump            lista os elementos com texto ou clicáveis
ui.py tap <texto> [n] toca o n-ésimo elemento que contém o texto (padrão: o primeiro)
ui.py small           alvos de toque menores que 48dp
"""
import os, re, subprocess, sys
import xml.etree.ElementTree as ET

DEVICE = os.environ.get('ADB_DEVICE', 'emulator-5554')


def adb(*args):
    return subprocess.run(['adb', '-s', DEVICE, *args], capture_output=True).stdout


def nodes():
    adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
    xml = adb('exec-out', 'cat', '/sdcard/ui.xml').decode('utf8', 'replace')
    for n in ET.fromstring(xml).iter('node'):
        box = list(map(int, re.findall(r'-?\d+', n.get('bounds'))))
        yield n.get('text') or n.get('content-desc') or '', box, n.get('clickable') == 'true', n.get('class').split('.')[-1]


def main():
    cmd = sys.argv[1]
    found = list(nodes())
    if cmd == 'dump':
        for text, box, click, kind in found:
            if text or click:
                print('*' if click else ' ', box, kind, repr(text[:110]))
    elif cmd == 'small':
        density = int(re.findall(rb'\d+', adb('shell', 'wm', 'density'))[-1]) / 160
        for text, box, click, _ in found:
            w, h = (box[2] - box[0]) / density, (box[3] - box[1]) / density
            if click and (w < 47.5 or h < 47.5):
                print(f'{w:.0f}x{h:.0f}dp', repr(text[:80]), box)
    elif cmd == 'tap':
        query, index = sys.argv[2].lower(), int(sys.argv[3]) if len(sys.argv) > 3 else 0
        hits = [f for f in found if query in f[0].lower()]
        if len(hits) <= index:
            sys.exit(f'não achei: {query} (há {len(hits)})')
        text, box, *_ = hits[index]
        x, y = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
        adb('shell', 'input', 'tap', str(x), str(y))
        print('toque em', repr(text[:60]), x, y)


main()
