import type {
  AiDetection,
  DataSource,
  RobotTelemetry,
  SensorReading,
  SensorSlot,
  TelemetryPoint,
} from "@workspace/api-zod";
import type {
  NormalizedDetectionEvent,
  NormalizedRobotPosition,
  NormalizedSensorSample,
  NormalizedTelemetryEvent,
} from "./adapters/contracts";
import { db, telemetryEventsTable } from "@workspace/db";
import { desc } from "drizzle-orm";
import { isValidCoordinates } from "./geo";

interface StoredSensor {
  deviceId: string;
  sample: NormalizedSensorSample;
  observedAt: Date;
}

interface StoredRobot {
  deviceId: string;
  robot: NormalizedRobotPosition;
  observedAt: Date;
}

interface StoredDetection {
  detection: NormalizedDetectionEvent;
  deviceId: string;
  observedAt: Date;
}

const MAX_HISTORY = 2_000;
const sensors = new Map<string, StoredSensor>();
const robots = new Map<string, StoredRobot>();
const detections: StoredDetection[] = [];
const history: NormalizedTelemetryEvent[] = [];
let hydrated = false;
let hydration: Promise<void> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

function validOptionalCoordinates(
  latitude: unknown,
  longitude: unknown,
): latitude is number | null {
  if (latitude === null && longitude === null) return true;
  return typeof latitude === "number"
    && typeof longitude === "number"
    && isValidCoordinates(latitude, longitude);
}

function parseSensor(input: unknown): NormalizedSensorSample | null {
  if (!isRecord(input)) return null;
  const { id, kind, unit, value, latitude, longitude } = input;
  const kinds = ["water-level", "rainfall", "temperature", "humidity"];
  if (
    typeof id !== "string"
    || !id.trim()
    || typeof kind !== "string"
    || !kinds.includes(kind)
    || typeof unit !== "string"
    || !unit.trim()
    || typeof value !== "number"
    || !Number.isFinite(value)
    || !validOptionalCoordinates(latitude, longitude)
  ) {
    return null;
  }
  if (
    ((kind === "water-level" || kind === "rainfall") && value < 0)
    || (kind === "humidity" && (value < 0 || value > 100))
    || (kind === "temperature" && (value < -80 || value > 100))
  ) {
    return null;
  }
  return {
    id,
    kind: kind as NormalizedSensorSample["kind"],
    unit,
    value,
    latitude: latitude as number | null,
    longitude: longitude as number | null,
  };
}

function parseRobot(input: unknown): NormalizedRobotPosition | null {
  if (input === null) return null;
  if (!isRecord(input)) return null;
  const { id, name, status, batteryPercent, speedMps, headingDeg, latitude, longitude } = input;
  if (
    typeof id !== "string"
    || !id.trim()
    || typeof name !== "string"
    || !name.trim()
    || (status !== undefined && status !== "active" && status !== "standby")
    || !isFiniteOrNull(batteryPercent)
    || !isFiniteOrNull(speedMps)
    || !isFiniteOrNull(headingDeg)
    || typeof latitude !== "number"
    || typeof longitude !== "number"
    || !isValidCoordinates(latitude, longitude)
    || (batteryPercent !== null && (batteryPercent < 0 || batteryPercent > 100))
    || (speedMps !== null && speedMps < 0)
    || (headingDeg !== null && (headingDeg < 0 || headingDeg > 360))
  ) {
    return null;
  }
  return {
    id,
    name,
    status: status as NormalizedRobotPosition["status"],
    batteryPercent,
    speedMps,
    headingDeg,
    latitude,
    longitude,
  };
}

function parseDetection(input: unknown): NormalizedDetectionEvent | null {
  if (!isRecord(input)) return null;
  const { id, kind, label, confidence, latitude, longitude, detectedAt } = input;
  const date = detectedAt instanceof Date
    ? detectedAt
    : typeof detectedAt === "string"
      ? new Date(detectedAt)
      : null;
  if (
    typeof id !== "string"
    || !id.trim()
    || (kind !== "person" && kind !== "suspicious-object")
    || typeof label !== "string"
    || !label.trim()
    || typeof confidence !== "number"
    || !Number.isFinite(confidence)
    || confidence < 0
    || confidence > 1
    || typeof latitude !== "number"
    || typeof longitude !== "number"
    || !isValidCoordinates(latitude, longitude)
    || !date
    || !Number.isFinite(date.getTime())
  ) {
    return null;
  }
  return {
    id,
    kind,
    label,
    confidence,
    latitude,
    longitude,
    detectedAt: date,
  };
}

