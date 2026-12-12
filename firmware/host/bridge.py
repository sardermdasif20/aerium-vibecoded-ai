#!/usr/bin/env python3
"""Bridge a manually selected USB port or discrete MQTT topics to the gateway."""
import argparse
import getpass
import ipaddress
import json
import os
import re
import secrets
import sys
import time
from urllib import error, parse, request


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


client = request.build_opener(request.ProxyHandler({}), NoRedirect())


def loopback(host):
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host or "").is_loopback
    except ValueError:
        return False


def safe_base(raw):
    parsed = parse.urlsplit(raw)
    if not parsed.hostname or parsed.query or parsed.fragment or parsed.username or parsed.password:
        raise ValueError("A base URL with a host and no user info, query or fragment is required")
    if parsed.scheme != "https" and not (parsed.scheme == "http" and loopback(parsed.hostname)):
        raise ValueError("Use HTTPS with a trusted certificate or loopback HTTP")
    return raw.rstrip("/")


def fetch(url, token, body=None):
    data = json.dumps(body, allow_nan=False).encode() if body is not None else None
    headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
    req = request.Request(url, data=data, headers=headers)
    with client.open(req, timeout=4) as response:
        raw = response.read(65537)
        if len(raw) > 65536:
            raise ValueError("Response exceeds bridge limit")
        return json.loads(raw)


class Link:
    def __init__(self, base, uid, token):
        if not re.fullmatch(r"[a-f0-9]{16}", uid):
            raise ValueError("Invalid device ID")
        self.url = f"{safe_base(base)}/api/hardware/link/{uid}/exchange"
        self.token = token
        self.session = secrets.token_hex(6)
        self.last_frame = None

    def exchange(self, packet):
        if not isinstance(packet, dict):
            raise ValueError("Expected a JSON object")
        frame = str(packet.get("frame", ""))
        if not re.fullmatch(r"[a-zA-Z0-9._:-]{1,55}", frame):
            raise ValueError("Invalid frame")
        # Give small boards a session namespace even when they have no entropy source.
        if frame.isdecimal() and self.last_frame and self.last_frame.isdecimal() and int(frame) < int(self.last_frame):
            self.session = secrets.token_hex(6)
        self.last_frame = frame
        return fetch(self.url, self.token, {**packet, "frame": self.session + "-" + frame})


def output_instruction(reply):
    cmd = reply.get("command") or {}
    if reply.get("stop"):
        return "!S " + str(int(cmd.get("id", 0)))
    if cmd.get("action") == "pulse" and 25 <= int(cmd["duration_ms"]) <= 1000:
        return f"!P {int(cmd['id'])} {int(cmd['duration_ms'])}"
    return None


def usb(args, link):
    import serial

    with serial.Serial(args.port, 115200, timeout=0.25, write_timeout=1) as stream:
        stream.reset_input_buffer()
        line = bytearray()
        discard = False
        try:
            while True:
                raw = stream.read_until(b"\n", 1025)
                if not raw:
                    continue
                if len(line) + len(raw) > 1024:
                    discard = True
                if not discard:
                    line.extend(raw)
                if not raw.endswith(b"\n"):
                    continue
                packet = bytes(line) if not discard else None
                line.clear()
                discard = False
                if packet is None:
                    continue
                try:
                    msg = output_instruction(link.exchange(json.loads(packet)))
                except (ValueError, KeyError) as exc:
                    print("Discarded invalid frame:", type(exc).__name__, file=sys.stderr)
                    continue
                except (error.URLError, TimeoutError) as exc:
                    stream.write(b"!S 0\n")
                    print("Gateway unavailable:", getattr(exc, "code", "transport"), file=sys.stderr)
                    time.sleep(1)
                    stream.reset_input_buffer()
                    continue
                if msg:
                    stream.write(msg.encode("ascii") + b"\n")
        finally:
            try:
                stream.write(b"!S 0\n")
            except serial.SerialException:
                pass  # The device may already be physically disconnected.


