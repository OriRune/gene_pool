import { World } from "../sim/world";
import { Renderer } from "../render/renderer";
import { stepPhysics } from "../sim/physics";
import { think } from "../sim/brain";
import { refreshPartTransforms } from "../morphology/builder";
import { validateGenome, isReleasable, type Warning } from "../builder/validation";
import { seedAutotroph, seedGrazer, makePart, defaultBrain, defaultMetabolism } from "../genome/genes";
import {
  cloneGenome,
  defaultLocomotion,
  sanitizeTrophic,
  allowedParts,
  PART_TYPES,
  LOCOMOTION_MODES,
  type Genome,
  type SegmentGene,
  type Material,
  type LocomotionMode,
  type TrophicType,
} from "../genome/genome";
import type { Creature } from "../sim/creature";

const MATERIALS: Material[] = ["soft", "rigid", "shell"];
const DT = 1 / 60;

export interface BuilderHooks {
  onRelease: (genome: Genome) => void;
  onSave: (genome: Genome) => void;
  getSelected: () => Genome | null;
  getClipboard: () => Genome | null;
}

/**
 * Builder Mode (the concept's creature builder): edit a genome with a live
 * sandbox test tank and validation warnings, then release into the pool or save
 * to the archive. The tank runs the real physics/brain on a single creature so
 * the player can see whether it actually swims before committing.
 */
export class BuilderMode {
  readonly el: HTMLElement;
  visible = false;

  private genome: Genome;
  private tankWorld: World;
  private tankRenderer: Renderer;
  private tankCanvas: HTMLCanvasElement;
  private editor!: HTMLElement;
  private warnEl!: HTMLElement;
  private releaseBtn!: HTMLButtonElement;
  private tankCreature: Creature | null = null;
  private startPos = { x: 0, y: 0 };
  private mobility = 0;

  constructor(private hooks: BuilderHooks) {
    this.genome = blankGenome();

    this.el = document.createElement("div");
    this.el.id = "builder";
    this.el.className = "builder";

    const left = document.createElement("div");
    left.className = "builder-left";
    this.editor = document.createElement("div");
    this.editor.className = "builder-editor";
    left.append(header(), this.editor);

    const right = document.createElement("div");
    right.className = "builder-right";
    this.tankCanvas = document.createElement("canvas");
    this.tankCanvas.width = 420;
    this.tankCanvas.height = 320;
    this.tankCanvas.className = "tank";
    this.warnEl = document.createElement("div");
    this.warnEl.className = "builder-warnings";
    right.append(this.tankCanvas, this.warnEl, this.actions());

    this.el.append(left, right);

    this.tankWorld = new World({
      seed: 1,
      worldWidth: 420,
      worldHeight: 320,
      dayLength: 60,
      seasonLength: 4,
      baseTemperature: 0.5,
      currentStrength: 0,
      mutationRate: 0,
      carryingCapacity: 0,
    });
    this.tankRenderer = new Renderer(this.tankCanvas);
    this.tankRenderer.camera.resize(420, 320);
    this.tankRenderer.camera.centerOn({ x: 210, y: 160 });
    this.tankRenderer.camera.zoom = 1.4;

    this.rebuild();
    requestAnimationFrame(() => this.loop());

    function header(): HTMLElement {
      const h = document.createElement("div");
      h.className = "builder-header";
      h.innerHTML = "<h2>Creature Builder</h2>";
      return h;
    }
  }

  open(): void {
    this.visible = true;
    this.el.classList.add("visible");
  }
  close(): void {
    this.visible = false;
    this.el.classList.remove("visible");
  }
  toggle(): void {
    this.visible ? this.close() : this.open();
  }

  // --- Sandbox tank loop -------------------------------------------------
  private loop(): void {
    if (this.visible && this.tankCreature) {
      const c = this.tankCreature;
      think(c, this.tankWorld.env, this.tankWorld.rng, DT);
      stepPhysics(c, this.tankWorld.env, DT);
      refreshPartTransforms(c.phenotype);
      c.energy = c.maxEnergy; // keep it alive so we only judge movement
      this.tankWorld.env.update(DT);
      const p = c.position();
      this.mobility = this.mobility * 0.95 + Math.hypot(p.x - this.startPos.x, p.y - this.startPos.y) * 0.05;
      this.startPos = p;
      this.tankRenderer.draw(this.tankWorld, null);
      this.drawMobility();
    }
    requestAnimationFrame(() => this.loop());
  }

  private drawMobility(): void {
    const ctx = this.tankRenderer.ctx;
    ctx.fillStyle = "rgba(220,231,239,0.7)";
    ctx.font = "11px system-ui";
    ctx.fillText(`mobility ${(this.mobility * 60).toFixed(0)}`, 8, 16);
  }

  /** Rebuild the tank creature from the working genome and refresh UI. */
  private rebuild(): void {
    this.tankWorld.creatures = [];
    this.tankCreature = this.tankWorld.spawn(cloneGenome(this.genome), { x: 210, y: 160 }, 0, 50, 0, null);
    this.startPos = this.tankCreature.position();
    this.mobility = 0;
    this.renderEditor();
    this.renderWarnings();
  }

