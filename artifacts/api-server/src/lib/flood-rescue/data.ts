import {
  type Alert,
  type AiDetection,
  type CameraDevice,
  type DashboardOverview,
  type DataSource,
  type FloodRiskAssessment,
  type RobotTelemetry,
  type RescueOperation,
  type RiskThresholds,
  type SensorReading,
  type SensorSlot,
  type SimulationControlInputAction,
  type SimulationState,
  type SourceMetadata,
  type TelemetryResponse,
} from "@workspace/api-zod";
import { TAIF_CENTER } from "./geo";
import {
  getLatestLiveSampleTime,
  getLiveDetections,
  getLiveRobots,
  getLiveSensors,
  getLiveTelemetry,
  liveDeviceCount,
  liveRiskLevel,
} from "./live-hub";

const simulationState: SimulationState = {
  running: true,
  speed: 1,
  tick: 0,
  source: "simulation",
};

export function getSimulationState(): SimulationState {
  return { ...simulationState };
}

export function controlSimulation(
  action: SimulationControlInputAction,
): SimulationState {
  switch (action) {
    case "pause":
      simulationState.running = false;
      break;
    case "resume":
      simulationState.running = true;
      break;
    case "step":
      simulationState.tick += 1;
      break;
    case "reset":
      simulationState.running = true;
      simulationState.speed = 1;
      simulationState.tick = 0;
      break;
    case "speed-up":
      simulationState.speed = Math.min(8, simulationState.speed + 1);
      break;
    case "slow-down":
      simulationState.speed = Math.max(1, simulationState.speed - 1);
      break;
  }
  return getSimulationState();
}

function metadata(source: DataSource, updatedAt: Date | null): SourceMetadata {
  return {
    source,
    updatedAt,
    stale: false,
    connection: source === "simulation" ? "connected" : "disconnected",
  };
}

const sensorPositions = [
  { latitude: 21.2703, longitude: 40.4158 },
  { latitude: 21.2758, longitude: 40.4214 },
  { latitude: 21.2632, longitude: 40.4067 },
  { latitude: 21.2821, longitude: 40.3994 },
];

function simulatedValue(kind: SensorSlot["kind"], tick: number): number {
  switch (kind) {
    case "water-level":
      return Number((84 + (tick % 9) * 1.7).toFixed(1));
    case "rainfall":
      return Number((12.4 + (tick % 7) * 1.2).toFixed(1));
    case "temperature":
      return Number((27.8 + (tick % 5) * 0.3).toFixed(1));
    case "humidity":
      return Number((64 + (tick % 8) * 1.5).toFixed(1));
  }
}

function sensorStatus(slot: SensorSlot, value: number): SensorReading["status"] {
  if (!slot.enabled) return "disabled";
  if (value >= slot.criticalThreshold) return "critical";
  if (value >= slot.warningThreshold) return "warning";
  return "normal";
}

export function getSensors(
  source: "simulation" | "live",
  slots: SensorSlot[],
  now = new Date(),
): SensorReading[] {
  if (source === "live") return getLiveSensors(slots, now);
  return slots.map((slot, index) => {
    const value = slot.enabled
      ? simulatedValue(slot.kind, simulationState.tick)
      : null;
    const location = sensorPositions[index];
    return {
      id: slot.id,
      name: slot.name,
      kind: slot.kind,
      unit: slot.unit,
      value,
      status: slot.enabled
        ? value === null
          ? "disconnected"
          : sensorStatus(slot, value)
        : "disabled",
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      metadata: metadata(source, value === null ? null : now),
    };
  });
}

const demoRobots = [
  {
    id: "rescue-rover-01",
    name: "Rescue Rover 01",
    status: "active" as const,
    batteryPercent: 86,
    speedMps: 1.4,
    headingDeg: 48,
    latitude: 21.2748,
    longitude: 40.4232,
  },
  {
    id: "amphibious-unit-02",
    name: "Amphibious Unit 02",
    status: "standby" as const,
    batteryPercent: 72,
    speedMps: 0,
    headingDeg: 180,
    latitude: 21.2608,
    longitude: 40.4092,
  },
];

