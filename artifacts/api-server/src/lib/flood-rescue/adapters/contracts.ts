import type { AiDetectionKind, SensorReadingKind } from "@workspace/api-zod";

export type IntegrationAdapterId =
  | "esp32-http"
  | "mqtt"
  | "websocket"
  | "yolov8"
  | "coppeliasim-zmq"
  | "node-red";

export interface NormalizedSensorSample {
  id: string;
  kind: SensorReadingKind;
  unit: string;
  value: number;
  latitude: number | null;
  longitude: number | null;
}

export interface NormalizedRobotPosition {
  id: string;
  name: string;
  status?: "active" | "standby";
  batteryPercent: number | null;
  speedMps: number | null;
  headingDeg: number | null;
  latitude: number;
  longitude: number;
}

export interface NormalizedDetectionEvent {
  id: string;
  kind: AiDetectionKind;
  label: string;
  confidence: number;
  latitude: number;
  longitude: number;
  detectedAt: Date;
}

export interface NormalizedTelemetryEvent {
  deviceId: string;
  observedAt: Date;
  source?: "simulation" | "real_hardware";
  sensors: NormalizedSensorSample[];
  robot: NormalizedRobotPosition | null;
  detections: NormalizedDetectionEvent[];
}

export interface TelemetryEventSink {
  (event: NormalizedTelemetryEvent): Promise<void>;
}

/**
 * Transport implementations normalize device payloads into this boundary.
 * Adapters must not mark themselves connected until a real handshake succeeds.
 */
export interface TelemetryAdapter {
  readonly id: IntegrationAdapterId;
  connect(config: unknown, sink: TelemetryEventSink): Promise<void>;
  disconnect(): Promise<void>;
}

export class IntegrationNotConfiguredError extends Error {
  constructor(readonly integrationId: IntegrationAdapterId) {
    super(`Integration "${integrationId}" is not configured.`);
    this.name = "IntegrationNotConfiguredError";
  }
}
