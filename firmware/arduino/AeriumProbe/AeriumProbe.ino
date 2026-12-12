// Arduino Uno Rev3 / classic Nano, external button between D2 and GND.
// Session-scoped frame IDs are supplied by the USB bridge. Never attach a relay to D13.
const byte buttonPin = 2;
const bool readAnalog = false;  // Wire a 10 kΩ pot to A0 before enabling.
char commandLine[50];
byte used = 0;
bool discard = false, lit = false;
unsigned long started = 0, duration = 0, lastSample = 0, ack = 0, sequenceNumber = 0;
unsigned long lastPulse = 0;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
  pinMode(buttonPin, INPUT_PULLUP);
  Serial.begin(115200);
}

void acceptCommand() {
  unsigned long id, ms;
  char tail;
  if (sscanf(commandLine, "!S %lu %c", &id, &tail) == 1) {
    digitalWrite(LED_BUILTIN, LOW); lit = false; ack = id;
  } else if (sscanf(commandLine, "!P %lu %lu %c", &id, &ms, &tail) == 2 &&
             id > lastPulse && ms >= 25 && ms <= 1000) {
    lit = true; started = millis(); duration = ms; ack = lastPulse = id;
    digitalWrite(LED_BUILTIN, HIGH);
  }
}

void loop() {
  if (lit && millis() - started >= duration) {
    digitalWrite(LED_BUILTIN, LOW); lit = false;
  }
  for (int n = 0; n < 64 && Serial.available(); ++n) {
    const char c = Serial.read();
    if (c == '\n') {
      commandLine[used] = 0;
      if (!discard) acceptCommand();
      used = 0; discard = false;
    } else if (c != '\r') {
      if (used < sizeof(commandLine)-1) commandLine[used++] = c;
      else discard = true;
    }
  }
  if (millis() - lastSample < 200) return;
  lastSample = millis();
  Serial.print(F("{\"frame\":\"")); Serial.print(++sequenceNumber);
  Serial.print(F("\",\"firmware\":\"avr-1.0\",\"readings\":{\"uptime\":")); Serial.print(lastSample / 1000);
  Serial.print(F(",\"button\":")); Serial.print(digitalRead(buttonPin) == LOW ? 1 : 0);
  Serial.print(F(",\"indicator\":")); Serial.print(lit ? 1 : 0);
  if (readAnalog) {
    Serial.print(F(",\"analog\":")); Serial.print(analogRead(A0)*100.0/1023.0, 1);
  }
  Serial.print('}');
  if (ack) { Serial.print(F(",\"ack\":")); Serial.print(ack); }
  Serial.println('}');
}
