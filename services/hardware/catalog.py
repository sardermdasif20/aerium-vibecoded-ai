"""Pin profiles deliberately cover tested design configurations, not every header."""
BOARDS = {
    "esp32-s3": {
        "name": "ESP32-S3-DevKitC-1", "logic": 3.3, "runtime": "Arduino / PlatformIO",
        "reference": "https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/peripherals/gpio.html",
        "pins": {"GPIO4": "External LED through 1 kΩ to ground", "GPIO5": "Cast button to ground (internal pull-up)",
                 "GPIO6": "Rotary encoder A", "GPIO7": "Rotary encoder B", "GPIO1": "Joystick X / potentiometer (ADC1)",
                 "GPIO8": "I²C SDA (optional peripherals)", "GPIO9": "I²C SCL (optional peripherals)",
                 "GND": "Common ground", "3V3": "3.3 V peripheral supply; check total load"},
        "caution": "Use the printed GPIO labels. Avoid boot strap, native USB and flash/PSRAM pins. The joystick input must stay between ground and 3.3 V.",
    },
    "uno": {
        "name": "Arduino Uno Rev3 / classic Nano (ATmega328P)", "logic": 5, "runtime": "Arduino AVR",
        "reference": "https://docs.arduino.cc/hardware/uno-rev3/",
        "pins": {"D13": "Onboard indicator", "D2": "Button to ground (internal pull-up)", "A0": "Potentiometer wiper", "GND": "Common ground", "5V": "5 V logic supply"},
        "caution": "For classic 5 V ATmega328P boards only. Use level conversion with 3.3 V-only peripherals.",
    },
    "pico": {
        "name": "Raspberry Pi Pico / Pico 2 W", "logic": 3.3, "runtime": "MicroPython",
        "reference": "https://www.raspberrypi.com/documentation/microcontrollers/pico-series.html",
        "pins": {"GP15": "External LED through 1 kΩ to ground", "GP14": "Button to ground", "GP26": "ADC0 potentiometer wiper", "GND": "Common ground", "3V3(OUT)": "3.3 V supply"},
        "caution": "External LED uses GP15 so the sketch works across wireless and non-wireless variants. Pins use GP numbers.",
    },
    "adapter": {"name": "Protocol adapter", "logic": None, "runtime": "USB bridge, MQTT bridge or authenticated HTTPS",
                "reference": "", "pins": {}, "caution": "Supply a hardware-specific adapter and verify its board schematic before wiring. This profile grants no GPIO access."},
}
# Metric, unit, accepted lower/upper values. Encoder is a cumulative detent count.
METRICS = {
    "temperature": ("°C", -80, 150), "humidity": ("% RH", 0, 100),
    "light": ("lx", 0, 250000), "soil": ("%", 0, 100), "power": ("W", 0, 1e6),
    "analog": ("%", 0, 100), "button": ("", 0, 1), "encoder": ("counts", -2e9, 2e9),
    "joystick": ("", -1, 1), "uptime": ("s", 0, 1e10), "indicator": ("", 0, 1),
    "output_interlock": ("", 0, 1),
}
COMPONENTS = [
    ("Potentiometer", "Analog", "Wire a 10 kΩ pot between board logic voltage and ground, with the wiper on the listed ADC pin."),
    ("LDR", "Analog", "Use a resistor divider powered at board logic voltage. Convert to lux only after calibrating against a meter."),
    ("Push button", "Digital", "Place between the assigned pull-up input and ground. Pressing pulls the input low."),
    ("Rotary encoder", "Quadrature", "Connect a passive encoder's common terminal to ground. A and B use input pull-ups."),
    ("External LED", "Output", "Use a series resistor. The reference S3/Pico wiring uses 1 kΩ. Observe polarity."),
    ("BME280", "I²C", "Confirm the breakout's rated supply and I²C pull-up voltage. A BME280 adapter can submit temperature and humidity."),
    ("SSD1306 OLED", "I²C", "Verify panel voltage and address, usually 0x3C or 0x3D. Share SDA/SCL only when bus pull-ups are compatible."),
    ("Joystick", "Analog", "Supply the passive joystick at the MCU ADC voltage. Calibrate its center in game controls."),
    ("DHT11 / DHT22", "Single-wire", "Consult the sensor's pull-up and sample-rate requirements. The adapter reports °C and % RH."),
    ("PIR", "Digital", "Check the output level before connecting. Warm-up time depends on the module."),
    ("Moisture probe", "Analog", "Calibrate dry and wet endpoints for a soil percentage. Treat raw ADC values as analog percentages."),
    ("MPU6050", "I²C", "Match the breakout's bus voltage, verify address and calibrate at rest."),
    ("Ultrasonic sensor", "Pulse width", "Common 5 V echo outputs need level shifting before connecting to 3.3 V inputs."),
    ("RGB / addressable LED", "Lighting", "Use an appropriate supply, per-channel current limiting or a supported pixel driver, and common ground."),
    ("Servo / vibration motor", "Driver required", "Use a separately rated supply, suitable driver and protective components. Never power a motor from a GPIO pin."),
    ("Buzzer / relay module", "Driver required", "Check drive current and module input requirements. Limit relay experiments to isolated low-voltage circuits."),
    ("LCD module", "Display", "Confirm the logic voltage on its I²C backpack or parallel inputs before connecting."),
]
