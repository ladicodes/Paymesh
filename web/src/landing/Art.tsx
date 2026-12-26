import { useId, useRef } from "react";

import { gsap, MOTION_OK, useGSAP } from "../motion";

// Original Paymesh illustrations, drawn inline so they follow the palette and need no image files.
const INK = "#0b1230";

type Mood = "happy" | "awake";

const BODY = "M68 52C38 64 21 92 23 118c2 24 27 36 75 36s73-12 75-36c2-26-15-54-45-66Z";
const TOP = "M70 52C62 38 48 30 52 17c7-10 18 2 24-3 7-10 15 1 22-6 7 7 15-4 22 6 6 5 17-7 24 3 4 13-10 21-18 35Z";
const SHOULDER = "170 106";

/**
 * Purl, the Paymesh purse: knitted from the same mesh as the hills, with its coins showing through.
 * It waves now and then, and whenever a pointer reaches it.
 */
export function Purl({ mood = "awake", holdsKey = false, className = "" }: { mood?: Mood; holdsKey?: boolean; className?: string }) {
  const root = useRef<SVGSVGElement>(null);
  const id = useId();
  useGSAP(
    (_, contextSafe) => {
      const svg = root.current!;
      const media = gsap.matchMedia(svg);
      media.add(MOTION_OK, () => {
        const wave = gsap
          .timeline({ repeat: -1, repeatDelay: gsap.utils.random(2.5, 5), delay: gsap.utils.random(0.6, 2) })
          .to(".purl-arm", { rotation: -26, svgOrigin: SHOULDER, duration: 0.22, ease: "sine.inOut" })
          .to(".purl-arm", { rotation: 16, svgOrigin: SHOULDER, duration: 0.24, repeat: 5, yoyo: true, ease: "sine.inOut" })
          .to(".purl-arm", { rotation: 0, svgOrigin: SHOULDER, duration: 0.3, ease: "sine.out" })
          // The gathered top flops along, and the coins hop
          .to(".purl-top", { rotation: 5, svgOrigin: "98 54", duration: 0.24, repeat: 5, yoyo: true, ease: "sine.inOut" }, 0.1)
          .to(".purl-coins circle", { y: -7, duration: 0.17, stagger: { each: 0.05, repeat: 1, yoyo: true }, ease: "power2.out" }, 0.15);
        // A timeline, so the pause falls between blinks and never on closed eyes
        gsap
          .timeline({ repeat: -1, repeatDelay: gsap.utils.random(2.6, 4.2), delay: 1 })
          .to(".purl-eyes", { scaleY: 0.1, transformOrigin: "50% 50%", duration: 0.08, repeat: 1, yoyo: true });
        const hello = contextSafe!(() => {
          if (wave.time() === 0 || wave.time() >= wave.duration()) wave.restart();
        });
        svg.addEventListener("pointerenter", hello);
        return () => svg.removeEventListener("pointerenter", hello);
      });
      return () => media.revert();
    },
    { scope: root },
  );
  return (
    <svg ref={root} viewBox="-14 -4 252 176" className={className} aria-hidden fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <clipPath id={`${id}b`}>
          <path d={BODY} />
        </clipPath>
        <radialGradient id={`${id}f`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(98 100) scale(56 36)">
          <stop offset=".62" stopColor="#000" />
          <stop offset="1" stopColor="#fff" />
        </radialGradient>
        {/* The weave thins out behind the face, so the face stays readable at any size */}
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="170">
          <rect width="200" height="170" fill={`url(#${id}f)`} />
        </mask>
      </defs>
      <ellipse cx="74" cy="156" rx="14" ry="8" fill="#2f54eb" />
      <ellipse cx="122" cy="156" rx="14" ry="8" fill="#2f54eb" />
      <path d="M27 110 4 128" stroke="var(--limb)" />
      <circle cx="0" cy="131" r="8" fill="#8fb4ff" />
      <g className="purl-arm">
        {holdsKey ? (
          <>
            <path d="M170 106 198 82" stroke="var(--limb)" />
            <g transform="rotate(18 200 60)">
              <path d="M200 60V18M200 22h12M200 34h9" strokeWidth="13" />
              <path d="M200 60V18M200 22h12M200 34h9" stroke="#ffc93d" strokeWidth="6" />
              <circle cx="200" cy="68" r="13" fill="#ffc93d" />
              <circle cx="200" cy="68" r="4" fill={INK} stroke="none" />
            </g>
          </>
        ) : (
          <>
            <path d="M170 106 200 80" stroke="var(--limb)" />
            <circle cx="203" cy="75" r="8" fill="#8fb4ff" />
          </>
        )}
      </g>
      <g className="purl-top">
        <path d={TOP} fill="#8fb4ff" />
        <path d="M80 46 72 24M98 46V20M116 46l8-22" stroke="#2f54eb" strokeWidth="3.5" />
      </g>
      <path d={BODY} fill="#eef4ff" stroke="none" />
      <g clipPath={`url(#${id}b)`}>
        <g className="purl-coins" fill="#ffc93d" stroke="#b97f00" strokeWidth="3">
          <circle cx="60" cy="138" r="14" />
          <circle cx="136" cy="138" r="14" />
          <circle cx="86" cy="143" r="14" />
          <circle cx="111" cy="143" r="14" />
          <circle cx="37" cy="134" r="14" />
          <circle cx="160" cy="134" r="14" />
        </g>
        <g stroke="#4d7dfb" strokeWidth="3.2" mask={`url(#${id}m)`}>
          <path d="M40 72q58 20 116 0M24 98q74 26 148 0M22 124q76 26 152 0" />
          <path d="M76 52C48 80 40 116 52 154M89 54c-14 30-18 66-13 100M107 54c14 30 18 66 13 100M120 52c28 28 36 64 24 102" />
        </g>
      </g>
      <path d={BODY} />
      <path d="M67 53q31 10 62 0" strokeWidth="14" />
      <path d="M67 53q31 10 62 0" stroke="#ffc93d" strokeWidth="6.5" />
      <ellipse cx="58" cy="110" rx="9" ry="5.5" fill="#ff9db0" stroke="none" />
      <ellipse cx="138" cy="110" rx="9" ry="5.5" fill="#ff9db0" stroke="none" />
      {mood === "awake" ? (
        <g stroke="none" fill={INK} className="purl-eyes">
          <ellipse cx="80" cy="95" rx="7" ry="9.5" />
          <ellipse cx="116" cy="95" rx="7" ry="9.5" />
          <circle cx="82.5" cy="91.5" r="2.7" fill="#fff" />
          <circle cx="118.5" cy="91.5" r="2.7" fill="#fff" />
        </g>
      ) : (
        <path d="M71 97c3-9 15-9 18 0M107 97c3-9 15-9 18 0" />
      )}
      <path d="M89 109c4 8 14 8 18 0" />
    </svg>
  );
}

const COINS = {
  gold: { face: "#ffc93d", rim: "#e2a400" },
  green: { face: "#5fd08f", rim: "#12a150" },
  white: { face: "#ffffff", rim: "#d5dcec" },
  blue: { face: "#8fb0ff", rim: "#2f54eb" },
} as const;

export function Coin({ glyph, tone, className = "" }: { glyph: string; tone: keyof typeof COINS; className?: string }) {
  const { face, rim } = COINS[tone];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <circle cx="50" cy="50" r="46" fill={rim} stroke={INK} strokeWidth="4" />
      <circle cx="50" cy="50" r="37" fill={face} stroke={INK} strokeWidth="2.5" strokeDasharray="1 5" strokeLinecap="round" />
      <path d="M22 40c3-8 7-13 14-17" stroke="#fff" strokeWidth="6" strokeLinecap="round" fill="none" />
      <text x="50" y="52" textAnchor="middle" dominantBaseline="central" fontSize={glyph.length > 1 ? 28 : 46} fontWeight="700" fill={INK}>
        {glyph}
      </text>
    </svg>
  );
}

