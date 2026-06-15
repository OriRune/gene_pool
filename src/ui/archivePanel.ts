import type { Archive, ArchivedCreature } from "../persistence/archive";
import type { Genome } from "../genome/genome";
import {
  exportCreature,
  importCreature,
  downloadJson,
  pickJsonFile,
} from "../persistence/exportImport";

export interface ArchiveHooks {
  onSpawn: (genome: Genome) => void;
  exportEcosystem: () => string;
  importEcosystem: (text: string) => void;
}

/**
 * Archive Mode (the concept's "living natural history museum" + sharing): lists
 * saved creatures with thumbnails and editable notes, spawns them back into the
 * pool, and exports/imports creatures and whole ecosystems as JSON files.
 */
export class ArchivePanel {
  readonly el: HTMLElement;
  visible = false;
  private list!: HTMLElement;

  constructor(private archive: Archive, private hooks: ArchiveHooks) {
    this.el = document.createElement("div");
    this.el.className = "panel";
    this.el.id = "archive";

    const head = document.createElement("div");
    head.className = "archive-head";
    head.innerHTML = "<h3>Creature Archive</h3>";
    const tools = document.createElement("div");
    tools.className = "archive-tools";
    tools.append(
      smallBtn("Import creature", () => this.importCreature()),
      smallBtn("Export pool", () => downloadJson(this.hooks.exportEcosystem(), "ecosystem.json")),
      smallBtn("Import pool", () => this.importEcosystem()),
    );
    head.appendChild(tools);

    this.list = document.createElement("div");
    this.list.className = "archive-list";
    this.el.append(head, this.list);
    this.render();
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.classList.toggle("visible", this.visible);
    if (this.visible) this.render();
  }

  render(): void {
    const items = this.archive.all();
    if (!items.length) {
      this.list.innerHTML = `<div class="muted">No saved creatures yet. Select one and press <b>s</b>, or save from the Builder.</div>`;
      return;
    }
    this.list.innerHTML = "";
    for (const it of items) this.list.appendChild(this.card(it));
  }

  private card(it: ArchivedCreature): HTMLElement {
    const card = document.createElement("div");
    card.className = "archive-card";

    const img = document.createElement("img");
    img.className = "archive-icon";
    if (it.icon) img.src = it.icon;
    img.width = 48;
    img.height = 48;

    const info = document.createElement("div");
    info.className = "archive-info";
    info.innerHTML =
      `<div class="archive-name">${esc(it.name)}</div>` +
      `<div class="muted">${esc(it.diet)} · gen ${it.generation} · ${esc(it.speciesName)}</div>`;

    const notes = document.createElement("input");
    notes.className = "archive-notes";
    notes.placeholder = "notes…";
    notes.value = it.notes;
    notes.addEventListener("change", () => this.archive.setNotes(it.id, notes.value));
    info.appendChild(notes);

    const actions = document.createElement("div");
    actions.className = "archive-actions";
    actions.append(
      smallBtn("Spawn", () => this.hooks.onSpawn(it.genome)),
      smallBtn("Export", () => downloadJson(exportCreature(it), `${slug(it.name)}.json`)),
      smallBtn("✕", () => {
        this.archive.remove(it.id);
        this.render();
      }),
    );

    card.append(img, info, actions);
    return card;
  }

  private async importCreature(): Promise<void> {
    try {
      const text = await pickJsonFile();
      this.archive.add(importCreature(text));
      this.render();
    } catch (e) {
      console.warn("Import failed", e);
    }
  }

  private async importEcosystem(): Promise<void> {
    try {
      const text = await pickJsonFile();
      this.hooks.importEcosystem(text);
    } catch (e) {
      console.warn("Import failed", e);
    }
  }
}

function smallBtn(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "small-btn";
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}
function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "creature";
}
function esc(s: string): string {
  return s.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch] as string);
}