  // --- Validation --------------------------------------------------------
  private renderWarnings(): void {
    const warnings = validateGenome(this.genome);
    this.warnEl.innerHTML = warnings
      .map((w: Warning) => `<div class="warn ${w.level}">${icon(w.level)} ${esc(w.text)}</div>`)
      .join("");
    this.releaseBtn.disabled = !isReleasable(warnings);
    this.releaseBtn.title = this.releaseBtn.disabled ? "Fix errors before releasing" : "";
  }

  // --- Action buttons ----------------------------------------------------
  private actions(): HTMLElement {
    const row = document.createElement("div");
    row.className = "builder-actions";

    this.releaseBtn = btn("Release into pool", () => {
      this.hooks.onRelease(cloneGenome(this.genome));
      this.close();
    });
    row.append(
      this.releaseBtn,
      btn("Save to archive", () => this.hooks.onSave(cloneGenome(this.genome))),
      btn("Close", () => this.close()),
    );
    return row;
  }

  // --- Editor ------------------------------------------------------------
  private renderEditor(): void {
    this.editor.innerHTML = "";
    this.editor.append(this.startFromRow(), this.segmentsSection(), this.brainSection(), this.appearanceSection());
  }

  private startFromRow(): HTMLElement {
    const sec = section("Start from");
    sec.append(
      btn("Blank", () => this.setGenome(blankGenome())),
      btn("Autotroph", () => this.setGenome(seedAutotroph(this.tankWorld.rng))),
      btn("Grazer", () => this.setGenome(seedGrazer(this.tankWorld.rng))),
      btn("Selected", () => {
        const g = this.hooks.getSelected();
        if (g) this.setGenome(cloneGenome(g));
      }),
      btn("Clipboard", () => {
        const g = this.hooks.getClipboard();
        if (g) this.setGenome(cloneGenome(g));
      }),
    );
    return sec;
  }

  private setGenome(g: Genome): void {
    this.genome = g;
    this.rebuild();
  }

  private segmentsSection(): HTMLElement {
    const sec = section("Segments");
    this.genome.segments.forEach((seg, i) => sec.appendChild(this.segmentRow(seg, i)));
    sec.appendChild(
      btn("+ Add segment", () => {
        const parent = this.genome.segments.length ? this.genome.segments.length - 1 : -1;
        this.genome.segments.push({ parent, length: 10, width: 6, angle: 0, material: "soft", muscle: null, parts: [] });
        this.rebuild();
      }),
    );
    return sec;
  }

  private segmentRow(seg: SegmentGene, i: number): HTMLElement {
    const row = document.createElement("div");
    row.className = "seg-row";
    const title = document.createElement("div");
    title.className = "seg-title";
    title.textContent = `#${i}${seg.parent < 0 ? " (root)" : ` ←#${seg.parent}`}`;
    row.appendChild(title);

    row.appendChild(num("len", seg.length, 2, 30, 1, (v) => ((seg.length = v), this.rebuild())));
    row.appendChild(num("wid", seg.width, 2, 16, 1, (v) => ((seg.width = v), this.rebuild())));
    row.appendChild(num("ang", round2(seg.angle), -3.1, 3.1, 0.1, (v) => ((seg.angle = v), this.rebuild())));

    const mat = select(MATERIALS, seg.material, (v) => ((seg.material = v as Material), this.rebuild()));
    row.appendChild(labelled("mat", mat));

    const muscle = document.createElement("label");
    muscle.className = "seg-check";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!seg.muscle;
    cb.disabled = seg.parent < 0;
    cb.addEventListener("change", () => {
      seg.muscle = cb.checked ? { strength: 1.2, rhythm: 2.4, phase: i * 0.6, flexRange: 0.7 } : null;
      this.rebuild();
    });
    muscle.append(cb, document.createTextNode(" muscle"));
    row.appendChild(muscle);

    // Parts on this segment.
    const partsWrap = document.createElement("div");
    partsWrap.className = "seg-parts";
    seg.parts.forEach((part, pi) => {
      const chip = document.createElement("span");
      chip.className = "part-chip";
      chip.textContent = part.type;
      chip.title = "Remove";
      chip.addEventListener("click", () => {
        seg.parts.splice(pi, 1);
        this.rebuild();
      });
      partsWrap.appendChild(chip);
    });
    const addPart = select(["+ part", ...allowedParts(this.genome.trophic)], "+ part", (v) => {
      if (v !== "+ part") {
        seg.parts.push(makePart(v as (typeof PART_TYPES)[number], { along: 0.5, side: 1 }));
        this.rebuild();
      }
    });
    partsWrap.appendChild(addPart);
    row.appendChild(partsWrap);

    if (this.genome.segments.length > 1) {
      row.appendChild(
        btn("✕ segment", () => {
          this.genome.segments.splice(i, 1);
          for (const s of this.genome.segments) if (s.parent >= i) s.parent--;
          this.rebuild();
        }),
      );
    }
    return row;
  }

