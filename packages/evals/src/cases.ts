import { z } from "zod";

/**
 * Hand labels for one sample policy. `expected` controls should be mapped, citing at least one
 * of `mustCiteAnyOf`. `acceptable` controls are reasonable to map but not required. Anything
 * else the model maps counts against precision; `mustNotMap` lists clear mistakes.
 */
export const EvalCaseSchema = z.object({
  sample: z.string(),
  expected: z.array(z.object({ controlId: z.string(), mustCiteAnyOf: z.array(z.string()).min(1) })),
  acceptable: z.array(z.string()),
  mustNotMap: z.array(z.string()),
  /**
   * The start of each labelled block's text. Block ids come from the importer, so if it ever
   * numbers blocks differently, the labels would silently point at other paragraphs; the
   * cases test checks these against the sample.
   */
  citedText: z.record(z.string(), z.string().min(1)),
});
export type EvalCase = z.infer<typeof EvalCaseSchema>;
