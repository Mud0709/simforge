"use client";

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";

import { G, type Throw, throwBall, whatHappened } from "@/lib/home/launch";
import { sliderAt } from "@/lib/workspace/slider";
import { useSize } from "@/lib/workspace/useSize";
import { LaunchStage } from "./animation/LaunchStage";

/** The throw the page opens on, already landed. */
const FIRST = throwBall(20, 30);

/**
 * The top of the home page: a small simulator as wide as the screen, with the page's heading
 * (`children`) in its sky. The picture keeps the path clear of the heading, however tall it is.
 */
export function HomeLauncher({ children }: { children?: ReactNode }) {
  const [sky, { height: heading }] = useSize<HTMLDivElement>({ width: 0, height: 0 });
  const [speed, setSpeed] = useState(FIRST.speed);
  const [angle, setAngle] = useState(FIRST.angle);
  const [now, setNow] = useState<Throw>(FIRST);
  const [before, setBefore] = useState<Throw | null>(null);
  const [sample, setSample] = useState(FIRST.t.length - 1);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const last = now.t.length - 1;
  const landed = sample === last;
  const aiming = now.speed !== speed || now.angle !== angle;

  function launch(e: FormEvent) {
    e.preventDefault();
    cancelAnimationFrame(frame.current);
    const next = throwBall(speed, angle);
    const end = next.t.length - 1;
    // The same throw again is a replay, still compared with the one before it.
    if (aiming) setBefore(now);
    setNow(next);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setSample(end);
      return;
    }
    setSample(0);
    const flight = next.t[end]!;
    const start = performance.now();
    const step = (at: number) => {
      const done = Math.min((1.5 * (at - start)) / 1000 / flight, 1);
      setSample(Math.max(0, Math.round(done * end)));
      if (done < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }

  const aim = (a: { speed: number; angle: number }) => {
    cancelAnimationFrame(frame.current);
    setSample(last);
    setSpeed(Math.min(30, Math.max(5, a.speed)));
    setAngle(Math.min(85, Math.max(5, a.angle)));
  };

  return (
    <form className="home-hero" onSubmit={launch} aria-label="Launch a ball">
      <div className="home-scene">
        <div className="home-sky" ref={sky}>
          {children}
        </div>
        <LaunchStage
          night
          clear={heading}
          label={aiming ? "A cannon, aimed with the two settings" : "The ball's path"}
          title="Drag the arrow or use the sliders to aim"
          launch={{ speed, angle, height: 0, gravity: G }}
          flight={
            aiming
              ? null
              : {
                  t: now.t,
                  x: now.x,
                  y: now.y,
                  sample,
                  landed,
                  range: now.range,
                  maxHeight: now.maxHeight,
                }
          }
          before={aiming ? now : before}
          onAim={aim}
        />
      </div>
      <div className="launcher-controls">
        <button type="submit">Launch</button>
        <label>
          <span>
            Angle <b>{angle}°</b>
          </span>
          <input
            type="range"
            min={5}
            max={85}
            value={angle}
            style={sliderAt(angle, 5, 85)}
            onChange={(e) => aim({ speed, angle: Number(e.target.value) })}
          />
        </label>
        <label>
          <span>
            Speed <b>{speed} m/s</b>
          </span>
          <input
            type="range"
            min={5}
            max={30}
            value={speed}
            style={sliderAt(speed, 5, 30)}
            onChange={(e) => aim({ speed: Number(e.target.value), angle })}
          />
        </label>
        <p className="launcher-answer" role="status">
          {landed && !aiming
            ? whatHappened(now, before)
            : "How far will the ball go? Guess, then press Launch."}
        </p>
      </div>
    </form>
  );
}