export function parseNormalizedTelemetryEvent(input: unknown): NormalizedTelemetryEvent | null {
  if (!isRecord(input)) return null;
  const observedAt = input.observedAt instanceof Date
    ? input.observedAt
    : typeof input.observedAt === "string"
      ? new Date(input.observedAt)
      : null;
  const source = input.source === undefined ? "real_hardware" : input.source;
  if (
    typeof input.deviceId !== "string"
    || !input.deviceId.trim()
    || input.deviceId.length > 128
    || !observedAt
    || !Number.isFinite(observedAt.getTime())
    || (source !== "simulation" && source !== "real_hardware")
    || !Array.isArray(input.sensors)
    || !Array.isArray(input.detections)
    || !("robot" in input)
  ) {
    return null;
  }
  const parsedSensors = input.sensors.map(parseSensor);
  const parsedDetections = input.detections.map(parseDetection);
  const robot = parseRobot(input.robot);
  if (
    parsedSensors.some((sensor) => sensor === null)
    || parsedDetections.some((detection) => detection === null)
    || (input.robot !== null && !robot)
  ) {
    return null;
  }
  const sensorIds = parsedSensors.map((sensor) => sensor!.id);
  const detectionIds = parsedDetections.map((detection) => detection!.id);
  if (
    new Set(sensorIds).size !== sensorIds.length
    || new Set(detectionIds).size !== detectionIds.length
  ) {
    return null;
  }
  return {
    deviceId: input.deviceId,
    observedAt,
    source,
    sensors: parsedSensors as NormalizedSensorSample[],
    robot,
    detections: parsedDetections as NormalizedDetectionEvent[],
  };
}

export async function ingestTelemetry(input: unknown): Promise<void> {
  const event = parseNormalizedTelemetryEvent(input);
  if (!event) {
    throw new Error("Incoming telemetry payload is invalid.");
  }
  await db.insert(telemetryEventsTable).values({
    deviceId: event.deviceId,
    observedAt: event.observedAt,
    payload: JSON.parse(JSON.stringify(event)) as Record<string, unknown>,
  });
  storeEvent(event);
}

function storeEvent(event: NormalizedTelemetryEvent): void {
  // Simulation-source ingestion is persisted for auditing, but it must never
  // be exposed through endpoints that represent live hardware telemetry.
  if (event.source === "simulation") return;

  for (const sample of event.sensors) {
    sensors.set(sample.id, {
      deviceId: event.deviceId,
      sample,
      observedAt: event.observedAt,
    });
  }
  if (event.robot) {
    robots.set(event.robot.id, {
      deviceId: event.deviceId,
      robot: event.robot,
      observedAt: event.observedAt,
    });
  }
  for (const detection of event.detections) {
    detections.push({
      detection,
      deviceId: event.deviceId,
      observedAt: event.observedAt,
    });
  }
  history.push(event);
  if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY);
  if (detections.length > MAX_HISTORY) {
    detections.splice(0, detections.length - MAX_HISTORY);
  }
}

export async function hydrateLiveTelemetry(): Promise<void> {
  if (hydrated) return;
  if (hydration) return hydration;
  hydration = (async () => {
    const rows = await db
      .select()
      .from(telemetryEventsTable)
      .orderBy(desc(telemetryEventsTable.observedAt))
      .limit(MAX_HISTORY);
    for (const row of rows.reverse()) {
      const event = parseNormalizedTelemetryEvent(row.payload);
      if (!event) {
        throw new Error(`Persisted telemetry event ${row.id} failed validation.`);
      }
      storeEvent(event);
    }
    hydrated = true;
  })();
  try {
    await hydration;
  } finally {
    hydration = null;
  }
}

const DISCONNECTED_AFTER_MS = 5 * 60_000;
const STALE_AFTER_MS = 60_000;

function sampleMetadata(
  observedAt: Date | null,
  now: Date,
): { source: DataSource; updatedAt: Date | null; stale: boolean; connection: "connected" | "disconnected" } {
  const age = observedAt ? now.getTime() - observedAt.getTime() : Infinity;
  return {
    source: "live",
    updatedAt: observedAt,
    stale: age > STALE_AFTER_MS && age <= DISCONNECTED_AFTER_MS,
    connection: age <= DISCONNECTED_AFTER_MS ? "connected" : "disconnected",
  };
}

