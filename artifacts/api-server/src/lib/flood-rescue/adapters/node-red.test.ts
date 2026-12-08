import assert from "node:assert/strict";
import { parseNormalizedTelemetryEvent } from "../live-hub";

const simulationSample = {
  deviceId: "node-red-simulation-01",
  observedAt: "2026-11-16T12:00:00.000Z",
  source: "simulation",
  sensors: [],
  robot: null,
  detections: [],
};

const event = parseNormalizedTelemetryEvent(simulationSample);
assert.ok(event);
assert.equal(event.source, "simulation");
assert.equal(event.deviceId, simulationSample.deviceId);
assert.equal(event.observedAt.toISOString(), simulationSample.observedAt);
assert.deepEqual(event.sensors, []);
assert.equal(event.robot, null);

const hardwareEvent = parseNormalizedTelemetryEvent({
  ...simulationSample,
  source: "real_hardware",
});
assert.equal(hardwareEvent?.source, "real_hardware");

assert.equal(
  parseNormalizedTelemetryEvent({ ...simulationSample, source: "unknown" }),
  null,
);
assert.equal(
  parseNormalizedTelemetryEvent({ ...simulationSample, observedAt: "not-a-date" }),
  null,
);
assert.equal(
  parseNormalizedTelemetryEvent({ ...simulationSample, deviceId: "  " }),
  null,
);

process.stdout.write("Node-RED simulation telemetry validation test passed.\n");
