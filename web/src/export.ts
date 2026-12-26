import type { MintInfo } from "./chain";
import { formatUnits } from "./format";
import { type ActivityEntry, rememberedKey, sessionRequests } from "./relayer";
import type { PastSession } from "./session-log";

const PAGE = 200;

type Row = ActivityEntry & { session: number };

/** Every request in a span of time, from each session whose key is in this browser, open or ended. */
export async function requestsBetween(log: PastSession[], from: Date, to: Date): Promise<Row[]> {
  const [start, end] = [from.getTime() / 1000, to.getTime() / 1000];
  const lists = await Promise.all(
    log.map(async ({ address, number }) => {
      const key = rememberedKey(address);
      const rows: Row[] = [];
      let before: number | undefined;
      while (key) {
        const { data } = await sessionRequests(key, PAGE, before);
        rows.push(...data.filter((entry) => entry.created_at >= start && entry.created_at < end).map((entry) => ({ ...entry, session: number })));
        const last = data.at(-1);
        // Newest first, so once a page reaches past the start there is nothing older to want.
        if (!last || data.length < PAGE || last.created_at < start || last.id === before) break;
        before = last.id;
      }
      return rows;
    }),
  );
  return lists.flat().sort((a, b) => a.created_at - b.created_at || a.id - b.id);
}

/** Quoted where needed. A cell that a spreadsheet would run as a formula is made plain text. */
function cell(value: string | number): string {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(rows: Row[], mint: Pick<MintInfo, "decimals" | "label">, toolName: (client: string) => string): string {
  const head = ["Time (UTC)", "Session", "Key", "Tool", "Model", "Input tokens", "Output tokens", `Cost (${mint.label})`];
  const lines = rows.map((row) => [
    new Date(row.created_at * 1000).toISOString(),
    row.session,
    row.key_name ?? "",
    toolName(row.client),
    row.model,
    row.prompt_tokens,
    row.completion_tokens,
    formatUnits(BigInt(row.charge), mint.decimals).replaceAll(",", ""),
  ]);
  return [head, ...lines].map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}
