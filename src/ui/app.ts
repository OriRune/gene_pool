import { World, type WorldConfig } from "../sim/world";
import { Renderer } from "../render/renderer";
import type { Creature } from "../sim/creature";
import { dietLabel } from "../taxonomy/traits";
import { distSq, type Vec2 } from "../core/vec2";
import { EcosystemPanel } from "./ecosystemPanel";
import { EnvironmentPanel } from "./environmentPanel";
import { BuilderMode } from "./builderMode";
import { ArchivePanel } from "./archivePanel";
import { Archive } from "../persistence/archive";
import { exportEcosystem, parseEcosystem } from "../persistence/exportImport";
import { defaultOverlays, type OverlayFlags } from "../render/overlays";
import { cloneGenome, type Genome } from "../genome/genome";

const FIXED_DT = 1 / 60; // sim-seconds per logical step
const SPEEDS = [0.5, 1, 2, 4];

/**
 * Application shell: owns the World and Renderer, runs the fixed-timestep loop
 * with time controls, handles pan/zoom/select input, and drives the DOM HUD,
 * inspector, and naturalist event feed. This is the Watch Mode for M1.
 */
export class App {
  world: World;
  renderer: Renderer;
  selected: Creature | null = null;

  private running = true;
  private speedIndex = 1;
  private accumulator = 0;
  private lastTime = 0;
  private events: Array<{ text: string; importance: number }> = [];

  private ecoPanel!: EcosystemPanel;
  private envPanel!: EnvironmentPanel;
  private builder!: BuilderMode;
  private archive = new Archive();
  private archivePanel!: ArchivePanel;
  private ecoTimer = 0;
  private overlays: OverlayFlags = defaultOverlays();
  private clipboard: Genome | null = null;
  private mouseWorld: Vec2 = { x: 0, y: 0 };
  private recBtn!: HTMLButtonElement;
  private recorder: MediaRecorder | null = null;
  private recChunks: Blob[] = [];
  /** Creature the camera is tracking (set by clicking, cleared by panning / clicking water). */
  private followTarget: Creature | null = null;
  /** Snap instantly to a freshly-clicked target before easing on later frames. */
  private followLockOn = false;

