import type { ModelInfo } from "./config";

/** Of the tokens a tool uses, how many it reads; the rest it writes. The landing page's calculator uses the same split. */
const READ_SHARE = 0.8;
const CHEAPEST = 4;
/** Picked by hand: the models here most often used for writing code. Order does not matter. */
const CODING = ["claude-opus-5.6", "claude-sonnet-5.6", "gpt-6.2-sol", "kimi-k3.1-pro", "glm-5.4", "deepseek-v4.1-flash"];

/** What a million tokens cost, in the coin's smallest units, at the usual mix of reading and writing. */
export const blendedRate = (model: ModelInfo) => model.promptRate * READ_SHARE + model.completionRate * (1 - READ_SHARE);

const byPrice = (models: ModelInfo[]) => [...models].sort((a, b) => blendedRate(a) - blendedRate(b));

export type ModelSet = { name: string; ids: number[] };

/** Ready-made choices for someone who does not know the names. A set with nothing in it is left out. */
export function modelSets(models: ModelInfo[], max: number, can: (alias: string, skill: "sees" | "draws") => boolean): ModelSet[] {
  const writers = byPrice(models.filter((model) => !can(model.alias, "draws")));
  const sets = [
    { name: "Cheapest", picked: writers.slice(0, CHEAPEST) },
    { name: "Coding", picked: writers.filter((model) => CODING.includes(model.alias)) },
    { name: "Can see images", picked: writers.filter((model) => can(model.alias, "sees")) },
  ];
  return sets.map(({ name, picked }) => ({ name, ids: picked.slice(0, max).map((model) => model.id) })).filter((set) => set.ids.length > 0);
}

/** 11_467_889 becomes "11M": an estimate should not look exact. */
export function roughCount(tokens: number): string {
  const [value, unit] = tokens >= 1e6 ? [tokens / 1e6, "M"] : tokens >= 1e3 ? [tokens / 1e3, "K"] : [tokens, ""];
  return `${value < 10 && unit ? Number(value.toFixed(1)) : Math.round(value)}${unit}`;
}

/** How far a cap goes on the cheapest and the dearest of these models. */
export function reach(cap: bigint, models: ModelInfo[]): { alias: string; tokens: string }[] {
  const priced = byPrice(models.filter((model) => blendedRate(model) > 0));
  const ends = priced.length > 1 ? [priced[0]!, priced.at(-1)!] : priced;
  return ends.map((model) => ({ alias: model.alias, tokens: roughCount((Number(cap) * 1e6) / blendedRate(model)) }));
}
