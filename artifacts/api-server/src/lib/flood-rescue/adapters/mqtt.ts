import mqtt, { type MqttClient } from "mqtt";
import { logger } from "../../logger";
import { isValidCoordinates } from "../geo";
import type {
  NormalizedSensorSample,
  NormalizedTelemetryEvent,
  TelemetryEventSink,
} from "./contracts";

const DEFAULT_BROKER = "wss://broker.hivemq.com:8884/mqtt";
const DEFAULT_TOPIC = "taif-whad-k7m2/telemetry/robot/#";
const STALE_AFTER_MS = 30_000;
const MAX_FIELD_PATHS = 100;

type ConnectionState =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";
type RecordValue = Record<string, unknown>;

interface MqttStatusSnapshot {
  state: ConnectionState;
  broker: string;
  topic: string;
  lastMessageAt: Date | null;
  lastTelemetryAt: Date | null;
  stale: boolean;
  fieldPaths: string[];
  receivedMessages: number;
  acceptedMessages: number;
  rejectedMessages: number;
  detail: string;
}

const broker = process.env.WHAD_MQTT_URL || DEFAULT_BROKER;
const topic = process.env.WHAD_MQTT_TOPIC || DEFAULT_TOPIC;
const status: MqttStatusSnapshot = {
  state: "connecting",
  broker,
  topic,
  lastMessageAt: null,
  lastTelemetryAt: null,
  stale: false,
  fieldPaths: [],
  receivedMessages: 0,
  acceptedMessages: 0,
  rejectedMessages: 0,
  detail: "Connecting to the configured MQTT broker.",
};

let client: MqttClient | null = null;
let started = false;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(...values: unknown[]): number | null {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      const number = Number(value);
      if (Number.isFinite(number)) return number;
    }
  }
  return null;
}

function firstString(...values: unknown[]): string | null {
  return (
    values.find(
      (value): value is string =>
        typeof value === "string" && value.trim() !== "",
    ) ?? null
  );
}

function records(payload: RecordValue): RecordValue[] {
  const nested = [
    payload.measurements,
    payload.telemetry,
    payload.position,
    payload.location,
  ].filter(isRecord);
  const measurement = isRecord(payload.measurements)
    ? payload.measurements
    : {};
  const position = [
    payload.position,
    payload.location,
    measurement.position,
    measurement.location,
  ].find(isRecord);
  return [payload, ...nested, ...(position ? [position] : [])];
}

function fieldPaths(
  value: unknown,
  prefix = "",
  depth = 0,
  output: string[] = [],
): string[] {
  if (!isRecord(value) || depth > 4 || output.length >= MAX_FIELD_PATHS)
    return output;
  for (const [key, child] of Object.entries(value)) {
    if (output.length >= MAX_FIELD_PATHS) break;
    const path = prefix ? `${prefix}.${key}` : key;
    output.push(path);
    if (isRecord(child)) fieldPaths(child, path, depth + 1, output);
  }
  return output;
}

function collectSensors(
  payload: RecordValue,
  deviceId: string,
): NormalizedSensorSample[] {
  const accepted: NormalizedSensorSample[] = [];
  const rawSamples = [
    payload.sensors,
    isRecord(payload.measurements) ? payload.measurements.sensors : null,
  ].find(Array.isArray);
  if (Array.isArray(rawSamples)) {
    for (const raw of rawSamples) {
      if (!isRecord(raw)) continue;
      const value = finiteNumber(raw.value);
      if (
        value === null ||
        typeof raw.id !== "string" ||
        !["water-level", "rainfall", "temperature", "humidity"].includes(
          String(raw.kind),
        ) ||
        typeof raw.unit !== "string"
      )
        continue;
      accepted.push({
        id: raw.id,
        kind: raw.kind as NormalizedSensorSample["kind"],
        unit: raw.unit,
        value,
        latitude: null,
        longitude: null,
      });
    }
  }

  const sources = records(payload);
  const mappings = [
    {
      kind: "water-level",
      keys: ["water_level_cm", "waterLevelCm"],
      unit: "cm",
    },
    {
      kind: "rainfall",
      keys: ["rainfall_mm_h", "rainfallMmPerHour"],
      unit: "mm/h",
    },
    {
      kind: "temperature",
      keys: ["temperature_c", "temperatureC"],
      unit: "°C",
    },
    {
      kind: "humidity",
      keys: ["humidity_percent", "humidityPercent"],
      unit: "%",
    },
  ] as const;
  for (const mapping of mappings) {
    const value = finiteNumber(
      ...sources.map((source) => mapping.keys.map((key) => source[key])).flat(),
    );
    if (value === null) continue;
    accepted.push({
      id: `${deviceId}:${mapping.kind}`,
      kind: mapping.kind,
      unit: mapping.unit,
      value,
      latitude: null,
      longitude: null,
    });
  }
  return [...new Map(accepted.map((sample) => [sample.id, sample])).values()];
}

