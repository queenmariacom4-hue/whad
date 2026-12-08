import type { IntegrationStatus } from "@workspace/api-zod";
import type { IntegrationAdapterId } from "./contracts";
import { createUnconfiguredAdapter } from "./unconfigured";

export interface IntegrationDescriptor {
  id: IntegrationAdapterId;
  name: string;
  transport: string;
  status: "not-configured";
  detail: string;
}

export const integrationDescriptors: IntegrationDescriptor[] = [
  {
    id: "esp32-http",
    name: "ESP32 telemetry",
    transport: "HTTP sensor bridge",
    status: "not-configured",
    detail: "Configure the device endpoint and shared transport credentials.",
  },
  {
    id: "mqtt",
    name: "MQTT broker",
    transport: "MQTT topics",
    status: "not-configured",
    detail: "Configure a broker, topic map, and device authentication.",
  },
  {
    id: "websocket",
    name: "WebSocket telemetry",
    transport: "WebSocket event stream",
    status: "not-configured",
    detail: "Configure a live event endpoint and reconnect policy.",
  },
  {
    id: "yolov8",
    name: "YOLOv8 detection",
    transport: "Inference HTTP or stream adapter",
    status: "not-configured",
    detail: "Configure the model service and its event output schema.",
  },
  {
    id: "coppeliasim-zmq",
    name: "CoppeliaSim Python ZMQ",
    transport: "ZeroMQ remote API",
    status: "not-configured",
    detail: "Configure the simulator host, port, and Python bridge.",
  },
  {
    id: "node-red",
    name: "Node-RED",
    transport: "Webhook or MQTT flow",
    status: "not-configured",
    detail: "Configure the flow endpoint and normalized event mapping.",
  },
];

export const integrationStatuses: IntegrationStatus[] = [
  {
    name: "Open-Meteo Weather API",
    status: "ready",
    detail: "Public forecast endpoint; no API key required",
  },
  ...integrationDescriptors.map(({ name, detail }) => ({
    name,
    status: "not-configured" as const,
    detail,
  })),
];

export const unconfiguredAdapters = {
  "esp32-http": createUnconfiguredAdapter("esp32-http"),
  mqtt: createUnconfiguredAdapter("mqtt"),
  websocket: createUnconfiguredAdapter("websocket"),
  yolov8: createUnconfiguredAdapter("yolov8"),
  "coppeliasim-zmq": createUnconfiguredAdapter("coppeliasim-zmq"),
  "node-red": createUnconfiguredAdapter("node-red"),
} satisfies Record<IntegrationAdapterId, ReturnType<typeof createUnconfiguredAdapter>>;
