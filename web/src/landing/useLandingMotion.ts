import type { RefObject } from "react";

import { flyPlane } from "./flyPlane";
import { gsap, MOTION_OK, ScrollTrigger, useGSAP } from "../motion";

/** Every landing page animation that is not tied to one component's state. */
export function useLandingMotion(root: RefObject<HTMLDivElement | null>) {
  useGSAP(
    () => {
      const media = gsap.matchMedia(root);

      media.add(MOTION_OK, () => {
        const all = (selector: string) => gsap.utils.toArray<HTMLElement>(selector, root.current);

        // Hero entrance
        gsap
          .timeline()
          .from(".l-nav-in", { y: -30, autoAlpha: 0, clearProps: "all" })
          .from(".hero h1 .line > span", { yPercent: 115, duration: 0.95, stagger: 0.1, ease: "power4.out" }, "-=0.5")
          .from(".hero-copy > p, .hero .ctas > *", { y: 24, autoAlpha: 0, stagger: 0.08, clearProps: "all" }, "-=0.6")
          .from(".stage", { y: 90, autoAlpha: 0, duration: 0.9, clearProps: "all" }, "-=0.6")
          .from(".stage .phone", { y: 170, duration: 1, stagger: 0.09, clearProps: "transform" }, "-=0.75");

        const landPlane = flyPlane(root.current!.querySelector<HTMLElement>(".hero")!);

        // Sections rise as they are reached, once
        const rise = (targets: string, vars: gsap.TweenVars = {}) => {
          for (const group of all(targets)) {
            gsap.from(group.children, { y: 34, autoAlpha: 0, stagger: 0.07, clearProps: "all", scrollTrigger: { trigger: group, start: "top 86%", once: true }, ...vars });
          }
        };
        rise(".settle-head");
        rise(".settle-board", { y: 60, stagger: 0.12 });
        rise(".tools", { stagger: 0.05 });
        rise(".how-head");
        rise(".extras");
        rise(".dev", { y: 50, stagger: 0.15 });
        rise(".help", { stagger: 0.12 });
        rise(".foot-top");

        // Below the hero nothing plays once and freezes: it either follows the scroll, both ways, or keeps moving.
        const follow = (trigger: Element, start = "top bottom", end = "bottom top") => ({ trigger, start, end, scrub: 0.6 });
        for (const proof of all(".proof")) {
          gsap.fromTo(proof.querySelector(".phone"), { y: 170 }, { y: -30, ease: "none", scrollTrigger: follow(proof) });
        }
        // Tools circle the vault and never reach it
        for (const arm of all(".arm")) {
          const at = Number(arm.dataset.at);
          const turn = arm.classList.contains("near") ? -360 : 360;
          const duration = turn < 0 ? 26 : 40;
          gsap.fromTo(arm, { rotation: at }, { rotation: at + turn, duration, ease: "none", repeat: -1 });
          gsap.fromTo(arm.firstElementChild, { rotation: -at }, { rotation: -at - turn, duration, ease: "none", repeat: -1 });
        }
        gsap.to(".orbit-face", { y: -12, duration: 2.4, ease: "sine.inOut", repeat: -1, yoyo: true });
        const finale = root.current!.querySelector(".finale")!;
        gsap.from(".finale h2", { scale: 0.72, y: 70, ease: "none", scrollTrigger: { ...follow(finale, "top 90%", "center 60%") } });
        gsap.to(".finale-face", { y: -16, duration: 1.9, ease: "sine.inOut", repeat: -1, yoyo: true });

        // Text settles into place after the web font loads, which moves every trigger below it
        void document.fonts.ready.then(() => ScrollTrigger.refresh());
        return landPlane;
      });

      // Hero objects exist only on wide screens
      media.add(`${MOTION_OK} and (min-width: 1200px)`, () => {
        const art = gsap.utils.toArray<HTMLElement>(".art:not(.a2, .key-front)", root.current);
        art.forEach((item, index) => {
          gsap.from(item, { scale: 0, autoAlpha: 0, duration: 0.8, delay: 0.5 + index * 0.07, ease: "back.out(1.8)" });
          gsap.to(item, { y: index % 2 ? 14 : -14, duration: 2.6 + (index % 3) * 0.6, ease: "sine.inOut", repeat: -1, yoyo: true });
        });
        const hero = root.current!.querySelector<HTMLElement>(".hero")!;
        const x = gsap.quickTo(".hero-art", "x", { duration: 0.9 });
        const y = gsap.quickTo(".hero-art", "y", { duration: 0.9 });
        const follow = (event: PointerEvent) => {
          x((event.clientX / window.innerWidth - 0.5) * -26);
          y((event.clientY / window.innerHeight - 0.5) * -18);
        };
        hero.addEventListener("pointermove", follow);
        // The key turns once, as in a lock
        const key = hero.querySelector<HTMLElement>(".a6")!;
        const turn = gsap.timeline({ paused: true }).fromTo(
          hero.querySelectorAll(".a6 .key-body, .key-front .key-body"),
          { scaleY: 1, svgOrigin: "68 70" },
          { keyframes: { scaleY: [1, -1, 1] }, svgOrigin: "68 70", duration: 0.8, ease: "power1.inOut" },
        );
        const turnKey = () => void (turn.isActive() || turn.restart());
        key.addEventListener("pointerenter", turnKey);
        key.addEventListener("focus", turnKey);
        return () => {
          hero.removeEventListener("pointermove", follow);
          key.removeEventListener("pointerenter", turnKey);
          key.removeEventListener("focus", turnKey);
        };
      });

      return () => media.revert();
    },
    { scope: root },
  );
}
