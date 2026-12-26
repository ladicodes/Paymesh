import { type ReactNode, useCallback, useEffect, useState } from "react";

import { Brand, brandOf } from "./components/Brand";
import { Logo } from "./components/icons";
import { cluster, deployment, relayerUrl, rpcUrl } from "./config";
import type { Health } from "./relayer";
import "./pages.css";

const RECHECK_MS = 30_000;
const TIMEOUT_MS = 15_000;
const UPDATED = "December 26, 2026";

export type Page = "status" | "terms" | "privacy";

type Check<T> = { ok: true; ms: number; value: T } | { ok: false; why: string };

async function timed<T>(work: () => Promise<T>): Promise<Check<T>> {
  const start = performance.now();
  try {
    return { ok: true, value: await work(), ms: Math.round(performance.now() - start) };
  } catch (error) {
    const { name, message } = error as Error;
    return { ok: false, why: name === "TimeoutError" ? "No answer in 15 seconds." : name === "TypeError" ? "Could not be reached." : message };
  }
}

const askRelayer = () =>
  timed(async () => {
    if (!relayerUrl) throw new Error("This site has no relayer address.");
    const response = await fetch(`${relayerUrl}/health`, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`It answered with an error (${response.status}).`);
    return (await response.json()) as Health;
  });

const askSolana = () =>
  timed(async () => {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getHealth" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 429) throw new Error("It is turning requests away because it is busy.");
    if (!response.ok) throw new Error(`It answered with an error (${response.status}).`);
    const body = (await response.json()) as { result?: string; error?: unknown };
    if (body.result !== "ok") throw new Error("It is running behind.");
  });

type Report = { relayer: Check<Health>; solana: Check<void>; at: Date };

function Line({ name, check, up, down }: { name: string; check: Check<unknown> | undefined; up: string; down: string }) {
  return (
    <li>
      <div>
        <strong>{name}</strong>
        <span>{!check ? "Checking…" : check.ok ? up : `${check.why} ${down}`}</span>
      </div>
      {check ? <b className={check.ok ? "up" : "down"}>{check.ok ? `Working, ${check.ms} ms` : "Not working"}</b> : null}
    </li>
  );
}