  constructor(private canvas: HTMLCanvasElement, private uiLayer: HTMLElement, cfg: WorldConfig) {
    this.world = new World(cfg);
    this.renderer = new Renderer(canvas);
    this.world.ecosystem.seedInitial(16, 8);
    this.renderer.camera.centerOn({ x: cfg.worldWidth / 2, y: cfg.worldHeight / 2 });

    // Notable events (new species, extinctions, milestones) are surfaced in the
    // event feed via their "log" messages — they do not pause the simulation.
    this.world.bus.on("log", (e) => this.pushEvent(e.text, e.importance));
    this.buildUI();
    this.bindInput();
    if (this.archive.droppedCount > 0) {
      this.pushEvent(`${this.archive.droppedCount} saved creature(s) skipped — older format.`, 2);
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  // --- Main loop ---------------------------------------------------------
  private frame(now: number): void {
    if (!this.lastTime) this.lastTime = now;
    const elapsed = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;

    // Feed the camera viewport to the world for performance LOD.
    const cam = this.renderer.camera;
    const tl = cam.screenToWorld({ x: 0, y: 0 });
    const br = cam.screenToWorld({ x: cam.viewW, y: cam.viewH });
    this.world.viewport = { minX: tl.x, minY: tl.y, maxX: br.x, maxY: br.y };

    if (this.running) {
      const speed = SPEEDS[this.speedIndex];
      this.accumulator += elapsed * speed;
      // Cap steps per frame to keep the page responsive at high speed.
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 240) {
        this.world.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
    }

    // Camera follow: smoothly track the clicked creature (or its corpse).
    if (this.followTarget) {
      const t = this.followTarget;
      if (t.alive || t.corpse) {
        if (this.followLockOn) {
          this.renderer.camera.centerOn(t.position()); // snap on first lock-on
          this.followLockOn = false;
        } else {
          this.renderer.camera.follow(t.position(), elapsed);
        }
      } else {
        this.followTarget = null;
      }
    }
    // Drop a selection only once it has fully decayed (keep it through corpse stage).
    if (this.selected && !this.selected.alive && !this.selected.corpse) this.selected = null;
    this.renderer.draw(this.world, this.selected, this.overlays);
    this.updateHud();
    this.updateInspect();

    // Refresh the ecosystem panel a few times a second (it's DOM-heavy).
    this.ecoTimer += elapsed;
    if (this.ecoTimer > 0.25) {
      this.ecoTimer = 0;
      this.ecoPanel.update();
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  private setRunning(v: boolean): void {
    this.running = v;
    if (this.pauseBtn) this.pauseBtn.textContent = v ? "⏸" : "▶";
  }

  /** Generation skip: run a burst of headless steps for fast-forward. */
  private skipGeneration(): void {
    for (let i = 0; i < 60 * 20; i++) this.world.step(FIXED_DT);
  }

  // --- UI ----------------------------------------------------------------
  private hud!: HTMLElement;
  private inspect!: HTMLElement;
  private eventsEl!: HTMLElement;
  private pauseBtn!: HTMLButtonElement;
  private speedButtons: HTMLButtonElement[] = [];

  private buildUI(): void {
    this.hud = panel("hud");
    this.uiLayer.appendChild(this.hud);

    const controls = panel("controls");
    this.pauseBtn = button("⏸", () => this.setRunning(!this.running));
    controls.appendChild(this.pauseBtn);
    SPEEDS.forEach((sp, i) => {
      const b = button(`${sp}×`, () => this.setSpeed(i));
      this.speedButtons.push(b);
      controls.appendChild(b);
    });
    controls.appendChild(button("⏭ gen", () => this.skipGeneration()));
    controls.appendChild(button("📊 stats", () => this.ecoPanel.toggle()));
    controls.appendChild(button("🌡 env", () => this.envPanel.toggle()));
    controls.appendChild(button("🔧 build", () => this.builder.toggle()));
    controls.appendChild(button("📁 archive", () => this.archivePanel.toggle()));
    this.uiLayer.appendChild(controls);
    this.setSpeed(1);

    // Inspect-mode overlay toggles.
    const overlayBar = panel("overlays");
    type BoolOverlay = "vision" | "energy" | "forces" | "labels";
    const overlayKeys: Array<[BoolOverlay, string]> = [
      ["vision", "👁 vision"],
      ["energy", "⚡ energy"],
      ["forces", "➹ forces"],
      ["labels", "🏷 labels"],
    ];
    for (const [key, label] of overlayKeys) {
      const b = button(label, () => {
        this.overlays[key] = !this.overlays[key];
        b.classList.toggle("active", this.overlays[key]);
      });
      overlayBar.appendChild(b);
    }
    // Environment field map cycles off -> light -> temp.
    const mapBtn = button("🗺 map", () => {
      const order = ["off", "light", "temp"] as const;
      const next = order[(order.indexOf(this.overlays.map) + 1) % order.length];
      this.overlays.map = next;
      mapBtn.textContent = next === "off" ? "🗺 map" : `🗺 ${next}`;
      mapBtn.classList.toggle("active", next !== "off");
    });
    overlayBar.appendChild(mapBtn);
    // Time-lapse recording.
    this.recBtn = button("⏺ rec", () => this.toggleRecording());
    overlayBar.appendChild(this.recBtn);
    this.uiLayer.appendChild(overlayBar);

    this.inspect = panel("inspect");
    this.uiLayer.appendChild(this.inspect);

    this.eventsEl = panel("events");
    this.eventsEl.innerHTML = "<h3>Pool Log</h3><div class='list'></div>";
    this.uiLayer.appendChild(this.eventsEl);

    this.ecoPanel = new EcosystemPanel(this.world);
    this.uiLayer.appendChild(this.ecoPanel.el);

    this.envPanel = new EnvironmentPanel(this.world);
    this.uiLayer.appendChild(this.envPanel.el);

    this.builder = new BuilderMode({
      onRelease: (g) => this.spawnAtCenter(g),
      onSave: (g) => this.saveGenome(g, "Custom creature", 0, null),
      getSelected: () => (this.selected ? this.selected.genome : null),
      getClipboard: () => this.clipboard,
    });
    this.uiLayer.appendChild(this.builder.el);

    this.archivePanel = new ArchivePanel(this.archive, {
      onSpawn: (g) => this.spawnAtCenter(g),
      exportEcosystem: () => exportEcosystem(this.world),
      importEcosystem: (text) => this.importEcosystem(text),
    });
    this.uiLayer.appendChild(this.archivePanel.el);
  }

  /** Spawn a genome at the pool centre (used by builder release + archive spawn). */
  private spawnAtCenter(genome: Genome): void {
    const pos = { x: this.world.env.cfg.worldWidth / 2, y: this.world.env.cfg.worldHeight / 2 };
    const c = this.world.spawn(cloneGenome(genome), pos, this.world.rng.range(0, Math.PI * 2), 60, 0, null);
    this.selected = c;
    this.renderer.camera.centerOn(pos);
  }

  /** Save a genome to the archive with a player-supplied name. */
  private saveGenome(genome: Genome, fallbackName: string, generation: number, speciesName: string | null): void {
    const name = window.prompt("Name this creature:", fallbackName);
    if (name === null) return;
    this.archive.save({
      genome,
      name: name || fallbackName,
      speciesName: speciesName ?? "—",
      generation,
      environment: `${this.world.env.season}, day ${(this.world.env.time / this.world.env.cfg.dayLength) | 0}`,
    });
    this.archivePanel.render();
    this.pushEvent(`Saved "${name || fallbackName}" to the archive.`, 1);
  }

  /** Replace the live population with an imported ecosystem (keeps panel refs valid). */
  private importEcosystem(text: string): void {
    const file = parseEcosystem(text);
    Object.assign(this.world.env.cfg, file.config);
    this.world.creatures = [];
    for (const g of file.genomes) {
      this.world.spawn(cloneGenome(g), this.world.randomPoint(), this.world.rng.range(0, Math.PI * 2), 50, 0, null);
    }
    this.selected = null;
    this.pushEvent(`Imported an ecosystem of ${file.genomes.length} creatures.`, 3);
  }

  /** Record the canvas to a downloadable WebM (a time-lapse at high sim speed). */
  private toggleRecording(): void {
    if (this.recorder) {
      this.recorder.stop();
      return;
    }
    const stream = (this.canvas as HTMLCanvasElement & { captureStream(fps: number): MediaStream }).captureStream(30);
    if (typeof MediaRecorder === "undefined") {
      this.pushEvent("Recording is not supported in this browser.", 2);
      return;
    }
    this.recChunks = [];
    this.recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    this.recorder.ondataavailable = (e) => {
      if (e.data.size) this.recChunks.push(e.data);
    };
    this.recorder.onstop = () => {
      const blob = new Blob(this.recChunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "evolution-pool.webm";
      a.click();
      URL.revokeObjectURL(url);
      this.recorder = null;
      this.recBtn.classList.remove("active");
      this.recBtn.textContent = "⏺ rec";
      this.pushEvent("Saved time-lapse recording.", 2);
    };
    this.recorder.start();
    this.recBtn.classList.add("active");
    this.recBtn.textContent = "⏹ stop";
    this.pushEvent("Recording… speed up time, then stop to download.", 2);
  }


  private setSpeed(i: number): void {
    this.speedIndex = i;
    this.speedButtons.forEach((b, j) => b.classList.toggle("active", j === i));
  }

  private pushEvent(text: string, importance: number): void {
    this.events.unshift({ text, importance });
    if (this.events.length > 10) this.events.pop();
    const list = this.eventsEl.querySelector(".list")!;
    list.innerHTML = this.events
      .map((e) => `<div class="entry imp${e.importance}">${escapeHtml(e.text)}</div>`)
      .join("");
  }

  private updateHud(): void {
    const w = this.world;
    const env = w.env;
    const living = w.creatures.filter((c) => c.alive);
    const autos = living.filter((c) => c.isAutotroph()).length;
    this.hud.innerHTML = `
      <div class="stat"><span>Population</span><span>${living.length}</span></div>
      <div class="stat"><span>Autotrophs</span><span>${autos}</span></div>
      <div class="stat"><span>Animals</span><span>${living.length - autos}</span></div>
      <div class="stat"><span>Species</span><span>${w.species.all().filter((s) => !s.extinct).length}</span></div>
      <div class="stat"><span>Season</span><span>${env.season}</span></div>
      <div class="stat"><span>Light</span><span>${(env.daylight * 100) | 0}%</span></div>
      <div class="stat"><span>Day</span><span>${(env.time / env.cfg.dayLength) | 0}</span></div>`;
  }

  private updateInspect(): void {
    const c = this.selected;
    if (!c || !c.alive) {
      this.inspect.classList.remove("visible");
      return;
    }
    this.inspect.classList.add("visible");
    const sp = this.world.species.get(c.speciesId);
    const ef = c.energyFraction();
    const partCounts = countParts(c);
    this.inspect.innerHTML = `
      <h2>${escapeHtml(sp?.name ?? "Unknown")}</h2>
      <div class="muted">${dietLabel(c.genome)} · gen ${c.generation} · ${c.genome.reproduction}</div>
      <div>Energy</div>
      <div class="bar"><div style="width:${(ef * 100) | 0}%;background:${ef < 0.3 ? "#e06666" : "#6fd0a0"}"></div></div>
      <div class="stat"><span>State</span><span>${c.intent.state}</span></div>
      <div class="stat"><span>Age</span><span>${c.age | 0}/${c.ageLimit | 0}</span></div>
      <div class="stat"><span>Mass</span><span>${c.phenotype.totalMass.toFixed(1)}</span></div>
      <div class="stat"><span>Segments</span><span>${c.phenotype.segments.length}</span></div>
      <div class="stat"><span>Offspring</span><span>${c.offspringCount}</span></div>
      <div class="stat"><span>Eaten</span><span>${c.energyEaten.toFixed(0)}</span></div>
      <div class="muted" style="margin-top:4px">${escapeHtml(this.lineage(c.speciesId))}</div>
      <div class="muted" style="margin-top:4px">${partCounts}</div>
      <div class="muted hint">x cull · c copy · v paste</div>`;
  }

  /** Ancestor-species chain (family tree as a readable lineage string). */
  private lineage(speciesId: number): string {
    const names: string[] = [];
    let curId: number | null = speciesId;
    let guard = 0;
    while (curId !== null && guard++ < 8) {
      const sp = this.world.species.get(curId);
      if (!sp) break;
      names.push(sp.name);
      curId = sp.ancestorId;
    }
    return names.length ? "Lineage: " + names.join(" ← ") : "";
  }

  // --- Input -------------------------------------------------------------
  private bindInput(): void {
    const cam = this.renderer.camera;
    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;

    this.canvas.addEventListener("mousedown", (e) => {
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener("mouseup", (e) => {
      if (dragging && !moved) this.pickAt(e.clientX, e.clientY);
      dragging = false;
    });
    window.addEventListener("mousemove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseWorld = cam.screenToWorld({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) {
        moved = true;
        this.followTarget = null; // manual pan takes over from camera follow
      }
      cam.panBy(dx, dy);
      lastX = e.clientX;
      lastY = e.clientY;
    });
    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        cam.zoomAt({ x: e.clientX - rect.left, y: e.clientY - rect.top }, e.deltaY < 0 ? 1.1 : 1 / 1.1);
      },
      { passive: false },
    );

    window.addEventListener("keydown", (e) => {
      // Don't hijack typing in form fields (builder/archive inputs).
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        this.setRunning(!this.running);
      } else if (e.key === "x" && this.selected) {
        // Intervention: cull the selected creature.
        this.selected.alive = false;
        this.selected.deathCause = "killed";
      } else if (e.key === "c" && this.selected) {
        // Copy the selected creature's genome to the in-app clipboard.
        this.clipboard = cloneGenome(this.selected.genome);
        this.pushEvent(`Copied ${this.world.species.get(this.selected.speciesId)?.name ?? "creature"} genome.`, 1);
      } else if (e.key === "v" && this.clipboard) {
        // Paste a fresh creature from the clipboard at the cursor.
        const c = this.world.spawn(cloneGenome(this.clipboard), { ...this.mouseWorld }, this.world.rng.range(0, Math.PI * 2), 60, 0, null);
        this.selected = c;
        this.pushEvent("Pasted creature from clipboard.", 1);
      } else if (e.key === "s" && this.selected) {
        // Save the selected creature to the archive.
        const sp = this.world.species.get(this.selected.speciesId);
        this.saveGenome(cloneGenome(this.selected.genome), sp?.name ?? "Creature", this.selected.generation, sp?.name ?? null);
      }
    });
  }

  private pickAt(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const world = this.renderer.camera.screenToWorld({ x: clientX - rect.left, y: clientY - rect.top });
    let best: Creature | null = null;
    let bestD = Infinity;
    for (const c of this.world.creatures) {
      if (!c.alive && !c.corpse) continue;
      const d = distSq(world, c.position());
      const r = (c.phenotype.boundRadius + 6) ** 2;
      if (d < r && d < bestD) {
        bestD = d;
        best = c;
      }
    }
    this.selected = best;
    // Clicking a creature follows it; clicking empty water clears follow.
    this.followTarget = best;
    this.followLockOn = best !== null;
  }
}

// --- DOM helpers ---------------------------------------------------------
function panel(id: string): HTMLElement {
  const el = document.createElement("div");
  el.className = "panel";
  el.id = id;
  return el;
}
function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}
function countParts(c: Creature): string {
  const counts: Record<string, number> = {};
  for (const seg of c.phenotype.segments) for (const p of seg.parts) counts[p.def.type] = (counts[p.def.type] ?? 0) + 1;
  const entries = Object.entries(counts);
  return entries.length ? entries.map(([k, n]) => `${n} ${k}`).join(", ") : "no organs";
}
function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch] as string);
}