def mqtt(args, link):
    import paho.mqtt.client as paho

    topic = f"aerium/{args.device}"
    broker = paho.Client(paho.CallbackAPIVersion.VERSION2)
    if not loopback(args.broker):
        broker.tls_set(ca_certs=args.ca_file)
    elif args.ca_file:
        broker.tls_set(ca_certs=args.ca_file)
    if args.username:
        broker.username_pw_set(args.username, os.getenv("AERIUM_MQTT_PASSWORD") or getpass.getpass("MQTT password: "))
    def connected(client, userdata, flags, reason, properties):
        if reason.is_failure:
            print("Broker refused connection", file=sys.stderr)
        else:
            client.subscribe(topic + "/telemetry", qos=1)

    def message(client, userdata, obj):
        if obj.retain or len(obj.payload) > 1024:
            return
        try:
            reply = link.exchange(json.loads(obj.payload))
            command = output_instruction(reply)
            if command:
                client.publish(topic + "/command", command, qos=0, retain=False)
        except (ValueError, KeyError, error.URLError, TimeoutError) as exc:
            print("Bridge exchange failed:", type(exc).__name__, file=sys.stderr)

    broker.on_connect = connected
    broker.on_message = message
    broker.connect(args.broker, args.broker_port or (1883 if loopback(args.broker) and not args.ca_file else 8883), 30)
    broker.loop_forever()


def homeassistant(args, link):
    # Read a single explicitly selected numeric entity; no HA service calls.
    if not re.fullmatch(r"sensor\.[a-z0-9_]+", args.entity):
        raise ValueError("Select one sensor.entity_id")
    base = safe_base(args.ha_url)
    token = os.getenv("AERIUM_HA_TOKEN") or getpass.getpass("Home Assistant access token: ")
    seq = 0
    units = {"temperature": "°C", "humidity": "%", "light": "lx", "power": "W", "soil": "%"}
    while True:
        try:
            state = fetch(base + "/api/states/" + args.entity, token)
            val = float(state["state"])
            unit = state.get("attributes", {}).get("unit_of_measurement")
            if unit != units[args.metric]:
                raise ValueError("Entity units do not match selected metric")
            seq += 1
            link.exchange({"frame": str(seq), "firmware": "home-assistant-readonly", "readings": {args.metric: val}})
        except (ValueError, KeyError, error.URLError, TimeoutError) as exc:
            print("Sample unavailable:", type(exc).__name__, file=sys.stderr)
        time.sleep(5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default=os.environ.get("AERIUM_URL", "http://127.0.0.1:3000"))
    parser.add_argument("--device", default=os.environ.get("AERIUM_DEVICE_ID"))
    sub = parser.add_subparsers(dest="transport", required=True)
    sub.add_parser("list", help="List visible USB serial ports")
    port = sub.add_parser("usb")
    port.add_argument("port", help="COM3, /dev/ttyACM0 or /dev/cu.usbmodem…")
    broker = sub.add_parser("mqtt")
    broker.add_argument("broker", help="Broker hostname; non-loopback hosts require TLS")
    broker.add_argument("--broker-port", type=int)
    broker.add_argument("--username")
    broker.add_argument("--ca-file")
    ha = sub.add_parser("ha")
    ha.add_argument("ha_url")
    ha.add_argument("entity")
    ha.add_argument("metric", choices=["temperature", "humidity", "light", "power", "soil"])
    args = parser.parse_args()
    if args.transport == "list":
        from serial.tools import list_ports
        for p in list_ports.comports():
            print(p.device, p.description)
        return
    if not args.device:
        parser.error("Provide --device ID before the transport")
    token = os.getenv("AERIUM_DEVICE_TOKEN") or getpass.getpass("Aerium device token: ")
    link = Link(args.url, args.device, token)
    {"usb": usb, "mqtt": mqtt, "ha": homeassistant}[args.transport](args, link)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except (ValueError, OSError, ImportError) as exc:
        sys.exit(str(exc))
