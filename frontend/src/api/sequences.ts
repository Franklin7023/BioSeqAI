import { z } from "zod";
import { ApiError, request } from "./client";

const moleculeSchema = z.enum(["DNA", "RNA"]);
const fraction = z.number().min(0).max(1);
const count = z.number().int().nonnegative();
const statisticsSchema = z.object({
  length: z.number().int().positive(),
  canonical_count: count,
  unknown_count: count,
  other_ambiguity_count: count,
  gc_fraction: fraction.nullable(),
  at_or_au_fraction: fraction.nullable(),
  composition: z.array(
    z.object({
      symbol: z.string().length(1),
      count,
      fraction,
    }),
  ),
});

const identitySchema = z.object({
  index: z.number().int().positive(),
  name: z.string(),
});
const validRecordSchema = identitySchema.extend({
  status: z.literal("valid"),
  molecule: moleculeSchema.nullable(),
  sequence: z.string().min(1),
  statistics: statisticsSchema,
});
const invalidRecordSchema = identitySchema.extend({
  status: z.literal("invalid"),
  issues: z.array(z.object({ code: z.string(), message: z.string() })).min(1),
});
const batchSchema = z.object({
  input_format: z.enum(["plain", "fasta"]),
  records: z
    .array(
      z.discriminatedUnion("status", [validRecordSchema, invalidRecordSchema]),
    )
    .min(1),
});

export type Molecule = z.infer<typeof moleculeSchema>;
export type ValidSequence = z.infer<typeof validRecordSchema>;
export type SequenceBatch = z.infer<typeof batchSchema>;

function readBatch(data: unknown): SequenceBatch {
  const result = batchSchema.safeParse(data);
  if (!result.success) {
    throw new ApiError(
      200,
      "INVALID_SEQUENCE_RESPONSE",
      "Unexpected sequence analysis response.",
    );
  }
  return result.data;
}

export function analyzePaste(
  text: string,
  signal: AbortSignal,
  molecule?: Molecule,
) {
  return request("/sequences/analyze", readBatch, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, molecule }),
  });
}

export function analyzeFasta(file: File, signal: AbortSignal) {
  const body = new FormData();
  body.set("file", file);
  return request("/sequences/analyze-fasta", readBatch, {
    method: "POST",
    signal,
    body,
  });
}
