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
});
export type EvalCase = z.infer<typeof EvalCaseSchema>;
