# Hardware workbench

Electronics Studio registers physical and simulated devices. IoT Centre groups them by room. Serial Monitor shows decoded telemetry, Serial Plotter graphs samples and exports CSV, Hardware Diagnostics shows firmware and command events, and Physical Digital Twin shows the latest reported inputs and indicator. Smart Home and Automation Studio can record threshold crossings in a device log. Circuit Lab and Robotics Centre use educational models.

## Run the simulator

1. Start AERIUM and open **Electronics Studio**. Select **Create simulator** to record a starter frame, or register a named simulator in any room.
2. Change a value in **Simulated inputs** and select **Send simulated frame**. Plots and rules use the recorded values. Each simulator is labelled throughout the workbench.
3. Select **Pulse LED** to record the indicator switching on and off in the simulator’s history. **Stop output** latches the indicator off until you select **Resume output**.
4. Open **Paws & Tides → Controls** and select **Simulated controller** for virtual Cast, Reel, Left and Right buttons. The game also supports its regular keyboard, touch and gamepad controls.

## ESP32-S3 reference controller

The reference profile targets the ESP32-S3-DevKitC-1 with native USB Serial/JTAG and an 8 MB flash layout. Check the exact module variant printed on your board before selecting a PlatformIO target. Disconnect USB while wiring. Use a small breadboard, jumper wires, one standard indicator LED, one 1 kΩ resistor, a normally open push button, a passive mechanical quadrature encoder and an optional 10 kΩ potentiometer or passive joystick. A data-capable USB cable is required.

| Board pin | Connection |
| --- | --- |
| GPIO4 | Through 1 kΩ to the LED anode. Connect its cathode to GND. |
| GPIO5 | Button to GND. The firmware enables the pull-up. |
| GPIO6 / GPIO7 | Encoder A/B. Connect the encoder’s common pin to GND. |
| GPIO1 | Optional potentiometer wiper or joystick X, between 0 V and 3.3 V. |
| 3V3 and GND | Potentiometer outer terminals or the passive joystick supply. |

Use the USB connector marked **USB** for the reference native CDC transport. For a fitted analog input, change `AERIUM_USE_ADC=0` to `AERIUM_USE_ADC=1` in `firmware/esp32-s3/platformio.ini`, or export the configured source in Firmware Studio. The shipped source keeps the analog channel disabled until it is wired. The encoder reports cumulative detent counts and joystick X reports a normalized value from −1 to 1.

Build from the repository root with PlatformIO. Upload with only the identified board connected and the indicator circuit disconnected. Replace `PORT` with the actual USB port.

```sh
pio run -d firmware/esp32-s3 -e esp32-s3-devkitc-1
pio run -d firmware/esp32-s3 -e esp32-s3-devkitc-1 -t upload --upload-port PORT
```

Hold the physical cast button for three seconds to latch the firmware’s output interlock. Reset the ESP32-S3 to clear the local interlock. The workspace’s separate **Stop output** latch persists across device restarts until **Resume output** is selected. Use the reset or power control at the bench when you need immediate physical intervention.

### Connect the USB bridge

Install the bridge dependencies in the Python environment that will run it. Close other serial tools before opening the same port.

```sh
python -m pip install -r firmware/host/requirements.lock
python firmware/host/bridge.py list
```

Register a **Physical device** in Electronics Studio and select your board profile. Copy the device ID and device token from the pairing panel. Run the bridge below and enter the token when prompted. The token can also be supplied via the private `AERIUM_DEVICE_TOKEN` environment variable. Removing the device revokes that token and deletes its local history.

```sh
python firmware/host/bridge.py --device DEVICE_ID usb PORT
```

Open Hardware Diagnostics and confirm that frames arrive and the firmware identifies itself. Test each input independently. In Paws & Tides, select the paired controller, then use **Joystick calibration** to enter its resting value and dead zone. Catch-indicator pulses require a separate in-game opt-in. The supported game inputs are button, encoder and horizontal joystick. The reference output is the single current-limited LED.

## Other boards

- **Uno Rev3 / classic Nano.** Build from `firmware/arduino` with `pio run -e uno` or `pio run -e nano`. The sketch uses the onboard D13 indicator and a button from D2 to GND. When enabled in the sketch, A0 reads a potentiometer between the board’s 5 V and GND. Choose the **Uno Rev3 / classic Nano** profile and connect the USB bridge.
- **Pico / Pico 2 W.** Install a board-specific MicroPython UF2, then save `firmware/pico/main.py` as `main.py` on the board. GP15 drives a current-limited external LED and GP14 reads a button to GND. Set `pot = ADC(26)` only after wiring the optional 3.3 V analog input. Disconnect the MicroPython IDE from USB serial, choose the **Pico / Pico 2 W** profile and start the USB bridge.
- **Other boards and sensors.** Use **Protocol adapter** to submit telemetry from a custom adapter. The pinout for each supported reference board and component guidance are in Pinout Explorer. Use the manufacturer’s board schematic and I/O voltage ratings when designing a new adapter.