export function getRobots(source: "simulation" | "live", now = new Date()): RobotTelemetry[] {
  if (source === "live") return getLiveRobots(now);
  return demoRobots.map((robot) => ({
    ...robot,
    lastSeen: now,
    metadata: metadata(source, now),
  }));
}

export function getFloodRisk(
  source: "simulation" | "live",
  now = new Date(),
  liveConfig?: { sensorSlots: SensorSlot[]; thresholds: RiskThresholds },
): FloodRiskAssessment {
  if (source === "live") {
    const settings = liveConfig ?? {
      sensorSlots: [],
      thresholds: { waterLevelCm: 100, rainfallMmPerHour: 25, windSpeedKph: 55 },
    };
    const liveSensors = getLiveSensors(settings.sensorSlots, now);
    const risk = liveRiskLevel(liveSensors, settings.thresholds);
    const updatedAt = getLatestLiveSampleTime();
    const connected = liveDeviceCount(now) > 0;
    return {
      level: risk.level,
      score: risk.score,
      summary: risk.level === "unavailable"
        ? "Risk assessment unavailable: no live water-level or rainfall data has been received."
        : "Assessment calculated only from received live sensor data and the configured warning thresholds.",
      factors: risk.factors,
      metadata: {
        source,
        updatedAt,
        stale: updatedAt !== null && now.getTime() - updatedAt.getTime() > 60_000,
        connection: connected ? "connected" : "disconnected",
      },
    };
  }
  const water = simulatedValue("water-level", simulationState.tick);
  const rainfall = simulatedValue("rainfall", simulationState.tick);
  const score = Math.min(100, Math.round(water * 0.55 + rainfall * 1.1));
  const level = score >= 85 ? "critical" : score >= 65 ? "high" : score >= 40 ? "moderate" : "low";
  return {
    level,
    score,
    summary: `Demonstration assessment based on simulated water level (${water} cm) and rainfall (${rainfall} mm/h).`,
    factors: [
      `Simulated water level: ${water} cm`,
      `Simulated rainfall: ${rainfall} mm/h`,
      "No live hardware readings are included in this assessment.",
    ],
    metadata: metadata(source, now),
  };
}

export function getDetections(source: "simulation" | "live", now = new Date()): AiDetection[] {
  if (source === "live") return getLiveDetections(now);
  return [
    {
      id: "sim-person-001",
      kind: "person",
      label: "Person detected",
      confidence: 0.94,
      latitude: 21.2781,
      longitude: 40.4286,
      detectedAt: now,
      metadata: metadata(source, now),
    },
    {
      id: "sim-object-002",
      kind: "suspicious-object",
      label: "Suspicious object",
      confidence: 0.81,
      latitude: 21.2664,
      longitude: 40.3981,
      detectedAt: new Date(now.getTime() - 5 * 60_000),
      metadata: metadata(source, now),
    },
  ];
}

export function getCameras(source: "simulation" | "live"): CameraDevice[] {
  if (source === "live") return [];
  return [
    {
      id: "sim-camera-north",
      name: "North channel camera",
      status: "simulation" as const,
      streamUrl: null,
      lastFrameAt: null,
      source,
    },
    {
      id: "sim-camera-east",
      name: "East response camera",
      status: "simulation" as const,
      streamUrl: null,
      lastFrameAt: null,
      source,
    },
  ];
}

const simulationOperationStatuses = new Map<string, RescueOperation["status"]>();

export function updateRescueOperation(
  id: string,
  action: "dispatch" | "complete",
): RescueOperation | null {
  const current = getRescueOperations("simulation").find((operation) => operation.id === id);
  if (!current) return null;
  if (action === "dispatch" && current.status !== "staged") return null;
  if (action === "complete" && current.status !== "active") return null;
  simulationOperationStatuses.set(id, action === "dispatch" ? "active" : "complete");
  return getRescueOperations("simulation").find((operation) => operation.id === id) ?? null;
}

