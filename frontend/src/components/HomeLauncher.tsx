"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";

import { G, type Throw, throwBall, whatHappened } from "@/lib/home/launch";
import { LaunchStage } from "./animation/LaunchStage";

/** The home page's small simulator: two settings, one button, and what happened. */
export function HomeLauncher() {
  const [speed, setSpeed] = useState(20);
  const [angle, setAngle] = useState(30);
  const [now, setNow] = useState<Throw | null>(null);
  const [before, setBefore] = useState<Throw | null>(null);
  const [sample, setSample] = useState(0);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const last = now ? now.t.length - 1 : 0;
  const landed = now !== null && sample === last;
  const aiming = now === null || now.speed !== speed || now.angle !== angle;

  function launch(e: FormEvent) {
    e.preventDefault();
    cancelAnimationFrame(frame.current);
    const next = throwBall(speed, angle);
    const end = next.t.length - 1;
    setBefore(now);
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
    <form className="card launcher" onSubmit={launch} aria-label="Launch a ball">
      <LaunchStage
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
            onChange={(e) => aim({ speed: Number(e.target.value), angle })}
          />
        </label>
      </div>
      <p className="launcher-answer" role="status">
        {now && landed && !aiming
          ? whatHappened(now, before)
          : "How far will the ball go? Guess, then press Launch."}
      </p>
    </form>
  );
}