export function normalizeMqttTelemetry(
  input: unknown,
  messageTopic: string,
  receivedAt: Date,
): NormalizedTelemetryEvent | null {
  if (!isRecord(input)) return null;
  const fields = records(input);
  const identity = firstString(
    input.device_id,
    input.deviceId,
    input.robot_id,
    input.robotId,
    input.id,
  );
  const topicId = messageTopic.split("/").filter(Boolean).at(-1);
  const deviceId = identity ?? (topicId && topicId !== "#" ? topicId : null);
  if (!deviceId || deviceId === "telemetry" || deviceId === "robot")
    return null;

  const rawSource = firstString(
    input.source,
    input.data_source,
    input.dataSource,
  )?.toLowerCase();

  if (input.demo === true) {
    return null;
  }

  const eventSource =
    rawSource === "simulation" || rawSource === "simulated"
      ? "simulation"
      : rawSource === "real_hardware"
        ? "real_hardware"
        : null;

  if (!eventSource) return null;

  const lat = finiteNumber(
    ...fields.map((entry) => [entry.latitude, entry.lat]).flat(),
  );
  const lon = finiteNumber(
    ...fields.map((entry) => [entry.longitude, entry.lon, entry.lng]).flat(),
  );
  let robot: NormalizedTelemetryEvent["robot"] = null;
  if (lat !== null && lon !== null && isValidCoordinates(lat, lon)) {
    const rawStatus = firstString(
      ...fields.map((entry) => entry.robot_status),
      ...fields.map((entry) => entry.robotStatus),
      ...fields.map((entry) => entry.status),
    )?.toLowerCase();
    const status =
      rawStatus &&
      ["active", "moving", "running", "working"].includes(rawStatus)
        ? "active"
        : rawStatus &&
            ["standby", "idle", "stopped", "ready", "waiting"].includes(
              rawStatus,
            )
          ? "standby"
          : undefined;
    robot = {
      id: deviceId,
      name:
        firstString(input.name, input.robot_name, input.robotName) ?? deviceId,
      ...(status ? { status } : {}),
      batteryPercent: finiteNumber(
        ...fields
          .map((entry) => [
            entry.battery_percent,
            entry.batteryPercent,
            entry.battery_pct,
          ])
          .flat(),
      ),
      speedMps: finiteNumber(
        ...fields
          .map((entry) => [
            entry.speed_mps,
            entry.speedMps,
            entry.robot_speed_mps,
          ])
          .flat(),
      ),
      headingDeg: finiteNumber(
        ...fields
          .map((entry) => [
            entry.heading_deg,
            entry.headingDeg,
            entry.heading,
          ])
          .flat(),
      ),
      latitude: lat,
      longitude: lon,
    };
  }
  const sensors = collectSensors(input, deviceId);
  if (!robot && sensors.length === 0) return null;

  const timestamp = firstString(
    input.observed_at,
    input.observedAt,
    input.timestamp,
  );
  const parsedDate = timestamp ? new Date(timestamp) : receivedAt;
  const observedAt = Number.isFinite(parsedDate.getTime())
    ? parsedDate
    : receivedAt;
  return {
    deviceId,
    observedAt,
    source: eventSource,
    sensors,
    robot,
    detections: [],
  };
}

export function getMqttStatus(now = new Date()): MqttStatusSnapshot {
  const hasTelemetry = status.lastTelemetryAt !== null;
  const age = hasTelemetry
    ? now.getTime() - status.lastTelemetryAt!.getTime()
    : Infinity;
  return {
    ...status,
    stale: !hasTelemetry || age > STALE_AFTER_MS,
    detail: !hasTelemetry
      ? status.state === "connected"
        ? "Connected; waiting for the first valid telemetry message."
        : status.detail
      : age > STALE_AFTER_MS
        ? "No accepted telemetry has arrived for over 30 seconds."
        : "Receiving live MQTT telemetry.",
  };
}

export function startMqttTelemetry(sink: TelemetryEventSink): void {
  if (started) return;
  started = true;
  status.state = "connecting";
  status.detail = "Connecting to the configured MQTT broker.";
  client = mqtt.connect(broker, {
    clean: true,
    connectTimeout: 10_000,
    reconnectPeriod: 3_000,
    resubscribe: true,
  });

  client.on("connect", () => {
    status.state = "connected";
    status.detail = "Connected; waiting for the first valid telemetry message.";
    client?.subscribe(topic, { qos: 0 }, (error) => {
      if (error) {
        status.state = "error";
        status.detail =
          "Broker connection succeeded, but topic subscription failed.";
        logger.warn({ err: error, topic }, "MQTT topic subscription failed");
      } else {
        logger.info(
          { broker, topic },
          "MQTT telemetry subscription established",
        );
      }
    });
  });
  client.on("reconnect", () => {
    status.state = "reconnecting";
    status.detail = "MQTT connection lost; reconnecting.";
  });
  client.on("close", () => {
    if (status.state !== "reconnecting") status.state = "disconnected";
    status.detail = "MQTT connection closed; waiting to reconnect.";
  });
  client.on("error", (error) => {
    status.state = "error";
    status.detail =
      "MQTT broker connection error; automatic reconnection remains enabled.";
    logger.warn({ err: error }, "MQTT telemetry connection error");
  });
  client.on("message", (messageTopic, bytes) => {
    status.receivedMessages += 1;
    status.lastMessageAt = new Date();
    try {
      const parsed: unknown = JSON.parse(bytes.toString("utf8"));
      status.fieldPaths = fieldPaths(parsed);
      const event = normalizeMqttTelemetry(
        parsed,
        messageTopic,
        status.lastMessageAt,
      );
      if (!event) {
        status.rejectedMessages += 1;
        return;
      }
      void sink(event)
        .then(() => {
          status.acceptedMessages += 1;
          status.lastTelemetryAt = new Date();
        })
        .catch((error: unknown) => {
          status.rejectedMessages += 1;
          logger.warn(
            { err: error },
            "MQTT telemetry failed validation or persistence",
          );
        });
    } catch {
      status.rejectedMessages += 1;
      logger.warn(
        { topic: messageTopic },
        "Ignored non-JSON MQTT telemetry message",
      );
    }
  });
}

export async function stopMqttTelemetry(): Promise<void> {
  if (!client) return;
  await new Promise<void>((resolve, reject) =>
    client!.end(false, {}, (error) => {
      if (error) reject(error);
      else resolve();
    }),
  );
  client = null;
  started = false;
  status.state = "disconnected";
  status.detail = "MQTT subscriber stopped.";
}
