import { useState } from "react";

import type { SessionView } from "../chain";
import { deployment } from "../config";
import { type AppData, isActive } from "../context";
import { useSessionUsage } from "../hooks";
import { Icon } from "./icons";

/** Share of a cap after which people are told. The relayer ends a session at 95%, so this leaves time to act. */
export const LOW_SHARE = 0.8;
const POLL_MS = 15_000;

const seenKey = (session: SessionView) => `paymesh.low.${session.address}.${session.data.reservedAmount}`;

function Warning({ session, onTopUp, onOpen }: { session: SessionView; onTopUp: (session: SessionView) => void; onOpen: () => void }) {
  const { usage } = useSessionUsage(session, true, POLL_MS);
  const [hidden, setHidden] = useState<string | null>(() => sessionStorage.getItem(seenKey(session)));
  const cap = Number(session.data.reservedAmount);
  const share = usage && cap > 0 ? usage.pending / cap : 0;
  const mark = seenKey(session);
  if (share < LOW_SHARE || hidden === mark) return null;
  return (
    <div className="banner warn" role="status">
      <span>
        <b>
          Session #{String(session.data.sessionId)} has used {Math.min(100, Math.floor(share * 100))}% of its cap.
        </b>{" "}
        Its key stops when the cap runs out.
      </span>
      {deployment?.topUp ? (
        <button className="small primary" onClick={() => onTopUp(session)}>
          Top up
        </button>
      ) : (
        <button className="small primary" onClick={onOpen}>
          Open another
        </button>
      )}
      <button
        className="icon-button"
        aria-label="Hide this warning"
        onClick={() => {
          sessionStorage.setItem(mark, mark);
          setHidden(mark);
        }}
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

/** Watches every open session this browser has a key for, on whichever page is showing. */
export function LowBudget({ app, onTopUp, onOpen }: { app: AppData; onTopUp: (session: SessionView) => void; onOpen: () => void }) {
  return (
    <>
      {app.sessions.filter(isActive).map((session) => (
        <Warning key={`${session.address}.${session.data.reservedAmount}`} session={session} onTopUp={onTopUp} onOpen={onOpen} />
      ))}
    </>
  );
}
