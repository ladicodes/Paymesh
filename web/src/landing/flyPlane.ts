import { gsap } from "../motion";
import { TAG_PIN } from "./Art";

const TRAIL_STEP = 5;
/** The drawing's nose already points this far above horizontal. */
const NOSE_UP = 15;
/** How far from the keyhole the plane starts to shrink, and how small it gets in it. */
const NEAR = 230;
/** Inside this distance it is already at its smallest, so it is clearly narrower than the hole all the way through the ring. */
const RING = 62;
const THREAD_SCALE = 0.25;
/** Its speed in the keyhole, against 1 elsewhere: at full speed the pass is over before anyone sees it. */
const THREAD_SPEED = 0.16;

/**
 * Sends the paper plane round the hero and back home, again and again. It loops behind the headline,
 * goes through the hole of the key where there is one, leaves on the right, comes back from the left, and waits while someone hovers it.
 */
export function flyPlane(hero: HTMLElement) {
  const plane = hero.querySelector<HTMLElement>(".a2");
  const body = plane?.querySelector("svg");
  const dots = gsap.utils.toArray<HTMLElement>(".trail", hero);
  if (!plane || !body) return () => {};

  let flight: gsap.core.Timeline | null = null;
  let wait: gsap.core.Tween | null = null;
  const key = hero.querySelector<HTMLElement>(".a6");
  const rim = hero.querySelector<HTMLElement>(".key-front");
  const keyhole = key?.querySelector(".keyhole");
  /** Where the plane has to be to sit in the keyhole, with the key at rest. */
  let hole: { x: number; y: number } | null = null;
  let brushed = false;
  let seen: { x: number; y: number }[] = [];

  const steer = () => {
    const now = { x: Number(gsap.getProperty(plane, "x")), y: Number(gsap.getProperty(plane, "y")) };
    if (hole && key) {
      // Smaller as it nears the hole, so it fits, and drawn along with the key, which bobs.
      const near = 1 - gsap.utils.clamp(0, 1, (Math.hypot(now.x - hole.x, now.y - hole.y) - RING) / (NEAR - RING));
      const pull = near * near * (3 - 2 * near);
      flight?.timeScale(1 - pull * (1 - THREAD_SPEED));
      const bob = Number(gsap.getProperty(key, "y"));
      gsap.set(body, { scale: 1 - pull * (1 - THREAD_SCALE), y: pull * bob });
      if (pull === 1 && !brushed) {
        brushed = true;
        // The plane brushes the ring, and the tag swings from it.
        gsap.fromTo(key.querySelector(".key-tag"), { rotation: 0, svgOrigin: TAG_PIN }, { keyframes: [{ rotation: -11, duration: 0.3, ease: "sine.out" }, { rotation: 0, duration: 1.8, ease: "elastic.out(1.2, 0.25)" }], svgOrigin: TAG_PIN });
      }
      gsap.set(rim, { y: bob, visibility: near > 0 ? "visible" : "hidden" });
    }
    const before = seen[0];
    if (before) {
      const [dx, dy] = [now.x - before.x, now.y - before.y];
      if (Math.hypot(dx, dy) > 300) seen = [];
      else if (Math.hypot(dx, dy) > 0.5) gsap.set(body, { rotation: (Math.atan2(dy, dx) * 180) / Math.PI + NOSE_UP, transformOrigin: "50% 50%" });
    }
    seen.unshift(now);
    seen.length = Math.min(seen.length, dots.length * TRAIL_STEP + 1);
    dots.forEach((dot, index) => {
      const spot = seen[(index + 1) * TRAIL_STEP];
      gsap.set(dot, spot ? { x: spot.x, y: spot.y, opacity: 0.75 * (1 - index / dots.length) } : { opacity: 0 });
    });
  };

  const fly = () => {
    // Measured on every trip, so a resized window gets a path that fits it.
    const width = hero.clientWidth;
    const home = { x: plane.offsetLeft, y: plane.offsetTop };
    const to = (x: number, y: number) => ({ x: x * width - home.x, y: y - home.y });
    const ring = keyhole?.getBoundingClientRect();
    const sky = plane.offsetParent!.getBoundingClientRect();
    hole = ring?.width
      ? {
          x: ring.x + ring.width / 2 - sky.x - home.x - plane.offsetWidth / 2,
          y: ring.y + ring.height / 2 - sky.y - home.y - plane.offsetHeight / 2 - Number(gsap.getProperty(key!, "y")),
        }
      : null;
    // In from below left, out over the top right of the ring
    const last = hole ? [{ x: hole.x - 125, y: hole.y + 72 }, hole, { x: hole.x + 110, y: hole.y - 76 }, to(1.12, 20)] : [to(0.7, 330), to(0.88, 190), to(1.12, 60)];
    seen = [];
    brushed = false;
    flight = gsap
      .timeline({
        onUpdate: steer,
        onComplete: () => {
          gsap.to(dots, { opacity: 0, duration: 0.4 });
          gsap.to(body, { rotation: "0_short", scale: 1, y: 0, duration: 0.6 });
          wait = gsap.delayedCall(4, fly);
        },
      })
      .to(plane, {
        duration: 6.5,
        ease: "sine.inOut",
        motionPath: {
          path: [{ x: 0, y: 0 }, to(0.3, 110), to(0.5, 250), to(0.68, 330), to(0.76, 230), to(0.67, 140), to(0.58, 240), ...last],
          curviness: 1.3,
        },
      })
      .set(plane, to(-0.16, 520))
      .to(plane, { duration: 3.4, ease: "power2.out", motionPath: { path: [to(-0.16, 520), to(0.02, 470), to(0.12, 330), { x: 0, y: 0 }], curviness: 1.3 } });
  };

  const hold = () => flight?.pause();
  const resume = () => flight?.resume();
  plane.addEventListener("pointerenter", hold);
  plane.addEventListener("pointerleave", resume);
  plane.addEventListener("focus", hold);
  plane.addEventListener("blur", resume);
  wait = gsap.delayedCall(1.2, fly);

  return () => {
    flight?.kill();
    wait?.kill();
    gsap.set([plane, body, rim, ...dots].filter(Boolean), { clearProps: "all" });
    plane.removeEventListener("pointerenter", hold);
    plane.removeEventListener("pointerleave", resume);
    plane.removeEventListener("focus", hold);
    plane.removeEventListener("blur", resume);
  };
}