  private brainSection(): HTMLElement {
    const sec = section("Brain & reproduction");
    const b = this.genome.brain;
    sec.appendChild(slider("hunger", b.hungerUrgency, 0, 2, (v) => ((b.hungerUrgency = v), this.revalidateOnly())));
    sec.appendChild(slider("fear", b.fearSensitivity, 0, 2, (v) => ((b.fearSensitivity = v), this.revalidateOnly())));
    sec.appendChild(slider("mate", b.matePriority, 0, 2, (v) => ((b.matePriority = v), this.revalidateOnly())));
    sec.appendChild(slider("wander", b.wander, 0, 1, (v) => ((b.wander = v), this.revalidateOnly())));
    sec.appendChild(
      labelled(
        "repro",
        select(["asexual", "sexual", "both"], this.genome.reproduction, (v) => {
          this.genome.reproduction = v as Genome["reproduction"];
          this.rebuild();
        }),
      ),
    );
    sec.appendChild(
      labelled(
        "swim",
        select(LOCOMOTION_MODES, this.genome.locomotion.mode, (v) => {
          this.genome.locomotion.mode = v as LocomotionMode;
          this.rebuild();
        }),
      ),
    );
    sec.appendChild(
      labelled(
        "trophic",
        select(["autotroph", "heterotroph"], this.genome.trophic, (v) => {
          this.genome.trophic = v as TrophicType;
          sanitizeTrophic(this.genome); // drop now-forbidden parts
          this.rebuild();
        }),
      ),
    );
    return sec;
  }

  private appearanceSection(): HTMLElement {
    const sec = section("Appearance");
    const a = this.genome.appearance;
    sec.appendChild(slider("hue", a.hue, 0, 360, (v) => ((a.hue = v), this.revalidateOnly())));
    sec.appendChild(slider("sat", a.saturation, 0, 1, (v) => ((a.saturation = v), this.revalidateOnly())));
    sec.appendChild(slider("light", a.lightness, 0.1, 0.9, (v) => ((a.lightness = v), this.revalidateOnly())));
    return sec;
  }

  /** Cheap path for tweaks that don't change body structure: update tank genome live. */
  private revalidateOnly(): void {
    if (this.tankCreature) {
      this.tankCreature.genome.brain = { ...this.genome.brain };
      this.tankCreature.genome.appearance = { ...this.genome.appearance };
    }
    this.renderWarnings();
  }
}

// --- genome helpers ------------------------------------------------------
function blankGenome(): Genome {
  return {
    segments: [{ parent: -1, length: 12, width: 7, angle: 0, material: "soft", muscle: null, parts: [] }],
    brain: defaultBrain(),
    metabolism: defaultMetabolism(),
    appearance: { hue: 200, saturation: 0.7, lightness: 0.55, pattern: 0, patternKind: 0, transparency: 0.1 },
    locomotion: defaultLocomotion(),
    trophic: "heterotroph",
    reproduction: "asexual",
  };
}

// --- DOM helpers ---------------------------------------------------------
function section(title: string): HTMLElement {
  const s = document.createElement("div");
  s.className = "builder-section";
  const h = document.createElement("div");
  h.className = "builder-sh";
  h.textContent = title;
  s.appendChild(h);
  return s;
}
function btn(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.textContent = label;
  b.className = "builder-btn";
  b.addEventListener("click", onClick);
  return b;
}
function num(label: string, value: number, min: number, max: number, step: number, on: (v: number) => void): HTMLElement {
  const wrap = document.createElement("label");
  wrap.className = "num";
  const input = document.createElement("input");
  input.type = "number";
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.addEventListener("change", () => on(clamp(parseFloat(input.value) || 0, min, max)));
  wrap.append(document.createTextNode(label), input);
  return wrap;
}
function slider(label: string, value: number, min: number, max: number, on: (v: number) => void): HTMLElement {
  const wrap = document.createElement("label");
  wrap.className = "bslider";
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.step = String((max - min) / 100);
  input.value = String(value);
  input.addEventListener("input", () => on(parseFloat(input.value)));
  wrap.append(document.createTextNode(label), input);
  return wrap;
}
function select(options: string[], value: string, on: (v: string) => void): HTMLSelectElement {
  const s = document.createElement("select");
  for (const o of options) {
    const opt = document.createElement("option");
    opt.value = o;
    opt.textContent = o;
    if (o === value) opt.selected = true;
    s.appendChild(opt);
  }
  s.addEventListener("change", () => on(s.value));
  return s;
}
function labelled(label: string, el: HTMLElement): HTMLElement {
  const wrap = document.createElement("label");
  wrap.className = "labelled";
  wrap.append(document.createTextNode(label), el);
  return wrap;
}
function icon(level: string): string {
  return level === "error" ? "⛔" : level === "warn" ? "⚠️" : "✓";
}
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const round2 = (x: number): number => Math.round(x * 100) / 100;
function esc(s: string): string {
  return s.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch] as string);
}
