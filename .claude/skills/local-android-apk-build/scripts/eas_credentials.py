"""Baixa a keystore Android do EAS (perfil preview) para <projeto>/credentials.json
e <projeto>/credentials/android/keystore.jks, dirigindo o menu interativo do
`eas credentials` (que não tem modo não interativo para download).

Uso (no WSL): python3 eas_credentials.py /mnt/c/pd

- Nunca imprime senhas: toda linha com "password"/"secret" é descartada antes de
  ir para a saída, e o chamador ainda filtra a saída de novo.
- O eas-cli roda no node.exe do Windows (ConPTY): ele pergunta a posição do
  cursor com ESC[6n e trava se ninguém responder, por isso respondemos ESC[1;1R.
"""
import os
import re
import sys
import time

import pexpect

NODE = "/mnt/c/Program Files/nodejs/node.exe"
# Caminho Windows do eas-cli; o env.sh da skill define EAS_CLI_RUN
EAS = os.environ.get("EAS_CLI_RUN")
if not EAS:
    sys.exit("defina EAS_CLI_RUN (rode via sign_apk.sh, que carrega scripts/env.sh)")
PROJECT = sys.argv[1] if len(sys.argv) > 1 else "/mnt/c/pd"

p = pexpect.spawn(NODE, [EAS, "credentials", "-p", "android"], cwd=PROJECT,
                  encoding="utf-8", timeout=40, dimensions=(60, 200))
ANSI = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07")
SECRET = re.compile(r"assword|secret|senha", re.I)


def pump(idle=3, maxwait=60, until=r"Return to submit"):
    buf = ""
    last = start = time.time()
    while time.time() - start < maxwait:
        try:
            c = p.read_nonblocking(8192, timeout=0.5)
            buf += c
            last = time.time()
            if "\x1b[6n" in c:
                p.send("\x1b[1;1R")
        except pexpect.TIMEOUT:
            if buf and time.time() - last > idle and (until is None or re.search(until, ANSI.sub("", buf))):
                break
        except pexpect.EOF:
            break
    return ANSI.sub("", buf)


def show(t):
    print("\n".join(l for l in t.splitlines() if l.strip() and not SECRET.search(l))[-1500:])
    print("=====")


def choose(text, pattern):
    seg = text[text.rfind("?"):]
    opts = [l for l in seg.splitlines() if re.match(r"^\s*(>|❯)?\s{1,4}\S", l) and not l.startswith("?")]
    opts = [l for l in opts if not re.search(r"Use arrow|Return to submit", l)]
    cur = next(i for i, l in enumerate(opts) if re.match(r"^\s*(>|❯)", l))
    tgt = next(i for i, l in enumerate(opts) if re.search(pattern, l))
    for _ in range(abs(tgt - cur)):
        p.send("\x1b[B" if tgt > cur else "\x1b[A")
        time.sleep(0.15)
    p.send("\r")


try:
    t = pump(); show(t); choose(t, r"preview")
    t = pump(idle=5); show(t); choose(t, r"credentials\.json")
    t = pump(idle=5); show(t); choose(t, r"Download")
    t = pump(idle=6, maxwait=90, until=None); show(t)
finally:
    p.sendcontrol("c")
    time.sleep(1)
    p.close(force=True)
