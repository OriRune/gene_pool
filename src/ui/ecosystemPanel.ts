import type { World } from "../sim/world";
import type { SpeciesRecord } from "../taxonomy/species";

/**
 * Ecosystem / Archive panel (the concept's Ecosystem + Archive modes): a live
 * population graph, the species roster with lineage and status, unlocked
 * nature-documentary milestones, and cause-of-death statistics. Built from the
 * World's SpeciesRegistry, History, and Milestones.
 */
export class EcosystemPanel {
  readonly el: HTMLElement;
  private graph: HTMLCanvasElement;
  private gctx: CanvasRenderingContext2D;
  private body: HTMLElement;
  visible = false;

  constructor(private world: World) {
    this.el = document.createElement("div");
    this.el.className = "panel";
    this.el.id = "ecosystem";

    this.graph = document.createElement("canvas");
    this.graph.width = 300;
    this.graph.height = 90;
    this.graph.className = "popgraph";
    this.gctx = this.graph.getContext("2d")!;

    this.body = document.createElement("div");
    this.body.className = "eco-body";

    const title = document.createElement("h3");
    title.textContent = "Ecosystem & Fossil Record";
    this.el.append(title, this.graph, this.body);
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.classList.toggle("visible", this.visible);
  }

  /** Refresh content; cheap enough to call a few times a second. */
  update(): void {
    if (!this.visible) return;
    this.drawGraph();
    this.body.innerHTML = this.speciesHtml() + this.milestonesHtml() + this.deathsHtml();
  }

  private drawGraph(): void {
    const ctx = this.gctx;
    const w = this.graph.width;
    const h = this.graph.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.fillRect(0, 0, w, h);

    const hist = this.world.history.popHistory;
    if (hist.length < 2) return;
    let peak = 1;
    for (const s of hist) peak = Math.max(peak, s.total);

    const line = (pick: (s: (typeof hist)[number]) => number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < hist.length; i++) {
        const x = (i / (hist.length - 1)) * w;
        const y = h - (pick(hist[i]) / peak) * (h - 4) - 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    line((s) => s.total, "rgba(159,208,255,0.9)");
    line((s) => s.plants, "rgba(110,200,120,0.9)");
    line((s) => s.animals, "rgba(255,150,120,0.9)");

    ctx.fillStyle = "rgba(220,231,239,0.7)";
    ctx.font = "10px system-ui";
    ctx.fillText(`peak ${peak}`, 4, 11);
  }

  private speciesHtml(): string {
    const all = this.world.species.all();
    const live = all.filter((s) => !s.extinct).sort((a, b) => b.population - a.population).slice(0, 8);
    const name = (id: number | null) => (id ? this.world.species.get(id)?.name ?? "—" : "—");
    const rows = live
      .map(
        (s: SpeciesRecord) =>
          `<tr><td>${esc(s.name)}</td><td>${s.diet}</td><td class="num">${s.population}</td>` +
          `<td class="num">${s.peakPopulation}</td><td class="muted">${esc(name(s.ancestorId))}</td></tr>`,
      )
      .join("");
    const extinct = all.filter((s) => s.extinct).length;
    return (
      `<div class="eco-section"><div class="eco-h">Living species (${live.length}/${all.length}, ${extinct} extinct)</div>` +
      `<table class="eco-table"><tr><th>Name</th><th>Diet</th><th>Pop</th><th>Peak</th><th>Ancestor</th></tr>${rows}</table></div>`
    );
  }

  private milestonesHtml(): string {
    const ms = this.world.milestones.unlocked;
    if (!ms.length) return "";
    const items = ms
      .slice()
      .reverse()
      .slice(0, 10)
      .map((m) => `<li>${esc(m.label)} <span class="muted">· day ${(m.time / this.world.env.cfg.dayLength) | 0}</span></li>`)
      .join("");
    return `<div class="eco-section"><div class="eco-h">Milestones (${ms.length})</div><ul class="eco-list">${items}</ul></div>`;
  }

  private deathsHtml(): string {
    const d = this.world.history.causeOfDeath;
    const total = this.world.history.totalDeaths || 1;
    const part = (n: number) => `${((n / total) * 100) | 0}%`;
    return (
      `<div class="eco-section"><div class="eco-h">Cause of death (${this.world.history.totalDeaths} total)</div>` +
      `<div class="eco-grid">` +
      `<span>Starved</span><span class="num">${part(d.starved)}</span>` +
      `<span>Eaten</span><span class="num">${part(d.eaten)}</span>` +
      `<span>Age</span><span class="num">${part(d.age)}</span>` +
      `<span>Temperature</span><span class="num">${part(d.temperature)}</span>` +
      `<span>Culled</span><span class="num">${part(d.killed)}</span>` +
      `</div></div>`
    );
  }
}

function esc(s: string): string {
  return s.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch] as string);
}