const KEY = "M113 54H270q12 0 18 8l6 8-6 8q-6 8-18 8h-2v22q0 7-7 7h-9q-7 0-7-7V86h-9v13q0 7-7 7h-9q-7 0-7-7V86H113A48 48 0 1 1 113 54ZM68 44a26 26 0 1 0 0 52a26 26 0 1 0 0-52Z";

function KeyShape() {
  return (
    <g className="key-body">
      <path d={KEY} fill="#ffc93d" fillRule="evenodd" />
      <path d="M126 66H262" stroke="#fff" strokeWidth="6" opacity=".75" />
      <path d="M32 62c4-14 13-22 25-26" stroke="#fff" strokeWidth="7" />
    </g>
  );
}

/** The far side of the key's ring, laid over the plane as it flies through. The cut runs through the hole's middle. */
export function KeyRim() {
  const clip = useId();
  return (
    <svg viewBox="0 0 300 226" aria-hidden fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <clipPath id={clip}>
        <path d="M-78-66 214 206 487-86 195-358Z" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <KeyShape />
      </g>
    </svg>
  );
}

/** An API key with its cap tied to it. */
export function CappedKey({ cap = "$20.00", className = "" }: { cap?: string; className?: string }) {
  return (
    <svg viewBox="0 0 300 226" className={className} aria-hidden fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <KeyShape />
      <circle className="keyhole" cx="68" cy="70" r="26" stroke="none" />
      <g className="key-tag">
      <path d="M66 126H190q14 0 14 14v66q0 14-14 14H66q-6 0-10-4L36 196q-5-5-5-11v-24q0-6 5-11l20-20q4-4 10-4Z" fill="#fff" />
      <circle cx="58" cy="173" r="8" fill="#2f54eb" stroke={INK} strokeWidth="4" />
      <path d="M58 165c-14-20-12-49 10-69" stroke={INK} strokeWidth="9" />
      <path d="M58 171c-15-24-12-55 10-76" stroke="#fff" strokeWidth="3.5" />
      <g stroke="none">
        <text x="82" y="161" fontSize="17" fontWeight="500" fill="#55607f">
          Session cap
        </text>
        <text x="82" y="195" fontSize={cap.length > 7 ? 205 / cap.length : 31} fontWeight="600" fill={INK}>
          {cap}
        </text>
      </g>
      </g>
    </svg>
  );
}

