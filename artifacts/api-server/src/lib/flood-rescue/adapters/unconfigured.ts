import {
  IntegrationNotConfiguredError,
  type IntegrationAdapterId,
  type TelemetryAdapter,
} from "./contracts";

export function createUnconfiguredAdapter(
  id: IntegrationAdapterId,
): TelemetryAdapter {
  return {
    id,
    async connect() {
      throw new IntegrationNotConfiguredError(id);
    },
    async disconnect() {
      // No transport is opened until credentials and a concrete adapter exist.
    },
  };
}