export function getRescueOperations(source: "simulation" | "live"): RescueOperation[] {
  if (source === "live") return [];
  return [
    {
      id: "sim-operation-01",
      title: "North channel assessment",
      status: "active",
      team: "Rescue Rover 01",
      description: "Demonstration operation: assess the channel marker and report water level.",
      latitude: 21.2748,
      longitude: 40.4232,
      source,
    },
    {
      id: "sim-operation-02",
      title: "Standby rescue staging",
      status: "staged",
      team: "Amphibious Unit 02",
      description: "Demonstration operation: unit is staged and awaiting dispatch.",
      latitude: 21.2608,
      longitude: 40.4092,
      source,
    },
  ].map((operation) => ({
    ...operation,
    status: (simulationOperationStatuses.get(operation.id) ?? operation.status) as RescueOperation["status"],
  }));
}

const demoAlertSeeds = [
  {
    id: "sim-alert-water-level",
    title: "Water level approaching warning threshold",
    description: "The simulated channel reading is near the configured warning limit.",
    severity: "warning" as const,
    minutesAgo: 4,
    latitude: 21.2703,
    longitude: 40.4158,
  },
  {
    id: "sim-alert-person",
    title: "Person detected in monitoring zone",
    description: "A simulated AI detection marker is available for rescue review.",
    severity: "critical" as const,
    minutesAgo: 12,
    latitude: 21.2781,
    longitude: 40.4286,
  },
  {
    id: "sim-alert-robot",
    title: "Rescue unit ready",
    description: "Amphibious Unit 02 is in standby in the simulation.",
    severity: "info" as const,
    minutesAgo: 25,
    latitude: 21.2608,
    longitude: 40.4092,
  },
];

export function getAlerts(
  source: "simulation" | "live",
  acknowledgedIds: Set<string>,
  now = new Date(),
): Alert[] {
  if (source === "live") return [];
  return demoAlertSeeds.map((seed) => ({
    id: seed.id,
    title: seed.title,
    description: seed.description,
    severity: seed.severity,
    createdAt: new Date(now.getTime() - seed.minutesAgo * 60_000),
    acknowledged: acknowledgedIds.has(seed.id),
    latitude: seed.latitude,
    longitude: seed.longitude,
    source,
  }));
}

export function getDashboard(
  source: "simulation" | "live",
  acknowledgedIds: Set<string>,
  liveConfig?: { sensorSlots: SensorSlot[]; thresholds: RiskThresholds },
  now = new Date(),
): DashboardOverview {
  if (source === "live") {
    const robots = getLiveRobots(now);
    const risk = getFloodRisk(source, now, liveConfig);
    return {
      source,
      updatedAt: getLatestLiveSampleTime(),
      connectedDevices: liveDeviceCount(now),
      activeAlerts: 0,
      operationalRobots: robots.filter((robot) => robot.status === "active").length,
      floodRisk: risk.level,
    };
  }
  const alerts = getAlerts(source, acknowledgedIds, now);
  const risk = getFloodRisk(source, now);
  return {
    source,
    updatedAt: now,
    connectedDevices: 6,
    activeAlerts: alerts.filter((alert) => !alert.acknowledged).length,
    operationalRobots: demoRobots.filter((robot) => robot.status === "active").length,
    floodRisk: risk.level,
  };
}

const rangeMs = {
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
} as const;

const rangeCount = {
  "1h": 12,
  "6h": 36,
  "24h": 48,
  "7d": 56,
} as const;

export function getTelemetry(
  source: "simulation" | "live",
  range: keyof typeof rangeMs,
  now = new Date(),
): TelemetryResponse {
  if (source === "live") {
    return {
      source,
      range,
      points: getLiveTelemetry(rangeMs[range], now).sort(
        (a, b) => a.timestamp.getTime() - b.timestamp.getTime(),
      ),
    };
  }
  const count = rangeCount[range];
  const interval = rangeMs[range] / (count - 1);
  const tick = simulationState.tick;
  const points = Array.from({ length: count }, (_, index) => {
    const progress = index / count;
    return {
      timestamp: new Date(now.getTime() - rangeMs[range] + interval * index),
      waterLevelCm: Number((70 + progress * 14 + Math.sin(index / 3) * 4 + tick * 0.4).toFixed(1)),
      rainfallMm: Number((5 + progress * 7 + Math.cos(index / 5) * 2 + tick * 0.15).toFixed(1)),
      temperatureC: Number((27 + Math.sin(index / 8) * 1.2).toFixed(1)),
      source: "simulation" as const,
    };
  });
  return { source, range, points };
}

export { TAIF_CENTER };
