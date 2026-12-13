import type { Control, Gap, Mapping, Theme } from "@policy-copilot/core";

export type ThemeGroup<T> = { theme: Theme; items: (T & { control: Control })[] };

/**
 * Groups mappings or gaps by Annex A theme, in Annex A order, with each control's details
 * attached. Items for unknown controls are left out (grounding already removes them).
 */
export const groupByTheme = <T extends Mapping | Gap>(
  items: readonly T[],
  controls: readonly Control[],
): ThemeGroup<T>[] => {
  const order = new Map(controls.map((c, index) => [c.id, index]));
  const byId = new Map(controls.map((c) => [c.id, c]));
  const known = items
    .flatMap((item) => {
      const control = byId.get(item.controlId);
      return control ? [{ ...item, control }] : [];
    })
    .sort((a, b) => (order.get(a.controlId) ?? 0) - (order.get(b.controlId) ?? 0));

  const groups: ThemeGroup<T>[] = [];
  for (const item of known) {
    const last = groups.at(-1);
    if (last?.theme === item.control.theme) last.items.push(item);
    else groups.push({ theme: item.control.theme, items: [item] });
  }
  return groups;
};
