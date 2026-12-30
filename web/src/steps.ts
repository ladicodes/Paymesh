import { chatCost, loadChats } from "./chats";
import type { VaultView } from "./chain";
import { rememberedKey } from "./relayer";
import { knownSessions } from "./session-log";

const STEPS = ["fund", "session", "key", "request"] as const;
export type StepName = (typeof STEPS)[number];

const storageKey = (owner: string) => `paymesh.steps.${owner}`;

/** Getting-started steps this wallet has completed in this browser. They stay done after a session closes. */
export function doneSteps(owner: string): Set<StepName> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(owner)) ?? "[]");
    return new Set(Array.isArray(saved) ? STEPS.filter((step) => saved.includes(step)) : []);
  } catch {
    return new Set();
  }
}

export function noteSteps(owner: string, steps: StepName[]): void {
  const done = doneSteps(owner);
  if (steps.every((step) => done.has(step))) return;
  try {
    localStorage.setItem(storageKey(owner), JSON.stringify([...new Set([...done, ...steps])]));
  } catch {
    // Storage full or blocked; the checklist then shows only what is true right now.
  }
}

/** Notes what a fresh look at the vault, and this browser's own keys and chats, prove was done. */
export function noteProgress(owner: string, vault: VaultView): void {
  const done = doneSteps(owner);
  const proven: Record<StepName, () => boolean> = {
    fund: () => vault.balance > 0n,
    session: () => vault.sessionCounter > 0n,
    key: () => knownSessions(owner).some((session) => rememberedKey(session) !== null),
    request: () => loadChats(owner).some((chat) => chatCost(chat) > 0),
  };
  noteSteps(owner, STEPS.filter((step) => !done.has(step) && proven[step]()));
}
