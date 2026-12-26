import { useEffect, useRef, useState } from "react";

import { gsap, MOTION_OK } from "../motion";

/** A number that counts to its new value when it changes. `from` makes it count once as it appears, too. */
export function Tick({ value, from, format, duration = 0.9 }: { value: number; from?: number; format: (value: number) => string; duration?: number }) {
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef({ value: from ?? value });
  const latest = useRef(format);
  latest.current = format;
  // Written once by React; from then on only the tween below touches the text.
  const [first] = useState(() => format(from ?? value));
  useEffect(() => {
    const write = () => void (node.current!.textContent = latest.current(Math.round(shown.current.value)));
    if (!window.matchMedia(MOTION_OK).matches) {
      shown.current.value = value;
      return write();
    }
    const tween = gsap.to(shown.current, { value, duration: shown.current.value === value ? 0 : duration, ease: "power2.out", onUpdate: write, onComplete: write });
    return () => void tween.kill();
  }, [value, duration]);
  return <span ref={node}>{first}</span>;
}
