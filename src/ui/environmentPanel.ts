import type { World } from "../sim/world";

/**
 * Environment-adjustment panel (the concept's "change pressure" tools): live
 * sliders that mutate the running World's config so the player can shape the
 * ecosystem — light/day length, temperature, currents, mutation rate, and
 * carrying capacity — and watch it adapt or collapse.
 */
interface SliderSpec {
  label: string;
  min: number;
  max: number;
  step: number;
  get: (w: World) => number;
  set: (w: World, v: number) => void;
  fmt?: (v: number) => string;
}

const SLIDERS: SliderSpec[] = [
  { label: "Mutation rate", min: 0, max: 3, step: 0.05, get: (w) => w.env.cfg.mutationRate, set: (w, v) => (w.env.cfg.mutationRate = v) },
  { label: "Current", min: 0, max: 20, step: 0.5, get: (w) => w.env.cfg.currentStrength, set: (w, v) => (w.env.cfg.currentStrength = v) },
  { label: "Day length", min: 20, max: 120, step: 5, get: (w) => w.env.cfg.dayLength, set: (w, v) => (w.env.cfg.dayLength = v), fmt: (v) => `${v | 0}s` },
  { label: "Temperature", min: 0, max: 1, step: 0.02, get: (w) => w.env.cfg.baseTemperature, set: (w, v) => (w.env.cfg.baseTemperature = v) },
  { label: "Carrying cap", min: 40, max: 400, step: 10, get: (w) => w.env.cfg.carryingCapacity, set: (w, v) => (w.env.cfg.carryingCapacity = v), fmt: (v) => `${v | 0}` },
];

export class EnvironmentPanel {
  readonly el: HTMLElement;
  visible = false;

  constructor(private world: World) {
    this.el = document.createElement("div");
    this.el.className = "panel";
    this.el.id = "envpanel";
    const title = document.createElement("h3");
    title.textContent = "Environment";
    this.el.appendChild(title);

    for (const spec of SLIDERS) {
      const row = document.createElement("div");
      row.className = "env-row";
      const label = document.createElement("label");
      const valSpan = document.createElement("span");
      valSpan.className = "env-val";
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(spec.min);
      input.max = String(spec.max);
      input.step = String(spec.step);
      input.value = String(spec.get(world));
      const fmt = spec.fmt ?? ((v: number) => v.toFixed(2));
      valSpan.textContent = fmt(spec.get(world));
      input.addEventListener("input", () => {
        const v = parseFloat(input.value);
        spec.set(world, v);
        valSpan.textContent = fmt(v);
      });
      label.textContent = spec.label;
      label.appendChild(valSpan);
      row.append(label, input);
      this.el.appendChild(row);
    }

    const rescue = document.createElement("label");
    rescue.className = "env-check";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = this.world.ecosystem.rescueEnabled;
    cb.addEventListener("change", () => (this.world.ecosystem.rescueEnabled = cb.checked));
    rescue.append(cb, document.createTextNode(" Ecosystem rescue (auto-reseed)"));
    this.el.appendChild(rescue);
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.classList.toggle("visible", this.visible);
  }
}
