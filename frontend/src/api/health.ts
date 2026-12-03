import { ApiError, isRecord, request } from "./client";

type HealthReport = {
  status: "ok";
  service: "BioSeqAI";
  version: string;
};

export function getHealth(signal: AbortSignal): Promise<HealthReport> {
  return request(
    "/health",
    (data) => {
      if (
        !isRecord(data) ||
        data.status !== "ok" ||
        data.service !== "BioSeqAI" ||
        typeof data.version !== "string" ||
        !data.version
      ) {
        throw new ApiError(200, "INVALID_HEALTH_RESPONSE", "Unexpected health response.");
      }
      return { status: data.status, service: data.service, version: data.version };
    },
    { signal, cache: "no-store" },
  );
}
