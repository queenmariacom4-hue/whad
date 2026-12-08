import type { WeatherSnapshot } from "@workspace/api-zod";
import { isValidCoordinates } from "./geo";

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function unavailable(
  latitude: number,
  longitude: number,
): WeatherSnapshot {
  return {
    latitude,
    longitude,
    temperatureC: null,
    rainfallMm: null,
    windSpeedKph: null,
    weatherCode: null,
    updatedAt: null,
    provider: "Open-Meteo",
    status: "unavailable",
  };
}

export async function getWeatherSnapshot(
  latitude: number,
  longitude: number,
): Promise<WeatherSnapshot> {
  if (!isValidCoordinates(latitude, longitude)) {
    throw new Error("Coordinates must be within latitude -90..90 and longitude -180..180.");
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: "temperature_2m,precipitation,wind_speed_10m,weather_code",
    timezone: "UTC",
  }).toString();

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return unavailable(latitude, longitude);
    const payload: unknown = await response.json();
    if (!isRecord(payload) || !isRecord(payload.current)) {
      return unavailable(latitude, longitude);
    }

    const current = payload.current;
    const timeText = typeof current.time === "string" ? current.time : null;
    const parsedTime = timeText ? new Date(timeText) : null;
    const updatedAt =
      parsedTime && Number.isFinite(parsedTime.getTime()) ? parsedTime : null;
    const temperatureC = finiteNumber(current.temperature_2m);
    const rainfallMm = finiteNumber(current.precipitation);
    const windSpeedKph = finiteNumber(current.wind_speed_10m);
    const weatherCodeValue = finiteNumber(current.weather_code);
    const hasValidReading =
      temperatureC !== null || rainfallMm !== null || windSpeedKph !== null;

    if (!hasValidReading || !updatedAt) {
      return unavailable(latitude, longitude);
    }

    const ageMs = Date.now() - updatedAt.getTime();
    const status = ageMs > 2 * 60 * 60_000 ? "stale" : "fresh";
    return {
      latitude,
      longitude,
      temperatureC,
      rainfallMm,
      windSpeedKph,
      weatherCode:
        weatherCodeValue !== null && Number.isInteger(weatherCodeValue)
          ? weatherCodeValue
          : null,
      updatedAt,
      provider: "Open-Meteo",
      status,
    };
  } catch {
    return unavailable(latitude, longitude);
  }
}
