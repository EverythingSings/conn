"use client";

import { useRef, useEffect, useCallback } from "react";
import { useAnimationFrame } from "@/lib/useAnimationFrame";

interface StarfieldProps {
  velocity: number;
  heading: { azimuth: number; elevation: number };
  power: "online" | "standby" | "offline";
  coherence: number;
}

interface Star {
  x: number;
  y: number;
  z: number;
  brightness: number;
}

const STAR_COUNT = 300;
const FAR_Z = 800;
const NEAR_Z = 1;
const FOCAL = 250;
const PHOSPHOR = { r: 51, g: 255, b: 153 }; // #33ff99
const ABERRATION_RED = { r: 255, g: 51, b: 80 };
const ABERRATION_CYAN = { r: 51, g: 204, b: 255 };

function createStar(): Star {
  return {
    x: (Math.random() - 0.5) * 1600,
    y: (Math.random() - 0.5) * 1600,
    z: Math.random() * FAR_Z + NEAR_Z,
    brightness: 0.3 + Math.random() * 0.7,
  };
}

export function Starfield({ velocity, heading, power, coherence }: StarfieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<Star[]>([]);
  const twinkleRef = useRef(0);

  // Initialize stars once
  useEffect(() => {
    starsRef.current = Array.from({ length: STAR_COUNT }, createStar);
  }, []);

  // Resize canvas to match viewport
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const draw = useCallback(
    (dt: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;

      // Clear
      ctx.fillStyle = "#0a0e14";
      ctx.fillRect(0, 0, w, h);

      if (power === "offline") return;

      const stars = starsRef.current;
      const brightnessMult = power === "standby" ? 0.3 : 1;
      const speed = power === "standby" ? 0 : velocity;

      // Heading-based drift direction (project into screen-space XY)
      const az = (heading.azimuth * Math.PI) / 180;
      const el = (heading.elevation * Math.PI) / 180;
      const driftX = -Math.sin(az) * Math.cos(el);
      const driftY = Math.sin(el);

      // Twinkle timer
      twinkleRef.current += dt;
      const twinkleT = twinkleRef.current;

      // Speed tiers
      const absSpeed = Math.abs(speed);
      const streakFactor =
        absSpeed <= 15 ? 0 : absSpeed <= 35 ? (absSpeed - 15) / 20 : 1;

      // Coherence effects
      const hasAberration = coherence < 50;
      const hasVoidPatches = coherence < 20;

      // Draw void patches at very low coherence
      if (hasVoidPatches) {
        const voidCount = Math.floor((20 - coherence) / 5) + 1;
        for (let i = 0; i < voidCount; i++) {
          const seed = (Math.floor(twinkleT * 0.3) + i * 37) % 1000;
          const vx = (seed / 1000) * w;
          const vy = ((seed * 7) % 1000) / 1000 * h;
          const vr = 20 + (seed % 40);
          ctx.beginPath();
          ctx.arc(vx, vy, vr, 0, Math.PI * 2);
          ctx.fillStyle = "#0a0e14";
          ctx.fill();
        }
      }

      for (let i = 0; i < stars.length; i++) {
        const star = stars[i];

        // Move star toward camera along heading
        if (speed !== 0) {
          star.z -= absSpeed * dt * 4;

          // Slight lateral shift based on heading
          star.x += driftX * absSpeed * dt * 2;
          star.y += driftY * absSpeed * dt * 2;
        }

        // Recycle stars that pass behind camera or drift too far
        if (star.z < NEAR_Z || star.z > FAR_Z + 100) {
          star.x = (Math.random() - 0.5) * 1600;
          star.y = (Math.random() - 0.5) * 1600;
          star.z = FAR_Z + Math.random() * 100;
          star.brightness = 0.3 + Math.random() * 0.7;
        }

        // Project 3D → 2D
        const screenX = (star.x / star.z) * FOCAL + cx;
        const screenY = (star.y / star.z) * FOCAL + cy;

        // Skip off-screen
        if (screenX < -20 || screenX > w + 20 || screenY < -20 || screenY > h + 20) {
          continue;
        }

        // Brightness: closer = brighter, with twinkle at rest
        const depthFade = 1 - star.z / FAR_Z;
        let alpha = star.brightness * depthFade * brightnessMult;

        // Twinkle when stationary or slow
        if (absSpeed < 5) {
          const twinkle =
            0.7 + 0.3 * Math.sin(twinkleT * 2 + i * 1.7);
          alpha *= twinkle;
        }

        alpha = Math.max(0, Math.min(1, alpha));

        // Color aberration at low coherence
        let color = PHOSPHOR;
        if (hasAberration) {
          const aberrationChance = (50 - coherence) / 50; // 0-1
          const roll = (i * 13 + Math.floor(twinkleT * 2)) % 100;
          if (roll < aberrationChance * 15) {
            color = roll % 2 === 0 ? ABERRATION_RED : ABERRATION_CYAN;
          }
        }

        const { r, g, b } = color;

        if (streakFactor > 0 && absSpeed > 0) {
          // Draw streak lines
          const streakLen = streakFactor * 20 * depthFade;
          const prevZ = star.z + absSpeed * dt * 4;
          const prevScreenX = (star.x / prevZ) * FOCAL + cx;
          const prevScreenY = (star.y / prevZ) * FOCAL + cy;

          // Direction from prev to current
          const dx = screenX - prevScreenX;
          const dy = screenY - prevScreenY;
          const len = Math.sqrt(dx * dx + dy * dy);

          if (len > 0.5) {
            const nx = (dx / len) * streakLen;
            const ny = (dy / len) * streakLen;

            ctx.beginPath();
            ctx.moveTo(screenX, screenY);
            ctx.lineTo(screenX - nx, screenY - ny);
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
            ctx.lineWidth = Math.max(0.5, 1.5 * depthFade);
            ctx.stroke();
          }
        } else {
          // Draw dot
          const radius = Math.max(0.5, 1.5 * depthFade);
          ctx.beginPath();
          ctx.arc(screenX, screenY, radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
          ctx.fill();
        }
      }
    },
    [velocity, heading, power, coherence],
  );

  useAnimationFrame(draw, true);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-0 pointer-events-none"
      aria-hidden="true"
    />
  );
}
