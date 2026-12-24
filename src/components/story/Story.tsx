"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { MountainStill } from "@/components/mountain/MountainStill";
import type { Wrap } from "@/lib/types";
import { CardFace } from "./CardFace";
import { cardsOf, progressAt, type Hold } from "./model";
import { Progress, type ProgressHandle } from "./Progress";
import { SummitShare } from "./SummitShare";
import { reportTyped } from "./typed-name";
import { useReducedMotion } from "./use-reduced-motion";

const Mountain = dynamic(() => import("@/components/mountain/Mountain").then((module) => module.Mountain), { ssr: false });

export function Story({ wrap }: { wrap: Wrap }) {
  const reduced = useReducedMotion();
  const { login } = wrap.facts;
  useEffect(() => reportTyped(login), [login]);
  // A different tree per mode, so switching the setting mid-visit leaves no half-played animation behind.
  return <StoryView key={reduced ? "still" : "moving"} wrap={wrap} reduced={reduced} />;
}

export function StoryView({ wrap, reduced }: { wrap: Wrap; reduced: boolean }) {
  const { facts } = wrap;
  const cards = cardsOf(wrap);
  const root = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  // Only a quiz keeps the answer secret. With one repo, or without movement, there is none.
  const solvedRef = useRef(reduced || (facts.facts.find(({ id }) => id === "repo")?.bars?.length ?? 0) < 2);
  const bar = useRef<ProgressHandle>(null);

  useGSAP(
    () => {
      gsap.registerPlugin(ScrollTrigger, SplitText);
      const scenes = gsap.utils.toArray<HTMLElement>(".scene");
      let holds: Hold[] = [];

      const measure = () => {
        holds = scenes.map((scene) => {
          const from = scene.getBoundingClientRect().top + window.scrollY;
          return { from, to: from + Math.max(0, scene.offsetHeight - window.innerHeight) };
        });
      };
      const follow = (scroll: number, duration: number) =>
        gsap.to(progressRef, {
          current: progressAt(scroll, holds),
          duration,
          ease: "power2.out",
          overwrite: true,
          onUpdate: () => bar.current?.show(progressRef.current),
        });

      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: reduce)", () => {
        ScrollTrigger.create({
          trigger: root.current,
          start: "top top",
          end: "bottom bottom",
          onRefresh: (self) => (measure(), bar.current?.show(progressAt(self.scroll(), holds))),
          onUpdate: (self) => bar.current?.show(progressAt(self.scroll(), holds)),
        });
      });
      media.add("(prefers-reduced-motion: no-preference)", () => {
        ScrollTrigger.create({
          trigger: root.current,
          start: "top top",
          end: "bottom bottom",
          onRefresh: (self) => (measure(), follow(self.scroll(), 0.01)),
          onUpdate: (self) => follow(self.scroll(), 0.9),
        });

        for (const scene of scenes) playCard(scene);
      });
    },
    { scope: root },
  );

  return (
    <div className="story" ref={root} data-still={reduced ? "" : undefined}>
      {!reduced && (
        <div className="story-stage" aria-hidden="true">
          <MountainStill heights={facts.heights} week={cards[0]?.week ?? 0} className="still" />
          <Mountain
            heights={facts.heights}
            stops={cards.map(({ id, week, fact }) => ({ id, week, values: fact.values }))}
            progressRef={progressRef}
            solvedRef={solvedRef}
            avatarUrl={facts.avatarUrl}
            className="mountain"
          />
        </div>
      )}
      <Link href="/" className="wordmark">
        Commit Climb
      </Link>
      <Progress cards={cards} ref={bar} />
      <main>
        <h1 className="sr-only">
          {facts.login}’s {facts.year} on GitHub
        </h1>
        {cards.map((card, i) => (
          <section key={card.id} id={card.id} className="scene" aria-labelledby={`${card.id}-title`} tabIndex={-1}>
            {reduced && (
              <div className="scene-still" aria-hidden="true">
                <MountainStill heights={facts.heights} week={card.week} className="still" />
              </div>
            )}
            <div className="scene-hold">
              <CardFace card={card} avatarUrl={facts.avatarUrl} next={cards[i + 1]?.id ?? "poster"} first={i === 0} quiz={!reduced} onSolve={() => (solvedRef.current = true)} />
            </div>
          </section>
        ))}
        <Finish wrap={wrap} />
      </main>
    </div>
  );
}

