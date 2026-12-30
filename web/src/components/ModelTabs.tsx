import { useEffect, useRef, useState } from "react";

import { Brand, brandOf } from "./Brand";
import { Icon } from "./icons";

/** One row of models. When they do not all fit, the row fades at the end that hides some and shows an arrow there. */
export function ModelTabs({ models, value, hidden, onChange }: { models: string[]; value: string; hidden: boolean; onChange: (model: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLButtonElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  function measure() {
    const { scrollLeft, scrollWidth, clientWidth } = row.current!;
    const [left, right] = [scrollLeft > 1, scrollWidth - clientWidth - scrollLeft > 1];
    setMore((was) => (was.left === left && was.right === right ? was : { left, right }));
  }

  useEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row.current!);
    return () => observer.disconnect();
  }, [models.join()]);

  useEffect(() => {
    shown.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [value]);

  // For a mouse, which cannot swipe. The keyboard reaches every model with Tab.
  const arrow = (side: "left" | "right") =>
    more[side] ? (
      <button type="button" className={`chat-models-more ${side}`} tabIndex={-1} aria-label={side === "left" ? "Earlier models" : "More models"} onClick={() => row.current!.scrollBy({ left: row.current!.clientWidth * (side === "left" ? -0.7 : 0.7), behavior: "smooth" })}>
        <Icon name="next" size={18} />
      </button>
    ) : null;

  return (
    <div className="chat-models" hidden={hidden}>
      <div ref={row} className={`chat-models-row${more.left ? " more-left" : ""}${more.right ? " more-right" : ""}`} role="group" aria-label="Model" onScroll={measure}>
        {models.map((alias) => {
          const brand = brandOf(alias);
          return (
            <button key={alias} aria-pressed={alias === value} ref={alias === value ? shown : null} onClick={() => onChange(alias)}>
              {brand ? <Brand name={brand} size={20} /> : null} {alias}
            </button>
          );
        })}
      </div>
      {arrow("left")}
      {arrow("right")}
    </div>
  );
}
