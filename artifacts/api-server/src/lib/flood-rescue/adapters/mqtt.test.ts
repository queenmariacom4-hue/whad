import assert from "node:assert/strict";
import { normalizeMqttTelemetry } from "./mqtt";

const receivedAt = new Date("2026-11-16T12:00:00.000Z");

const event = normalizeMqttTelemetry({
  device_id: "robot01",
  source: "real_hardware",
  measurements: {
    latitude: 21.2748,
    longitude: 40.4232,
    robot_status: "moving",
    water_level_cm: 42,
    temperature_c: 28.5,
  },
}, "taif-whad-k7m2/telemetry/robot/robot01", receivedAt);

assert.equal(event?.deviceId, "robot01");
assert.deepEqual(
  { latitude: event?.robot?.latitude, longitude: event?.robot?.longitude },
  { latitude: 21.2748, longitude: 40.4232 },
);
assert.equal(event?.robot?.status, "active");
assert.equal(event?.robot?.headingDeg, null);
assert.equal(event?.observedAt.toISOString(), receivedAt.toISOString());
assert.deepEqual(event?.sensors.map(({ kind, value }) => ({ kind, value })), [
  { kind: "water-level", value: 42 },
  { kind: "temperature", value: 28.5 },
]);

assert.equal(normalizeMqttTelemetry({
  device_id: "sim-robot",
  source: "simulation",
  measurements: { latitude: 21.27, longitude: 40.41 },
}, "taif-whad-k7m2/telemetry/robot/sim-robot", receivedAt), null);

assert.equal(normalizeMqttTelemetry({
  device_id: "bad-gps",
  measurements: { latitude: 999, longitude: 40.41 },
}, "taif-whad-k7m2/telemetry/robot/bad-gps", receivedAt), null);

assert.equal(normalizeMqttTelemetry("{invalid", "topic/robot01", receivedAt), null);
process.stdout.write("MQTT normalization tests passed.\n");