/** Where the string goes through the ring, which the tag swings from. */
export const TAG_PIN = "68 95";

/** A new key falling into place, its tag swinging until it settles. */
export function DroppedKey({ cap }: { cap: string }) {
  const root = useRef<HTMLSpanElement>(null);
  useGSAP(
    () => {
      gsap.matchMedia().add(MOTION_OK, () => {
        gsap.from(root.current, { y: -190, rotation: -14, autoAlpha: 0, duration: 0.65, delay: 0.15, ease: "bounce.out" });
        gsap.fromTo(".key-tag", { rotation: 34, svgOrigin: TAG_PIN }, { rotation: 0, svgOrigin: TAG_PIN, duration: 1.7, delay: 0.4, ease: "elastic.out(1.1, 0.28)" });
      });
    },
    { scope: root },
  );
  return (
    <span className="dropped-key" ref={root} aria-hidden>
      <CappedKey cap={cap} />
    </span>
  );
}

export function Plane({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 130 64" className={className} aria-hidden stroke={INK} strokeWidth="3" strokeLinejoin="round">
      <path d="M4 6 126 14 40 34Z" fill="#fff" />
      <path d="M126 14 40 34l-6 24 16-13Z" fill="#8fb4ff" />
      <path d="M126 14 50 45l16 15Z" fill="#dce5ff" />
    </svg>
  );
}

/** A till that prints the settlement receipt. */
export function Till({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 190" className={className} aria-hidden stroke={INK} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
      <path d="M42 80V6h56v74Z" fill="#fff" />
      <path d="M54 24h32M54 38h32M54 52h20" fill="none" />
      <path d="M30 72h80c10 0 14 6 16 16l8 76c1 12-6 20-18 20H24c-12 0-19-8-18-20l8-76c2-10 6-16 16-16Z" fill="#5b7bff" />
      <path d="M34 78h72" strokeWidth="9" />
      <rect x="28" y="92" width="84" height="44" rx="10" fill="#fff" />
      <path d="M46 111h10M84 111h10M64 119c3 5 9 5 12 0" fill="none" />
      <g fill="#fff" strokeWidth="4">
        <rect x="28" y="148" width="22" height="12" rx="6" />
        <rect x="59" y="148" width="22" height="12" rx="6" />
        <rect x="90" y="148" width="22" height="12" rx="6" fill="#ffc93d" />
      </g>
    </svg>
  );
}