/** The poster and the ways to share it. */
function Finish({ wrap: { facts } }: { wrap: Wrap }) {
  return (
    <section className="finish" id="poster" aria-labelledby="poster-title" tabIndex={-1}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the exact size, and made per person */}
      <img
        className="poster"
        src={`/${facts.login}/poster`}
        width={1080}
        height={1350}
        loading="lazy"
        alt={`Poster with ${facts.login}’s ${facts.year} title and numbers`}
      />
      <div>
        <h2 id="poster-title">That’s a wrap!</h2>
        <p className="lead">Show it off. Then look up your friends.</p>
        <SummitShare login={facts.login} year={facts.year} />
      </div>
    </section>
  );
}

/** The card pops in, then its number counts up, its bars grow and its extras jump out. Plays once. */
function playCard(scene: HTMLElement) {
  const all = (selector: string) => scene.querySelectorAll<HTMLElement>(selector);
  const show = gsap.timeline({ scrollTrigger: { trigger: scene, start: "top 45%", once: true } });
  // Never hidden with visibility: a link that has not appeared yet must still take keyboard focus.
  show.from(all(".card"), { y: 90, scale: 0.86, rotation: -5, opacity: 0, duration: 0.8, ease: "back.out(1.7)" });

  for (const number of all("[data-count]")) {
    const end = Number(number.dataset.count);
    const plus = number.textContent?.endsWith("+") ? "+" : "";
    const shown = { value: 0 };
    const write = () => (number.textContent = Math.round(shown.value).toLocaleString("en-US") + plus);
    show.to(shown, { value: end, duration: 1.1, ease: "power3.out", onUpdate: write }, 0.2);
  }
  if (all(".bar i").length) show.from(all(".bar i"), { scaleX: 0, duration: 0.9, stagger: 0.12, ease: "back.out(1.4)" }, 0.45);
  if (all(".clock i").length) {
    show.from(all(".clock i"), { scaleY: 0, duration: 0.5, stagger: 0.03, ease: "back.out(2)" }, 0.35);
  }
  if (all(".buddy").length) show.from(all(".buddy"), { scale: 0, rotation: -90, duration: 0.8, ease: "back.out(2)" }, 0.3);
  if (all(".stickers .sticker").length) {
    show.from(all(".stickers .sticker"), { scale: 0, duration: 0.5, stagger: 0.15, ease: "back.out(2.4)" }, 1);
  }
  if (all(".star").length) {
    show.from(all(".star"), { scale: 0, rotation: -160, duration: 0.6, stagger: 0.035, ease: "back.out(3)" }, 0.35);
  }
  if (all(".badge").length) {
    show.from(all(".badge"), { scale: 0, rotation: 200, duration: 1, ease: "back.out(1.6)" }, 0.3);
    const title = SplitText.create(all("[data-letters]"), { type: "words,chars" });
    show.from(title.chars, { yPercent: 80, scale: 0, opacity: 0, duration: 0.5, stagger: 0.025, ease: "back.out(2.6)" }, 0.6);
    show.fromTo(
      all(".confetti i"),
      { x: 0, y: 0, opacity: 1 },
      {
        x: () => gsap.utils.random(-420, 420),
        y: () => gsap.utils.random(-380, 260),
        rotation: () => gsap.utils.random(-540, 540),
        opacity: 0,
        duration: 2.4,
        stagger: 0.012,
        ease: "power3.out",
      },
      0.7,
    );
  }
}