export function getLiveSensors(
  slots: SensorSlot[],
  now = new Date(),
): SensorReading[] {
  return slots.map((slot) => {
    const stored = sensors.get(slot.id);
    const meta = sampleMetadata(stored?.observedAt ?? null, now);
    const value = slot.enabled ? stored?.sample.value ?? null : null;
    const status: SensorReading["status"] = !slot.enabled
      ? "disabled"
      : value === null || meta.connection === "disconnected"
        ? "disconnected"
        : meta.stale
          ? "stale"
          : value >= slot.criticalThreshold
            ? "critical"
            : value >= slot.warningThreshold
              ? "warning"
              : "normal";
    const location = stored?.sample;
    return {
      id: slot.id,
      name: slot.name,
      kind: slot.kind,
      unit: slot.unit,
      value,
      status,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      metadata: meta,
    };
  });
}

export function getLiveRobots(now = new Date()): RobotTelemetry[] {
  return [...robots.values()]
    .map((entry) => {
      const meta = sampleMetadata(entry.observedAt, now);
      return {
        id: entry.robot.id,
        name: entry.robot.name,
        status: meta.connection === "disconnected"
          ? "disconnected"
          : meta.stale
            ? "offline"
            : entry.robot.status ?? "active",
        batteryPercent: entry.robot.batteryPercent,
        speedMps: entry.robot.speedMps,
        headingDeg: entry.robot.headingDeg,
        latitude: entry.robot.latitude,
        longitude: entry.robot.longitude,
        lastSeen: entry.observedAt,
        metadata: meta,
      };
    });
}

export function getLiveDetections(now = new Date()): AiDetection[] {
  return detections.map((entry) => ({
      ...entry.detection,
      metadata: {
        source: "live",
        updatedAt: entry.observedAt,
        stale: false,
        connection: "connected",
      },
    }));
}

export function getLiveTelemetry(
  rangeMs: number,
  now = new Date(),
): TelemetryPoint[] {
  const cutoff = now.getTime() - rangeMs;
  return history
    .filter((event) => event.observedAt.getTime() >= cutoff && event.observedAt.getTime() <= now.getTime())
    .map((event) => {
      const byKind = new Map(event.sensors.map((sample) => [sample.kind, sample.value]));
      return {
        timestamp: event.observedAt,
        waterLevelCm: byKind.get("water-level") ?? null,
        rainfallMm: byKind.get("rainfall") ?? null,
        temperatureC: byKind.get("temperature") ?? null,
        source: "live",
      };
    });
}

export function liveDeviceCount(now = new Date()): number {
  return new Set(
    [...sensors.values(), ...robots.values()]
      .filter((entry) => now.getTime() - entry.observedAt.getTime() <= DISCONNECTED_AFTER_MS)
      .map((entry) => entry.deviceId),
  ).size;
}

export function liveRiskLevel(
  readings: SensorReading[],
  thresholds: { waterLevelCm: number; rainfallMmPerHour: number; windSpeedKph: number },
): { level: "low" | "moderate" | "high" | "critical" | "unavailable"; score: number | null; factors: string[] } {
  const fresh = readings.filter(
    (reading) => reading.status !== "stale" && reading.status !== "disconnected" && reading.status !== "disabled",
  );
  const water = fresh.find((reading) => reading.kind === "water-level")?.value ?? null;
  const rainfall = fresh.find((reading) => reading.kind === "rainfall")?.value ?? null;
  const available = [water, rainfall].filter((value): value is number => value !== null);
  if (available.length === 0) {
    return { level: "unavailable", score: null, factors: [] };
  }
  const waterRatio = water === null ? null : Math.min(water / thresholds.waterLevelCm, 1);
  const rainRatio = rainfall === null ? null : Math.min(rainfall / thresholds.rainfallMmPerHour, 1);
  const score = Math.round(
    ((waterRatio ?? 0) * (rainRatio === null ? 1 : 0.65)
      + (rainRatio ?? 0) * (waterRatio === null ? 1 : 0.35)) * 100,
  );
  return {
    level: score >= 90 ? "critical" : score >= 70 ? "high" : score >= 40 ? "moderate" : "low",
    score,
    factors: [
      water === null ? "Water-level sensor unavailable." : `Live water level: ${water} cm (threshold ${thresholds.waterLevelCm} cm).`,
      rainfall === null ? "Rainfall sensor unavailable." : `Live rainfall: ${rainfall} mm/h (threshold ${thresholds.rainfallMmPerHour} mm/h).`,
      "Assessment uses only received live readings.",
    ],
  };
}

export function getLatestLiveSampleTime(): Date | null {
  const dates = [
    ...[...sensors.values()].map((entry) => entry.observedAt),
    ...[...robots.values()].map((entry) => entry.observedAt),
  ];
  return dates.length
    ? new Date(Math.max(...dates.map((date) => date.getTime())))
    : null;
}
