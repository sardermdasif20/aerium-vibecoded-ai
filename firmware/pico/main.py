"""Install as main.py on a Pico/Pico 2 W already running MicroPython."""
import json
import select
import sys
import time
from machine import Pin, ADC, Timer

button = Pin(14, Pin.IN, Pin.PULL_UP)
indicator = Pin(15, Pin.OUT, value=0)
pot = None  # Set ADC(26) when a 3.3 V potentiometer is fitted.
poll = select.poll()
poll.register(sys.stdin, select.POLLIN)
off_timer = Timer(-1)
seq = ack = last_pulse = 0
line = ""
oversize = False
previous = time.ticks_ms()

def off(_):
    indicator.value(0)

def command(text):
    global ack, last_pulse
    parts = text.split()
    try:
        if len(parts) == 2 and parts[0] == "!S":
            next_id = int(parts[1])
            off_timer.deinit()
            off(None)
            ack = next_id
        elif len(parts) == 3 and parts[0] == "!P":
            next_id, ms = int(parts[1]), int(parts[2])
            if last_pulse < next_id <= 0xFFFFFFFF and 25 <= ms <= 1000:
                off_timer.init(mode=Timer.ONE_SHOT, period=ms, callback=off)
                indicator.value(1)
                ack = last_pulse = next_id
    except (ValueError, OverflowError):
        return

try:
    while True:
        for i in range(64):
            if not poll.poll(0):
                break
            c = sys.stdin.read(1)
            if c == '\n':
                if not oversize:
                    command(line)
                line, oversize = "", False
            elif c != '\r':
                if len(line) < 60:
                    line += c
                else:
                    oversize = True
        now = time.ticks_ms()
        if time.ticks_diff(now, previous) >= 200:
            previous = now
            seq += 1
            readings = {"button": 1 - button.value(), "indicator": indicator.value()}
            if pot:
                readings["analog"] = round(pot.read_u16() * 100 / 65535, 2)
            packet = {"frame": str(seq), "firmware": "pico-1.0", "readings": readings}
            if ack:
                packet["ack"] = ack
            print(json.dumps(packet))
        time.sleep_ms(1)
finally:
    off_timer.deinit()
    off(None)
