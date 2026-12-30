import { useEffect, useRef, useState } from "react";

import type { MintInfo } from "../chain";
import { formatUnits } from "../format";
import { CappedKey, Coin, Plane } from "../landing/Art";
import { gsap, MOTION_OK, useGSAP } from "../motion";
import type { Moment } from "../moment";
import { Tick } from "./Tick";
import { Water } from "./Water";

const COINS = 6;
const SHOWN_MS = 3_400;

/**
 * The landing page's story, told with the real numbers: coins fall from the vault into a session, or the plane
 * brings back what a session did not spend. It plays over the page and never takes a click.
 */
export function MoneyMove({ moment, mint, onDone }: { moment: Moment; mint: MintInfo; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState(false);
  const locking = moment.kind === "locked";
  const money = (units: number) => formatUnits(BigInt(units), mint.decimals, 2);
  const [before, after] = moment.free.map(Number) as [number, number];
  const most = Math.max(before, after, 1);
  const [cap, amount] = [Number(moment.cap), Number(moment.amount)];
  const held = locking ? [cap - amount, cap] : [cap, 0];
  const names = moment.sessions.length === 1 ? `Session #${moment.sessions[0]}` : `${moment.sessions.length} sessions`;

  useEffect(() => {
    if (!window.matchMedia(MOTION_OK).matches) return onDone();
    const start = setTimeout(() => setMoved(true), 420);
    const end = setTimeout(onDone, SHOWN_MS);
    return () => {
      clearTimeout(start);
      clearTimeout(end);
    };
  }, [moment]);

  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        const box = (name: string) => root.current!.querySelector<HTMLElement>(name)!.getBoundingClientRect();
        const [vault, session] = [box(".move-vault"), box(".move-session")];
        const across = session.left + session.width / 2 - (vault.left + vault.width / 2);
        const arc = [{ x: 0, y: 0 }, { x: across / 2, y: -86 }, { x: across, y: 0 }];
        gsap.from(root.current, { y: 40, autoAlpha: 0, duration: 0.35 });
        gsap.to(root.current, { y: 20, autoAlpha: 0, duration: 0.3, delay: SHOWN_MS / 1000 - 0.35 });
        if (locking) {
          gsap.fromTo(".move-coin", { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, duration: 0.15, stagger: 0.09, delay: 0.4 });
          gsap.to(".move-coin", { duration: 0.75, delay: 0.4, stagger: 0.09, ease: "power1.inOut", rotation: 360, motionPath: { path: arc, curviness: 1.3 } });
          gsap.to(".move-coin", { autoAlpha: 0, scale: 0.4, duration: 0.15, stagger: 0.09, delay: 1.1 });
        } else if (amount > 0) {
          gsap
            .timeline({ delay: 0.35 })
            .set(".move-plane", { x: across, autoAlpha: 1 })
            .to(".move-plane", { duration: 1.15, ease: "power1.inOut", motionPath: { path: [...arc].reverse(), curviness: 1.3 } })
            .to(".move-plane", { autoAlpha: 0, scale: 0.3, duration: 0.2 });
          gsap.fromTo(".move-vault", { scale: 1 }, { scale: 1.05, duration: 0.14, delay: 1.5, repeat: 1, yoyo: true });
        }
      });
    },
    { scope: root },
  );

  return (
    <div className="move" ref={root} aria-hidden>
      <div className="move-tile move-vault">
        <Water level={(moved ? after : before) / most} />
        <small>Free in your vault</small>
        <strong>
          <Tick value={moved ? after : before} format={money} duration={1.4} />
        </strong>
      </div>
      <div className="move-tile move-session">
        <Water level={cap > 0 ? held[moved ? 1 : 0]! / cap : 0} />
        <small>{names}</small>
        <strong>
          <Tick value={held[moved ? 1 : 0]!} format={money} duration={1.1} />
        </strong>
        {moment.dry ? (
          <span className={moved ? "move-key spent" : "move-key"}>
            <CappedKey cap={`$${money(cap)}`} />
          </span>
        ) : null}
      </div>
      {locking ? (
        Array.from({ length: COINS }, (_, index) => (
          <span key={index} className="move-coin">
            <Coin glyph="$" tone="gold" />
          </span>
        ))
      ) : (
        <span className="move-plane">
          <Plane />
        </span>
      )}
      <p>
        {locking
          ? `${money(amount)} ${mint.label} locked for ${names}`
          : moment.dry
            ? `${names} used its cap, so its key has stopped`
            : `${formatUnits(moment.amount, mint.decimals)} ${mint.label} came back unspent`}
      </p>
    </div>
  );
}
