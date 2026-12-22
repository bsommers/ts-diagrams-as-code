import { listThemes, spec } from "../../src/index.js";

interface Sample { name: string; spec: string }

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const editor = $<HTMLTextAreaElement>("editor");
const out = $("out");
const status = $("status");
const picker = $<HTMLSelectElement>("sample");
const themeSel = $<HTMLSelectElement>("theme");
let lastSvg = "";
let timer: ReturnType<typeof setTimeout> | undefined;

function render(): void {
  let text = editor.value;
  try {
    if (themeSel.value) {
      const obj = JSON.parse(text) as Record<string, unknown>;
      obj["theme"] = themeSel.value;
      text = JSON.stringify(obj);
    }
    const t0 = performance.now();
    const svg = spec.loadDiagram(text).renderSvg();
    lastSvg = svg;
    out.innerHTML = svg;
    status.className = "ok";
    status.textContent = `OK, ${svg.length} bytes, ${(performance.now() - t0).toFixed(0)} ms`;
  } catch (e) {
    status.className = "err";
    status.textContent = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  }
}

function schedule(): void {
  clearTimeout(timer);
  timer = setTimeout(render, 250);
}

async function init(): Promise<void> {
  themeSel.append(new Option("(from spec)", ""));
  for (const t of listThemes()) themeSel.append(new Option(t, t));
  const samples = (await (await fetch("samples/index.json")).json()) as Sample[];
  for (const s of samples) picker.append(new Option(s.name, s.name));
  const load = async (name: string): Promise<void> => {
    editor.value = await (await fetch(`samples/${name.replace(/\//g, "__")}.json`)).text();
    render();
  };
  picker.addEventListener("change", () => void load(picker.value));
  themeSel.addEventListener("change", render);
  editor.addEventListener("input", schedule);
  $("download").addEventListener("click", () => {
    if (!lastSvg) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lastSvg], { type: "image/svg+xml" }));
    a.download = "diagram.svg";
    a.click();
    URL.revokeObjectURL(a.href);
  });
  if (samples[0]) await load(samples[0].name);
}

void init();