## Telemetry and commands

USB uses 115200 baud and one UTF-8 JSON object per line, up to 1024 bytes including the newline. A frame needs a unique `frame` identifier and at least one known numeric reading. The USB and MQTT bridges add their own session prefix. Direct HTTPS clients should use a unique boot/session identifier of their own. Firmware can include its `firmware` string and an integer `ack` for the latest command it applied. Omitted sensors remain absent in the UI.

```json
{"frame":"boot42-17","firmware":"s3-1.1","readings":{"button":0,"encoder":3,"joystick":0.01,"indicator":0,"output_interlock":0},"ack":12}
```

| Channel | Unit and range |
| --- | --- |
| `temperature` | −80 to 150 °C |
| `humidity`, `soil`, `analog` | 0 to 100 percent |
| `light` | 0 to 250,000 lx |
| `power` | 0 to 1,000,000 W |
| `joystick` | −1 to 1 |
| `encoder` | Integer detents, −2,000,000,000 to 2,000,000,000 |
| `button`, `indicator`, `output_interlock` | 0 or 1 |
| `uptime` | 0 to 10,000,000,000 seconds |

A bridge forwards either `!P ID DURATION_MS` or `!S ID` as a newline-terminated serial command. `!S 0` is an unnumbered stop. The workspace authorizes individual indicator pulses between 25 and 1000 ms, no more than one per two seconds. A pulse requires recent telemetry with an indicator reading and expires if three seconds pass before dispatch. Firmware enforces the pulse deadline locally so an unanswered connection cannot leave a pulse active. If the device reports `output_interlock: 1`, the workspace rejects new pulses. There is no generic GPIO command. Keep the reference outputs connected only to the current-limited indicator circuits.

## MQTT, Home Assistant and HTTPS

Use a local MQTT broker such as Mosquitto with separate credentials and ACLs for the bridge and adapter. The adapter publishes telemetry to `aerium/DEVICE_ID/telemetry`. The bridge subscribes at QoS 1 and ignores retained samples. For a reference indicator profile, the bridge publishes the same `!P` or `!S` command text to `aerium/DEVICE_ID/command` at QoS 0 with retention disabled. A compatible adapter must reject repeated pulse IDs and enforce its own indicator deadline. A telemetry-only adapter has no command path. Non-loopback brokers use TLS with a trusted CA. Use `--ca-file` for a private broker CA and `AERIUM_MQTT_PASSWORD` or the secure prompt for the password.

```sh
python firmware/host/bridge.py --device DEVICE_ID mqtt BROKER_HOST --username BRIDGE_USER --ca-file BROKER_CA.pem
```

For Home Assistant, register the telemetry-only **Protocol adapter** profile and select one numeric `sensor.*` entity. The bridge reads every five seconds and checks the unit. It requires °C for `temperature`, `%` for `humidity` and `soil`, `lx` for `light`, and `W` for `power`. Provide the Home Assistant access token through its prompt or `AERIUM_HA_TOKEN`.

```sh
python firmware/host/bridge.py --device DEVICE_ID ha https://ha.example.test sensor.greenhouse_temperature temperature
```

Keep the single-owner desktop app bound to loopback. For a device or bridge on another host, start the dedicated TLS listener with a certificate whose hostname matches its address. Use the same `AERIUM_DATA_DIR` as the workspace and limit access to the intended interface. The listener serves only authenticated exchanges. Trust your CA on the bridge host before connecting.

```sh
python -m services.core.device_listener --host YOUR_LAN_IP --port 3443 --cert server.crt --key server.key
python firmware/host/bridge.py --url https://aerium.example.test:3443 --device DEVICE_ID usb PORT
```

A direct adapter can post the same JSON frame to `POST /api/hardware/link/DEVICE_ID/exchange` with `Authorization: Bearer DEVICE_TOKEN` over trusted HTTPS. Inspect `accepted`, `stop`, and optional `command` in the reply. A returned `stop: true` must take precedence over a pulse. Direct clients and the reference host bridge require no cloud service.

## Verification

`python -m unittest tests.test_hardware -v` checks registration, authentication, separate simulation inputs, deduplication, threshold crossings, pulse timing, the stop latch and the listener’s request guards. PlatformIO builds were checked for ESP32-S3-DevKitC-1, Uno and classic Nano. Bench verification requires the physical boards and wiring above. Pico flashing, external wireless devices, optional sensor breakouts and Home Assistant require their own physical or service configuration. The bundled ESP32-S3 firmware uses USB Serial/JTAG. BLE, OTA flashing, motor control, gesture casting, OLED and vibration require adapter or firmware development.