function Status() {
  const [report, setReport] = useState<Report | null>(null);
  const [checking, setChecking] = useState(false);
  const look = useCallback(async () => {
    setChecking(true);
    const [relayer, solana] = await Promise.all([askRelayer(), askSolana()]);
    setReport({ relayer, solana, at: new Date() });
    setChecking(false);
  }, []);
  useEffect(() => {
    void look();
    const timer = setInterval(() => !document.hidden && void look(), RECHECK_MS);
    return () => clearInterval(timer);
  }, [look]);

  const health = report?.relayer.ok ? report.relayer.value : null;
  const models = deployment?.models ?? [];
  const answering = health ? models.filter((model) => health.models?.includes(model.alias) ?? true) : [];
  const title = !report
    ? "Checking…"
    : !report.relayer.ok
      ? "The relayer is down"
      : !report.solana.ok
        ? "Solana is not answering"
        : answering.length < models.length
          ? answering.length === 0
            ? "No model is available"
            : "Working, with some models out"
          : "Everything is working";

  return (
    <>
      <h1 aria-live="polite">{title}</h1>
      <p className="page-meta">
        {report ? `Checked from your browser at ${report.at.toLocaleTimeString("en-US")}. ` : ""}
        <button onClick={look} disabled={checking}>
          {checking ? "Checking…" : "Check again"}
        </button>
      </p>
      <ul className="status-lines">
        <Line
          name="Relayer"
          check={report?.relayer}
          up="Serves models, makes keys and settles sessions."
          down="Chat, tools and new keys won’t work until it is back. Money in your vault is not affected: withdrawing goes straight to Solana."
        />
        <Line name={`Solana ${cluster}`} check={report?.solana} up="Holds your vault and sessions." down="Balances and transactions may be slow or fail. Nothing in your vault changes." />
      </ul>
      {health ? (
        <>
          <h2>
            {answering.length} of {models.length} models available
          </h2>
          <ul className="status-models">
            {models.map((model) => {
              const up = answering.includes(model);
              const brand = brandOf(model.alias);
              return (
                <li key={model.id}>
                  {brand ? <Brand name={brand} size={20} /> : null}
                  <span>{model.alias}</span>
                  <b className={up ? "up" : "down"}>{up ? "Available" : "Unavailable"}</b>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </>
  );
}

function Terms() {
  return (
    <>
      <h1>Terms of use</h1>
      <p className="page-meta">Last updated {UPDATED}</p>
      <p>By using this site, its relayer or a Paymesh key, you agree to these terms. If you don’t agree, don’t use them.</p>
      <h2>This is a test version</h2>
      <p>Paymesh runs on Solana {cluster}. The tokens it uses there are test tokens with no value. Don’t send real money to a Paymesh address. Things may break, change or be reset without notice.</p>
      <h2>What Paymesh does</h2>
      <p>You deposit tokens into a vault on Solana that only your wallet can withdraw from. You open sessions, which lock part of the vault up to a cap. The relayer passes requests made with your key to AI models and charges the session for the tokens used, never more than its cap.</p>
      <h2>Your part</h2>
      <ul>
        <li>Keep your wallet and your API keys safe. Anyone with a key can spend what is left in its session.</li>
        <li>Check each transaction before you sign it. Transactions on Solana can’t be undone, by you or by us.</li>
        <li>Don’t use Paymesh to break the law, harm people, send malware or spam, or get around a model maker’s rules. The rules of the model you pick apply to you as well.</li>
        <li>Don’t try to overload, break into or get around the limits of the service.</li>
      </ul>
      <h2>What models write</h2>
      <p>Replies come from models made by other companies. They can be wrong, out of date or offensive. Check anything important before you rely on it.</p>
      <h2>Charges</h2>
      <p>Rates are stored on Solana. The relayer counts the tokens, and that count is not checked on Solana. A reply that is cut short is charged for what was written. When a session settles, what it did not spend returns to your vault. If it is never settled, you can reclaim all of it after the session ends.</p>
      <h2>Stopping the service</h2>
      <p>We may limit or stop the site or the relayer at any time. You can still withdraw the free money in your vault through the Solana program, and reclaim a session once it has expired.</p>
      <h2>No warranty</h2>
      <p>Paymesh is provided as it is, with no promise that it will be available, correct or free of faults. As far as the law allows, we are not liable for losses that come from using it.</p>
      <h2>Changes</h2>
      <p>If these terms change, the new version will be on this page with a new date.</p>
    </>
  );
}

function Privacy() {
  return (
    <>
      <h1>Privacy</h1>
      <p className="page-meta">Last updated {UPDATED}</p>
      <p>There are no accounts, and this site has no ads or analytics. This is what is kept, and where.</p>
      <h2>What the relayer keeps</h2>
      <ul>
        <li>Your wallet’s address, and the address of each session you make a key for.</li>
        <li>Each key’s name and a fingerprint of the key, not the key itself.</li>
        <li>For each request: the model, the number of tokens, the cost, the time and which tool sent it.</li>
      </ul>
      <p>It does not store what you ask or what models answer. It has no automatic deletion for the records above.</p>
      <h2>What other companies receive</h2>
      <ul>
        <li>Your messages, files and pictures go through our model provider to the company that runs the model you picked. Their own privacy rules cover what they do with them.</li>
        <li>The companies that host this site, the relayer and its database handle the traffic, which includes your IP address.</li>
        <li>Your browser talks directly to a public Solana server, which sees your IP address and the wallet address you look up. Fonts load from Google, which also sees your IP address.</li>
        <li>If you choose to use Klyro, it handles your sign-in and payment under its own rules.</li>
      </ul>
      <h2>What is public</h2>
      <p>Deposits, withdrawals, sessions, their caps, allowed models and final token counts are on Solana. Anyone can read them, and nobody can delete them.</p>
      <h2>What stays in this browser</h2>
      <p>Your chats and pictures, copies of the keys you make here, notes about past sessions and your settings. Clear this site’s data in your browser to remove them. Anyone who uses this browser can read them and spend with those keys.</p>
      <h2>Changes</h2>
      <p>If this changes, the new version will be on this page with a new date.</p>
    </>
  );
}

const PAGES: Record<Page, { title: string; body: () => ReactNode }> = {
  status: { title: "Status", body: Status },
  terms: { title: "Terms", body: Terms },
  privacy: { title: "Privacy", body: Privacy },
};

export function Pages({ page }: { page: Page }) {
  const { title, body: Body } = PAGES[page];
  useEffect(() => {
    const before = document.title;
    document.title = `${title}: Paymesh`;
    window.scrollTo({ top: 0 });
    return () => void (document.title = before);
  }, [title]);
  return (
    <div className="page-plain">
      <header>
        <a className="page-brand" href="#">
          <Logo size={26} /> Paymesh
        </a>
        <nav aria-label="Pages">
          {(Object.keys(PAGES) as Page[]).map((name) => (
            <a key={name} href={`#/${name}`} aria-current={name === page ? "page" : undefined}>
              {PAGES[name].title}
            </a>
          ))}
        </nav>
      </header>
      <main key={page}>
        <Body />
      </main>
    </div>
  );
}
