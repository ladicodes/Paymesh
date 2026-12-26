import { useConnect, useWallets, WalletReadyGate } from "@solana/kit-plugin-wallet/react";
import { useRef, useState } from "react";

import { cluster, klyroAppId } from "../config";
import { errorMessage } from "../format";
import { connectKlyro, demoIdentity, type Identity, newDemoSecretKey, parseKeypairFile, walletClient } from "../identity";
import { gsap, MOTION_OK, useGSAP } from "../motion";
import { ThemeToggle } from "./ThemeToggle";
import { MeshLand } from "../landing/MeshLand";
import { Brand } from "./Brand";
import { Icon, Logo } from "./icons";

function WalletList() {
  const wallets = useWallets(walletClient);
  const { dispatch: connect, error, isRunning } = useConnect(walletClient);
  if (wallets.length === 0) {
    return (
      <p className="no-wallet">
        No Solana wallet found in this browser. Install <a href="https://phantom.com" target="_blank" rel="noreferrer">Phantom</a>,{" "}
        <a href="https://solflare.com" target="_blank" rel="noreferrer">Solflare</a> or{" "}
        <a href="https://backpack.app" target="_blank" rel="noreferrer">Backpack</a>, then reload.
      </p>
    );
  }
  return (
    <div className="wallet-list">
      {wallets.map((wallet) => (
        <button key={wallet.name} className="wallet-option" disabled={isRunning} onClick={() => connect(wallet)}>
          {wallet.icon ? <img src={wallet.icon} alt="" width={26} height={26} /> : <Icon name="wallet" />}
          <span>{wallet.name}</span>
          <em>
            Connect <Icon name="arrow" size={15} />
          </em>
        </button>
      ))}
      {error ? <p className="error-text small">{errorMessage(error)}</p> : null}
    </div>
  );
}

function KlyroButton({ appId, onIdentity }: { appId: string; onIdentity: (identity: Identity) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="klyro-start">
      <button
        className="wallet-option"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          connectKlyro(appId)
            .then(onIdentity, (reason) => setError(errorMessage(reason)))
            .finally(() => setBusy(false));
        }}
      >
        <Brand name="klyro" size={26} />
        <span>
          Continue with Klyro
          <small>No wallet needed</small>
        </span>
        <em>
          {busy ? "Waiting…" : "Continue"} <Icon name="arrow" size={15} />
        </em>
      </button>
      {error ? <p className="error-text small">{error}</p> : null}
      <p className="or">or use a Solana wallet</p>
    </div>
  );
}

export function Connect({ onIdentity }: { onIdentity: (identity: Identity) => void }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap
          .timeline()
          .from(".connect-top", { y: -24, autoAlpha: 0 })
          .from(".connect h1, .connect-lede", { y: 40, autoAlpha: 0, stagger: 0.1 }, "-=0.4")
          .from(".connect-card", { y: 90, autoAlpha: 0, duration: 0.8, clearProps: "all" }, "-=0.4");
      });
    },
    { scope: root },
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  async function useFile(file: File) {
    try {
      onIdentity(await demoIdentity(parseKeypairFile(await file.text()), true));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="connect" ref={root}>
      <MeshLand horizon={0.48} />
      <header className="connect-top">
        <a className="connect-brand" href="#">
          <Logo size={26} /> Paymesh
        </a>
        <div className="connect-tools">
          <span className="connect-net">Solana {cluster}</span>
          <ThemeToggle />
        </div>
      </header>
      <h1>
        Decide what your
        <br /> tools can spend.
      </h1>
      <p className="connect-lede">Each tool gets a cap that Solana holds. What it doesn’t spend goes back to you.</p>
      <div className="connect-scene">
        <section className="connect-card">
          <h2>Open your vault</h2>
          <p className="muted">Pick a wallet set to {cluster}. Nothing moves until you sign.</p>
          {klyroAppId ? <KlyroButton appId={klyroAppId} onIdentity={onIdentity} /> : null}
        <WalletReadyGate client={walletClient} fallback={<p className="muted">Looking for wallets…</p>}>
          <WalletList />
        </WalletReadyGate>

        {cluster === "localnet" ? (
          <>
            <div className="divider">
              <span>or, for local development</span>
            </div>
            <div className="demo-actions">
              <button className="block" onClick={() => fileInput.current?.click()}>
                Use a keypair file
              </button>
              <button className="ghost block" onClick={async () => onIdentity(await demoIdentity(await newDemoSecretKey(), true))}>
                Generate a throwaway wallet
              </button>
            </div>
            <p className="hint">Local chain only. The key is kept in this browser, so never use one that holds real funds.</p>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void useFile(file);
              }}
            />
            {error ? <p className="error-text small">{error}</p> : null}
          </>
        ) : null}
        </section>
      </div>
    </div>
  );
}
