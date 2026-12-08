import { eq } from "drizzle-orm";
import {
  db,
  systemSettingsTable,
} from "@workspace/db";
import {
  GetSettingsResponse,
  UpdateSettingsBody,
  type SettingsUpdate,
  type SystemSettings,
} from "@workspace/api-zod";
import { integrationStatuses } from "./adapters/registry";

const defaultSettings: SettingsUpdate = {
  language: "ar",
  dataSource: "simulation",
  sensorSlots: [
    {
      id: "sensor-water-01",
      name: "Water level",
      kind: "water-level",
      unit: "cm",
      enabled: true,
      warningThreshold: 70,
      criticalThreshold: 110,
    },
    {
      id: "sensor-rain-01",
      name: "Rainfall",
      kind: "rainfall",
      unit: "mm/h",
      enabled: true,
      warningThreshold: 15,
      criticalThreshold: 30,
    },
    {
      id: "sensor-temp-01",
      name: "Temperature",
      kind: "temperature",
      unit: "°C",
      enabled: true,
      warningThreshold: 38,
      criticalThreshold: 45,
    },
    {
      id: "sensor-humidity-01",
      name: "Humidity",
      kind: "humidity",
      unit: "%",
      enabled: true,
      warningThreshold: 80,
      criticalThreshold: 90,
    },
  ],
  thresholds: {
    waterLevelCm: 100,
    rainfallMmPerHour: 25,
    windSpeedKph: 55,
  },
  map: {
    latitude: 21.2703,
    longitude: 40.4158,
    zoom: 12,
  },
};

function toJsonRecord(settings: SettingsUpdate): Record<string, unknown> {
  return {
    language: settings.language,
    dataSource: settings.dataSource,
    sensorSlots: settings.sensorSlots,
    thresholds: settings.thresholds,
    map: settings.map,
  };
}

export function validateSettingsUpdate(input: unknown): SettingsUpdate {
  const parsed = UpdateSettingsBody.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.message);
  }

  const ids = parsed.data.sensorSlots.map((slot) => slot.id);
  if (new Set(ids).size !== 4) {
    throw new Error("Sensor slot IDs must be unique.");
  }
  for (const slot of parsed.data.sensorSlots) {
    if (slot.warningThreshold >= slot.criticalThreshold) {
      throw new Error(
        `The critical threshold for ${slot.name} must exceed its warning threshold.`,
      );
    }
  }
  return parsed.data;
}

export async function getSettings(): Promise<SystemSettings> {
  const rows = await db
    .select()
    .from(systemSettingsTable)
    .where(eq(systemSettingsTable.id, 1))
    .limit(1);

  let settings: SettingsUpdate;
  if (!rows[0]) {
    await db
      .insert(systemSettingsTable)
      .values({ id: 1, settings: toJsonRecord(defaultSettings) })
      .onConflictDoNothing();
    const inserted = await db
      .select()
      .from(systemSettingsTable)
      .where(eq(systemSettingsTable.id, 1))
      .limit(1);
    const stored = UpdateSettingsBody.safeParse(inserted[0]?.settings);
    if (!stored.success) {
      throw new Error("Saved system settings are invalid.");
    }
    settings = stored.data;
  } else {
    const stored = UpdateSettingsBody.safeParse(rows[0].settings);
    if (!stored.success) {
      throw new Error("Saved system settings are invalid.");
    }
    settings = stored.data;
  }

  return GetSettingsResponse.parse({
    ...settings,
    integrations: integrationStatuses,
  });
}

export async function saveSettings(input: unknown): Promise<SystemSettings> {
  const settings = validateSettingsUpdate(input);
  await db
    .insert(systemSettingsTable)
    .values({ id: 1, settings: toJsonRecord(settings) })
    .onConflictDoUpdate({
      target: systemSettingsTable.id,
      set: { settings: toJsonRecord(settings), updatedAt: new Date() },
    });
  return GetSettingsResponse.parse({
    ...settings,
    integrations: integrationStatuses,
  });
}
