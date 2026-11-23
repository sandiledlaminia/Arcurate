"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { HierarchySquare3 } from "iconsax-react";
import { APP_NAME } from "@/lib/config";
import "./AuthBackground.css";

type Particle = {
  x: number;
  y: number;
  phase: number;
  speed: number;
  offsetX: number;
  offsetY: number;
};

export default function AuthBackground({ children }: { children: ReactNode }) {
  const pageRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const page = pageRef.current;
    const canvas = canvasRef.current;
    if (!page || !canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let edges: [number, number][] = [];
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    let previousFrameTime: number | null = null;

    function resize() {
      if (!page || !canvas || !context) return;
      const bounds = page.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);

      const columns = Math.max(2, Math.ceil(width / 105));
      const rows = Math.max(2, Math.ceil(height / 105));
      particles = [];
      for (let row = 0; row <= rows; row++) {
        for (let column = 0; column <= columns; column++) {
          particles.push({
            x: (column / columns) * width + (Math.random() - 0.5) * 55,
            y: (row / rows) * height + (Math.random() - 0.5) * 55,
            phase: Math.random() * Math.PI * 2,
            speed: 0.4 + Math.random() * 0.4,
            offsetX: 0,
            offsetY: 0,
          });
        }
      }

      const connections = new Set<string>();
      particles.forEach((particle, index) => {
        const row = Math.floor(index / (columns + 1));
        const column = index % (columns + 1);
        const neighbors: { index: number; distance: number }[] = [];
        for (let y = Math.max(0, row - 2); y <= Math.min(rows, row + 2); y++) {
          for (let x = Math.max(0, column - 2); x <= Math.min(columns, column + 2); x++) {
            const otherIndex = y * (columns + 1) + x;
            if (otherIndex === index) continue;
            const other = particles[otherIndex];
            neighbors.push({
              index: otherIndex,
              distance: (particle.x - other.x) ** 2 + (particle.y - other.y) ** 2,
            });
          }
        }
        neighbors
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 3)
          .forEach((other) => connections.add(
            `${Math.min(index, other.index)}:${Math.max(index, other.index)}`
          ));
      });
      edges = Array.from(connections, (edge) => {
        const [start, end] = edge.split(":").map(Number);
        return [start, end];
      });
      if (motion.matches || document.hidden) draw(0);
    }

    function draw(time: number, delta = 0) {
      if (!canvas || !context) return;
      context.clearRect(0, 0, width, height);
      const color = getComputedStyle(canvas).getPropertyValue("--particle-rgb").trim();
      const positions = particles.map((particle) => {
        const elapsed = motion.matches ? 0 : time / 1000;
        const baseX = particle.x + Math.sin(elapsed * particle.speed + particle.phase) * 9;
        const baseY = particle.y + Math.cos(elapsed * particle.speed + particle.phase) * 9;
        const dx = pointer ? baseX - pointer.x : 0;
        const dy = pointer ? baseY - pointer.y : 0;
        const distance = pointer ? Math.hypot(dx, dy) : Infinity;
        const influence = Math.max(0, 1 - distance / 190);
        const strength = influence * influence * 48;
        const directionX = distance > 0 ? dx / distance : Math.cos(particle.phase);
        const directionY = distance > 0 ? dy / distance : Math.sin(particle.phase);
        const easing = 1 - Math.exp(-delta * 9);
        particle.offsetX += (directionX * strength - particle.offsetX) * easing;
        particle.offsetY += (directionY * strength - particle.offsetY) * easing;
        return {
          x: baseX + particle.offsetX,
          y: baseY + particle.offsetY,
          glow: Math.max(0, 1 - distance / 230),
        };
      });
      context.lineWidth = 0.7;
      for (const [start, end] of edges) {
        const a = positions[start];
        const b = positions[end];
        const glow = Math.max(a.glow, b.glow);
        context.strokeStyle = `rgba(${color}, ${0.08 + glow * 0.42})`;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
      }
      for (const particle of positions) {
        context.fillStyle = `rgba(${color}, ${0.24 + particle.glow * 0.65})`;
        context.beginPath();
        context.arc(particle.x, particle.y, 1.4 + particle.glow * 1.5, 0, Math.PI * 2);
        context.fill();
      }
    }

    function animate(time: number) {
      const delta = previousFrameTime === null
        ? 1 / 60
        : Math.min((time - previousFrameTime) / 1000, 0.05);
      previousFrameTime = time;
      draw(time, delta);
      frame = requestAnimationFrame(animate);
    }

    function updateMotion() {
      cancelAnimationFrame(frame);
      previousFrameTime = null;
      pointer = null;
      if (motion.matches) {
        particles.forEach((particle) => {
          particle.offsetX = 0;
          particle.offsetY = 0;
        });
      }
      if (motion.matches || document.hidden) {
        draw(0);
      } else {
        frame = requestAnimationFrame(animate);
      }
    }

    function movePointer(event: PointerEvent) {
      if (motion.matches || event.pointerType === "touch" || !page) return;
      const bounds = page.getBoundingClientRect();
      pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }

    function leavePage() {
      pointer = null;
    }

    const observer = new ResizeObserver(resize);
    observer.observe(page);
    page.addEventListener("pointermove", movePointer);
    page.addEventListener("pointerleave", leavePage);
    motion.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateMotion);
    resize();
    updateMotion();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      page.removeEventListener("pointermove", movePointer);
      page.removeEventListener("pointerleave", leavePage);
      motion.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateMotion);
    };
  }, []);

  return (
    <main className="auth-page" ref={pageRef}>
      <canvas className="auth-particles" ref={canvasRef} aria-hidden="true" />
      <div className="auth-content">
        <div className="auth-brand">
          <div className="auth-logo">
            <span aria-hidden="true">
              <HierarchySquare3 size={30} variant="Bold" color="currentColor" />
            </span>
            {APP_NAME.toLowerCase()}
          </div>
          <p>For seamless, spot on &amp; accurate Operations for your business.</p>
        </div>
        <section className="auth-form">{children}</section>
      </div>
    </main>
  );
}
