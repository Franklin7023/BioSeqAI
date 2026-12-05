import { z } from "zod";
import { ApiError, request } from "./client";
import type { Molecule } from "./sequences";

const moleculeSchema = z.enum(["DNA", "RNA"]);
const frameSchema = z.literal([1, 2, 3]);
const strandSchema = z.enum(["coding", "template"]);
const aminoAcidSchema = z.object({
  symbol: z.string(),
  abbreviation: z.string(),
  name: z.string(),
  kind: z.enum(["start", "sense", "stop", "unknown"]),
});
const complementSchema = z.object({
  molecule: moleculeSchema,
  original: z.string(),
  complement: z.string(),
  reverse_complement: z.string(),
});
const translationSchema = z.object({
  molecule: moleculeSchema,
  original: z.string(),
  strand: strandSchema.nullable(),
  rna: z.string(),
  frame: frameSchema,
  skipped_bases: z.number(),
  trailing_bases: z.string(),
  protein: z.string(),
  total_codons: z.number(),
  offset: z.number(),
  limit: z.number(),
  codons: z.array(z.object({
    position: z.number(),
    codon: z.string(),
    amino_acid: aminoAcidSchema,
  })),
});
const codonUsageSchema = z.object({
  molecule: moleculeSchema,
  frame: frameSchema,
  skipped_bases: z.number(),
  trailing_bases: z.string(),
  valid_codons: z.number(),
  distinct_codons: z.number(),
  ambiguous_codons: z.number(),
  codons: z.array(z.object({
    codon: z.string(),
    count: z.number(),
    frequency: z.number().nullable(),
    amino_acid: aminoAcidSchema,
  })),
});

export type ToolkitTool = "reverse-complement" | "translate" | "codon-usage";
export type ReadingFrame = z.infer<typeof frameSchema>;
export type StrandType = z.infer<typeof strandSchema>;
export type TranslationResult = z.infer<typeof translationSchema>;
export type CodonUsageResult = z.infer<typeof codonUsageSchema>;
type ToolkitInput = {
  sequence: string;
  molecule?: Molecule;
  frame?: ReadingFrame;
  strand?: StrandType;
  offset?: number;
};
export type ToolkitResult =
  | { tool: "reverse-complement"; data: z.infer<typeof complementSchema> }
  | { tool: "translate"; data: TranslationResult }
  | { tool: "codon-usage"; data: CodonUsageResult };

function post<T>(path: string, schema: z.ZodType<T>, body: ToolkitInput, signal: AbortSignal) {
  return request(`/toolkit/${path}`, (data) => {
    const result = schema.safeParse(data);
    if (!result.success) {
      throw new ApiError(200, "INVALID_TOOLKIT_RESPONSE", "Unexpected toolkit response.");
    }
    return result.data;
  }, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export async function runToolkit(tool: ToolkitTool, body: ToolkitInput, signal: AbortSignal): Promise<ToolkitResult> {
  switch (tool) {
    case "reverse-complement":
      return { tool, data: await post(tool, complementSchema, body, signal) };
    case "translate":
      return { tool, data: await post(tool, translationSchema, body, signal) };
    case "codon-usage":
      return { tool, data: await post(tool, codonUsageSchema, body, signal) };
  }
}
