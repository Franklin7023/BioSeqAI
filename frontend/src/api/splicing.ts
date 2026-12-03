import { z } from "zod";
import { ApiError, request } from "./client";
import type { Molecule } from "./sequences";

const coordinate = z.number().int().nonnegative();
const probability = z.number().min(0).max(1);
const strand = z.enum(["+", "-"]);
const model = z.object({
  model: z.string(),
  revision: z.string(),
  assembly: z.literal("GRCh38"),
});

const statusSchema = model.extend({
  flank: z.number().int().positive(),
  max_window: z.number().int().positive(),
  chromosomes: z.array(z.string()),
  model_state: z.enum([
    "ready",
    "configured",
    "missing_artifacts",
    "missing_dependencies",
    "load_failed",
  ]),
});

const predictionSchema = model.extend({
  chromosome: z.string(),
  start: coordinate,
  end: coordinate,
  strand,
  molecule: z.enum(["DNA", "RNA"]),
  sequence: z.string().regex(/^[ACGTU]+$/),
  threshold: probability,
  sites: z.array(
    z.object({
      offset: coordinate,
      position: coordinate,
      kind: z.enum(["acceptor", "donor"]),
      score: probability,
    }),
  ),
});

export type SpliceStatus = z.infer<typeof statusSchema>;
export type SplicePrediction = z.infer<typeof predictionSchema>;

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ApiError(
      200,
      "INVALID_SPLICE_RESPONSE",
      "Unexpected splice prediction response.",
    );
  }
  return result.data;
}

export function getSpliceStatus(signal: AbortSignal) {
  return request("/splicing/status", (data) => parse(statusSchema, data), {
    signal,
  });
}

export function predictSpliceSites(
  input: {
    chromosome: string;
    start: number;
    end: number;
    strand: "+" | "-";
    molecule: Molecule;
    sequence?: string;
  },
  signal: AbortSignal,
) {
  return request("/splicing/predict", (data) => parse(predictionSchema, data), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
}
