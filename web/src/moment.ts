import type { SessionView, VaultView } from "./chain";

/** Money that just moved between the vault and its sessions, for the page to show once. */
export type Moment = {
  kind: "locked" | "returned";
  /** Session numbers it was about. */
  sessions: string[];
  amount: bigint;
  /** Free money in the vault, before and after. */
  free: [before: bigint, after: bigint];
  /** The sessions' caps together. */
  cap: bigint;
  /** They ended with next to nothing left. */
  dry: boolean;
};

export type Snapshot = Pick<VaultView, "key" | "balance" | "reserved"> & { sessions: SessionView[] };

/** Under this share of the cap, a session that ended did so because the money ran out. */
const DRY_SHARE = 0.06;

const sum = (values: bigint[]) => values.reduce((total, value) => total + value, 0n);
const number = (session: SessionView) => String(session.data.sessionId);

/** What happened between two looks at the same vault. Null when no money moved to or from a session. */
export function momentBetween(was: Snapshot, now: Snapshot): Moment | null {
  if (was.key !== now.key) return null;
  const free: Moment["free"] = [was.balance - was.reserved, now.balance - now.reserved];
  const before = new Map(was.sessions.map((session) => [session.address, session]));
  const after = new Set(now.sessions.map((session) => session.address));
  const closed = was.sessions.filter((session) => !after.has(session.address));
  // A server that is behind can leave a session out of the list, so the vault has to agree.
  if (closed.length > 0 && now.reserved < was.reserved) {
    const cap = sum(closed.map((session) => session.data.reservedAmount));
    const paid = was.balance > now.balance ? was.balance - now.balance : 0n;
    const amount = paid < cap ? cap - paid : 0n;
    return { kind: "returned", sessions: closed.map(number), amount, free, cap, dry: Number(amount) <= Number(cap) * DRY_SHARE };
  }
  const grown = now.sessions
    .map((session) => ({ session, by: session.data.reservedAmount - (before.get(session.address)?.data.reservedAmount ?? 0n) }))
    .filter(({ by }) => by > 0n);
  if (grown.length > 0 && now.reserved > was.reserved) {
    const amount = sum(grown.map(({ by }) => by));
    return { kind: "locked", sessions: grown.map(({ session }) => number(session)), amount, free, cap: sum(grown.map(({ session }) => session.data.reservedAmount)), dry: false };
  }
  return null;
}
