import { z } from "zod";
import { ApiError, request } from "./client";

const checkpoint = z.object({
  model: z.string(),
  revision: z.string(),
  assembly: z.literal("GRCh38"),
});

const statusSchema = checkpoint.extend({
  window_size: z.literal(300),
  chromosomes: z.array(z.string()),
  model_state: z.enum([
    "ready",
    "configured",
    "missing_artifacts",
    "missing_dependencies",
    "load_failed",
  ]),
});

const predictionSchema = checkpoint.extend({
  chromosome: z.string(),
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  strand: z.enum(["+", "-"]),
  sequence: z.string().regex(/^[ACGT]{300}$/),
  promoter_probability: z.number().min(0).max(1),
  threshold: z.number().min(0).max(1),
  classification: z.enum(["candidate", "below_threshold"]),
});

export type PromoterStatus = z.infer<typeof statusSchema>;
export type PromoterPrediction = z.infer<typeof predictionSchema>;

function readResponse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError(
      200,
      "INVALID_PROMOTER_RESPONSE",
      "Unexpected promoter response.",
    );
  }
  return parsed.data;
}

export function getPromoterStatus(signal: AbortSignal) {
  return request(
    "/promoters/status",
    (data) => readResponse(statusSchema, data),
    { signal },
  );
}

export function predictPromoter(
  input: {
    chromosome: string;
    start: number;
    strand: "+" | "-";
    sequence?: string;
  },
  signal: AbortSignal,
) {
  return request(
    "/promoters/predict",
    (data) => readResponse(predictionSchema, data),
    {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
}
