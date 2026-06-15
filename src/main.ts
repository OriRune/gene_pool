import { App } from "./ui/app";
import type { WorldConfig } from "./sim/world";

const canvas = document.getElementById("pool") as HTMLCanvasElement;
const uiLayer = document.getElementById("ui-layer") as HTMLElement;

function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resize();

const config: WorldConfig = {
  seed: Math.floor(Math.random() * 1e9),
  worldWidth: 1400,
  worldHeight: 900,
  dayLength: 60,
  seasonLength: 4,
  baseTemperature: 0.5,
  currentStrength: 6,
  mutationRate: 1,
  carryingCapacity: 260,
};

const app = new App(canvas, uiLayer, config);
// Camera works in CSS pixels (the context is DPR-scaled), so size it to the viewport.
app.renderer.camera.resize(window.innerWidth, window.innerHeight);

window.addEventListener("resize", () => {
  resize();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  app.renderer.camera.resize(canvas.width / dpr, canvas.height / dpr);
});

// Expose for debugging in the console.
(window as unknown as { app: App }).app = app;
