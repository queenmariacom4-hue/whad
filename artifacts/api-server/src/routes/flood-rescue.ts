import { Router, type IRouter } from "express";
import {
  AcknowledgeAlertParams,
  AcknowledgeAlertResponse,
  ControlSimulationBody,
  ControlSimulationResponse,
  GetAlertsQueryParams,
  GetAlertsResponse,
  GetCamerasQueryParams,
  GetCamerasResponse,
  GetDashboardQueryParams,
  GetDashboardResponse,
  GetDetectionsQueryParams,
  GetDetectionsResponse,
  GetFloodRiskQueryParams,
  GetFloodRiskResponse,
  GetRobotsQueryParams,
  GetRobotsResponse,
  GetMqttStatusResponse,
  GetRescueOperationsQueryParams,
  GetRescueOperationsResponse,
  UpdateRescueOperationActionBody,
  UpdateRescueOperationActionParams,
  UpdateRescueOperationActionResponse,
  GetSensorsQueryParams,
  GetSensorsResponse,
  GetSettingsResponse,
  GetTelemetryQueryParams,
  GetTelemetryResponse,
  GetWeatherQueryParams,
  GetWeatherResponse,
  UpdateSettingsBody,
  UpdateSettingsResponse,
} from "@workspace/api-zod";
import {
  alertAcknowledgementsTable,
  db,
} from "@workspace/db";
import {
  controlSimulation,
  getAlerts,
  getCameras,
  getDashboard,
  getDetections,
  getFloodRisk,
  getRobots,
  getRescueOperations,
  updateRescueOperation,
  getSensors,
  getTelemetry,
} from "../lib/flood-rescue/data";
import {
  hydrateLiveTelemetry,
  ingestTelemetry,
  parseNormalizedTelemetryEvent,
} from "../lib/flood-rescue/live-hub";
import { getSettings, saveSettings } from "../lib/flood-rescue/settings-store";
import { getWeatherSnapshot } from "../lib/flood-rescue/weather";
import { getMqttStatus } from "../lib/flood-rescue/adapters/mqtt";
import { logger } from "../lib/logger";

const router: IRouter = Router();

function readSource(query: unknown, schema: typeof GetDashboardQueryParams) {
  return schema.safeParse(query);
}

async function acknowledgedAlertIds(): Promise<Set<string>> {
  const rows = await db.select({ id: alertAcknowledgementsTable.id })
    .from(alertAcknowledgementsTable);
  return new Set(rows.map((row) => row.id));
}

router.get("/dashboard", async (req, res): Promise<void> => {
  const parsed = readSource(req.query, GetDashboardQueryParams);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.source === "live") await hydrateLiveTelemetry();
  const alerts = await acknowledgedAlertIds();
  const settings = await getSettings();
  res.json(
    GetDashboardResponse.parse(
      getDashboard(parsed.data.source, alerts, {
        sensorSlots: settings.sensorSlots,
        thresholds: settings.thresholds,
      }),
    ),
  );
});

router.get("/sensors", async (req, res): Promise<void> => {
  const parsed = readSource(req.query, GetSensorsQueryParams);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.source === "live") await hydrateLiveTelemetry();
  const settings = await getSettings();
  res.json(
    GetSensorsResponse.parse(
      getSensors(parsed.data.source, settings.sensorSlots),
    ),
  );
});

router.get("/telemetry", async (req, res): Promise<void> => {
  const parsed = GetTelemetryQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.source === "live") await hydrateLiveTelemetry();
  res.json(
    GetTelemetryResponse.parse(
      getTelemetry(parsed.data.source, parsed.data.range),
    ),
  );
});

router.get("/robots", async (req, res): Promise<void> => {
  const parsed = readSource(req.query, GetRobotsQueryParams);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.source === "live") await hydrateLiveTelemetry();
  res.json(GetRobotsResponse.parse(getRobots(parsed.data.source)));
});

router.get("/mqtt/status", (_req, res): void => {
  res.json(GetMqttStatusResponse.parse(getMqttStatus()));
});

router.post("/telemetry", async (req, res): Promise<void> => {
  const body: unknown = req.body;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    res.status(400).json({ error: "Request body must be a JSON object." });
    return;
  }

  const payload = body as Record<string, unknown>;
  if (payload.source !== "simulation" && payload.source !== "real_hardware") {
    res.status(400).json({
      error: 'source must be either "simulation" or "real_hardware".',
    });
    return;
  }
  if (typeof payload.deviceId !== "string" || !payload.deviceId.trim() || payload.deviceId.length > 128) {
    res.status(400).json({
      error: "deviceId must be a non-empty string of at most 128 characters.",
    });
    return;
  }
  if (
    typeof payload.observedAt !== "string"
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(payload.observedAt)
    || !Number.isFinite(Date.parse(payload.observedAt))
  ) {
    res.status(400).json({
      error: "observedAt must be an ISO 8601 timestamp with a timezone.",
    });
    return;
  }
  if (!Array.isArray(payload.sensors) || !Array.isArray(payload.detections) || !("robot" in payload)) {
    res.status(400).json({
      error: "sensors and detections must be arrays, and robot must be present (an object or null).",
    });
    return;
  }

  const event = parseNormalizedTelemetryEvent(payload);
  if (!event) {
    res.status(422).json({
      error: "Telemetry fields are invalid. Check sensor, robot, and detection shapes, types, ranges, and coordinates.",
    });
    return;
  }

  try {
    await ingestTelemetry(event);
    res.status(202).json({
      accepted: true,
      deviceId: event.deviceId,
      observedAt: event.observedAt.toISOString(),
      source: event.source,
    });
  } catch (error) {
    logger.error({ err: error, deviceId: event.deviceId, source: event.source }, "Node-RED telemetry persistence failed");
    res.status(500).json({
      error: "Telemetry was validated but could not be persisted.",
    });
  }
});

