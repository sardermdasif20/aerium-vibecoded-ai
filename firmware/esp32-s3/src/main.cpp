#include <Arduino.h>
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

// External current-limited indicator only. USB transports newline-delimited frames.
constexpr uint8_t LED_PIN = 4, BUTTON_PIN = 5, ENC_A = 6, ENC_B = 7, ADC_PIN = 1;
constexpr uint32_t FRAME_MS = 150;
static bool physicalStop, lit, pressed, sawPress;
static uint32_t ledStart, ledDuration, lastFrame, rawSince, holdSince, ackId, lastPulseId, seq, sessionId;
static int32_t count;
static int8_t quadrature;
static uint8_t encoderBefore;
static bool previousRaw;
static char buf[64];
static size_t used;
static bool overflow;

void output(bool enabled) {
    lit = enabled && !physicalStop;
    digitalWrite(LED_PIN, lit ? HIGH : LOW);
}

void receiveLine(const char *line) {
    unsigned long id, ms;
    char extra;
    if (sscanf(line, "!S %lu %c", &id, &extra) == 1) {
        output(false);
        ackId = id;
    } else if (sscanf(line, "!P %lu %lu %c", &id, &ms, &extra) == 2 &&
               id > lastPulseId && ms >= 25 && ms <= 1000 && !physicalStop) {
        ledDuration = ms;
        ledStart = millis();
        output(true);
        lastPulseId = id;
        ackId = id;
    }
}

void pollCommands() {
    // Limit parser work on each iteration so the LED deadline remains responsive.
    for (int n = 0; n < 128 && Serial.available(); ++n) {
        const int c = Serial.read();
        if (c == '\n') {
            buf[used] = '\0';
            if (!overflow) receiveLine(buf);
            overflow = false;
            used = 0;
        } else if (c != '\r') {
            if (used < sizeof(buf)-1) buf[used++] = static_cast<char>(c);
            else overflow = true;
        }
    }
}

void sampleInputs(uint32_t now) {
    const bool raw = digitalRead(BUTTON_PIN) == LOW;
    if (raw != previousRaw) { rawSince = now; previousRaw = raw; }
    if (now - rawSince >= 25 && raw != pressed) {
        pressed = raw;
        if (pressed) { sawPress = true; holdSince = now; }
    }
    if (pressed && now - holdSince >= 3000) {
        physicalStop = true; // Reset the board to clear the local output interlock.
        output(false);
    }
    static const int8_t transition[] = {0,-1,1,0,1,0,0,-1,-1,0,0,1,0,1,-1,0};
    uint8_t next = (digitalRead(ENC_A) << 1) | digitalRead(ENC_B);
    quadrature += transition[(encoderBefore << 2) | next];
    encoderBefore = next;
    if (abs(quadrature) >= 4) {
        if (count > -1999999999 && count < 1999999999) count += quadrature > 0 ? 1 : -1;
        quadrature = 0;
    }
}

void setup() {
    pinMode(LED_PIN, OUTPUT); output(false);
    pinMode(BUTTON_PIN, INPUT_PULLUP); pinMode(ENC_A, INPUT_PULLUP); pinMode(ENC_B, INPUT_PULLUP);
    encoderBefore = (digitalRead(ENC_A) << 1) | digitalRead(ENC_B);
    Serial.begin(115200);
    Serial.setTxTimeoutMs(0);
    sessionId = esp_random();
}

void sendFrame(uint32_t now) {
    char frame[256];
    int size = snprintf(frame, sizeof(frame),
                        "{\"frame\":\"%08" PRIx32 "-%" PRIu32 "\",\"firmware\":\"s3-1.1\",\"readings\":{\"uptime\":%" PRIu32 ",\"button\":%d,\"encoder\":%" PRId32 ",\"indicator\":%d,\"output_interlock\":%d",
                        sessionId, ++seq, now/1000, pressed || sawPress, count, lit, physicalStop);
#if AERIUM_USE_ADC
    const float fraction = analogRead(ADC_PIN)/4095.0f;
    size += snprintf(frame + size, sizeof(frame) - size, ",\"analog\":%.2f,\"joystick\":%.3f", fraction * 100, fraction * 2 - 1);
#endif
    if (ackId) size += snprintf(frame + size, sizeof(frame) - size, "},\"ack\":%" PRIu32 "}\n", ackId);
    else size += snprintf(frame + size, sizeof(frame) - size, "}}\n");
    if (Serial.availableForWrite() >= size && Serial.write(frame, size) == static_cast<size_t>(size)) {
        sawPress = false;
    }
}

void loop() {
    const uint32_t now = millis();
    if (lit && now - ledStart >= ledDuration) output(false);
    sampleInputs(now);
    pollCommands();
    if (now - lastFrame >= FRAME_MS && Serial) {
        lastFrame = now;
        sendFrame(now);
    }
    delay(1);
}
