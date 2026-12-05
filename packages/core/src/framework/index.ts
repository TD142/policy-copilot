import { z } from "zod";
import { ControlSchema, type Control, type Theme } from "../schemas.js";
import raw from "./iso27001-2022-annex-a.json" with { type: "json" };

export const controls: readonly Control[] = z.array(ControlSchema).parse(raw);

const controlIds = new Set(controls.map((c) => c.id));

export const isControlId = (id: string): boolean => controlIds.has(id);

export const controlsByTheme = (theme: Theme): Control[] =>
  controls.filter((c) => c.theme === theme);
