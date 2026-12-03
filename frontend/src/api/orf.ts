import { z } from "zod";
import { ApiError, request } from "./client";
import type { Molecule } from "./sequences";

const count = z.number().int().nonnegative();
const orfPageSchema = z.object({
  offset: count,
  limit: z.number().int().positive(),
  total: count,
  orfs: z.array(
    z.object({
      start: count,
      end: z.number().int().positive(),
      length_nt: z.number().int().min(6),
      strand: z.enum(["+", "-"]),
      frame: z.literal([-3, -2, -1, 1, 2, 3]),
      start_codon: z.string().length(3),
      stop_codon: z.string().length(3),
      protein: z.string().min(1),
    }),
  ),
});

export type OrfPage = z.infer<typeof orfPageSchema>;

export function analyzeOrfs(
  sequence: string,
  molecule: Molecule,
  offset: number,
  signal: AbortSignal,
) {
  return request(
    "/sequences/orfs",
    (data): OrfPage => {
      const result = orfPageSchema.safeParse(data);
      if (!result.success) {
        throw new ApiError(
          200,
          "INVALID_ORF_RESPONSE",
          "Unexpected ORF response.",
        );
      }
      return result.data;
    },
    {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sequence, molecule, offset }),
    },
  );
}