router.get("/flood-risk", async (req, res): Promise<void> => {
  const parsed = readSource(req.query, GetFloodRiskQueryParams);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.source === "live") await hydrateLiveTelemetry();
  const settings = await getSettings();
  res.json(
    GetFloodRiskResponse.parse(
      getFloodRisk(parsed.data.source, new Date(), {
        sensorSlots: settings.sensorSlots,
        thresholds: settings.thresholds,
      }),
    ),
  );
});

router.get("/detections", async (req, res): Promise<void> => {
  const parsed = readSource(req.query, GetDetectionsQueryParams);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.source === "live") await hydrateLiveTelemetry();
  res.json(
    GetDetectionsResponse.parse(getDetections(parsed.data.source)),
  );
});

router.get("/cameras", async (req, res): Promise<void> => {
  const parsed = readSource(req.query, GetCamerasQueryParams);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  res.json(GetCamerasResponse.parse(getCameras(parsed.data.source)));
});

router.get("/rescue-operations", async (req, res): Promise<void> => {
  const parsed = readSource(req.query, GetRescueOperationsQueryParams);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.source === "live") await hydrateLiveTelemetry();
  res.json(
    GetRescueOperationsResponse.parse(
      getRescueOperations(parsed.data.source),
    ),
  );
});

router.post("/rescue-operations/:id/action", async (req, res): Promise<void> => {
  const params = UpdateRescueOperationActionParams.safeParse(req.params);
  const body = UpdateRescueOperationActionBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Invalid operation action." });
    return;
  }
  const settings = await getSettings();
  if (settings.dataSource !== "simulation") {
    res.status(409).json({ error: "Live operation controls are unavailable until a real dispatcher is configured." });
    return;
  }
  if (!getRescueOperations("simulation").some((operation) => operation.id === params.data.id)) {
    res.status(404).json({ error: "Rescue operation not found." });
    return;
  }
  const operation = updateRescueOperation(params.data.id, body.data.action);
  if (!operation) {
    res.status(409).json({ error: "This operation cannot make that status transition." });
    return;
  }
  res.json(UpdateRescueOperationActionResponse.parse(operation));
});

router.get("/alerts", async (req, res): Promise<void> => {
  const parsed = readSource(req.query, GetAlertsQueryParams);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const acknowledged = await acknowledgedAlertIds();
  res.json(
    GetAlertsResponse.parse(
      getAlerts(parsed.data.source, acknowledged),
    ),
  );
});

router.post("/alerts/:id/acknowledge", async (req, res): Promise<void> => {
  const parsed = AcknowledgeAlertParams.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const alert = getAlerts("simulation", new Set()).find(
    (entry) => entry.id === parsed.data.id,
  );
  if (!alert) {
    res.status(404).json({ error: "Alert not found." });
    return;
  }
  await db
    .insert(alertAcknowledgementsTable)
    .values({ id: alert.id })
    .onConflictDoNothing();
  res.json(
    AcknowledgeAlertResponse.parse({
      ...alert,
      acknowledged: true,
    }),
  );
});

router.get("/settings", async (_req, res): Promise<void> => {
  res.json(GetSettingsResponse.parse(await getSettings()));
});

router.put("/settings", async (req, res): Promise<void> => {
  const body = UpdateSettingsBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  try {
    const settings = await saveSettings(body.data);
    res.json(UpdateSettingsResponse.parse(settings));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid settings.";
    res.status(400).json({ error: message });
  }
});

router.post("/simulation/control", async (req, res): Promise<void> => {
  const body = ControlSimulationBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const settings = await getSettings();
  if (settings.dataSource !== "simulation") {
    res.status(409).json({
      error: "Simulation controls are disabled while live data is selected.",
    });
    return;
  }
  res.json(
    ControlSimulationResponse.parse(
      controlSimulation(body.data.action),
    ),
  );
});

router.get("/weather", async (req, res): Promise<void> => {
  const query = GetWeatherQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }
  const snapshot = await getWeatherSnapshot(
    query.data.latitude,
    query.data.longitude,
  );
  res.json(GetWeatherResponse.parse(snapshot));
});

export default router;
