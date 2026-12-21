import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateLandedCost,
  calculateUnitCost,
  fetchPubChemCompound,
  formatSrtAsVtt,
  parseSdf3d,
  renderMoleculeSvg,
} from "../src/core/workspaces.js";
import { classifyAiTask } from "../supabase/functions/_shared/ai-routing.js";
import { renderModuleWorkspace } from "../src/modules/workspaces.js";
import { readFile } from "node:fs/promises";

const manifest = JSON.parse(await readFile(new URL("../src/modules/manifest.json", import.meta.url), "utf8"));

const atomLine = (x, y, z, element) => (
  `${x.toFixed(4).padStart(10)}${y.toFixed(4).padStart(10)}${z.toFixed(4).padStart(10)} ${element.padStart(3)}`
);

const sdf = [
  "PubChem",
  "  Generated for unit test",
  "",
  "  2  1  0  0  0  0            999 V2000",
  atomLine(0, 0, 0, "C"),
  atomLine(1.2, 0, 0, "O"),
  "  1  2  1  0  0  0  0",
  "M  END",
  "$$$$",
].join("\n");

test("unit costing uses the six user-entered cost elements and material wastage", () => {
  assert.deepEqual(calculateUnitCost({
    fabric: 10,
    accessories: 1,
    cutting: 1,
    finishing: 1,
    packaging: 1,
    overhead: 1,
    wastagePercent: 10,
  }), { material: 11, total: 16 });
  assert.throws(() => calculateUnitCost({
    fabric: -1,
    accessories: 0,
    cutting: 0,
    finishing: 0,
    packaging: 0,
    overhead: 0,
    wastagePercent: 0,
  }), /non-negative/);
  assert.throws(() => calculateUnitCost({
    fabric: 0, accessories: 0, cutting: 0, finishing: 0, packaging: 0, overhead: 0, wastagePercent: 101,
  }), /must not exceed 100/);
});

test("landed costing derives customs value, duty, fees, and per-unit cost", () => {
  assert.deepEqual(calculateLandedCost({
    goods: 100,
    freight: 10,
    insurance: 2,
    dutyPercent: 10,
    fees: 5,
    quantity: 3,
  }), { customsValue: 112, duty: 11.2, total: 128.2, unitCost: 42.73 });
  assert.throws(() => calculateLandedCost({
    goods: 100, freight: 0, insurance: 0, dutyPercent: 0, fees: 0, quantity: 0,
  }), /quantity greater than zero/);
  assert.throws(() => calculateLandedCost({
    goods: 0, freight: 0, insurance: 0, dutyPercent: 101, fees: 0, quantity: 1,
  }), /must not exceed 100/);
});

test("PubChem SDF parsing validates atom and bond references", () => {
  const parsed = parseSdf3d(sdf);
  assert.equal(parsed.atoms.length, 2);
  assert.equal(parsed.atoms[1].element, "O");
  assert.deepEqual(parsed.bonds, [{ from: 0, to: 1, order: 1 }]);
  assert.throws(() => parseSdf3d(sdf.replace("  1  2  1", "  1  4  1")), /invalid bond/);
});

test("PubChem lookup binds published properties to a live 3D record", async () => {
  const calls = [];
  const fetcher = async (url) => {
    calls.push(url);
    if (url.includes("/property/")) {
      return {
        ok: true,
        json: async () => ({
          PropertyTable: { Properties: [{
            CID: 962,
            Title: "Glucose",
            MolecularFormula: "C6H12O6",
            MolecularWeight: 180.16,
          }] },
        }),
      };
    }
    return { ok: true, text: async () => sdf };
  };
  const compound = await fetchPubChemCompound("glucose", fetcher);
  assert.equal(compound.cid, 962);
  assert.equal(compound.formula, "C6H12O6");
  assert.equal(compound.atoms.length, 2);
  assert.equal(calls.length, 2);
  assert.match(renderMoleculeSvg(compound), /aria-label="Rotatable PubChem molecular structure"/);
});

test("AI task classification and SRT-to-VTT conversion handle supported inputs", () => {
  assert.equal(classifyAiTask("Review this chemical molecule"), "science");
  assert.equal(classifyAiTask("Debug this TypeScript API"), "coding");
  assert.equal(classifyAiTask("Summarize this document"), "general");
  assert.equal(
    formatSrtAsVtt("1\n00:00:01,000 --> 00:00:02,500\nHello"),
    "WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello\n",
  );
  assert.throws(() => formatSrtAsVtt("not a cue"), /valid SRT time range/);
});

test("each integrated module renders its catalog-backed workspace", async () => {
  for (const id of [
    "ai-routing",
    "accounting-erp",
    "simulation-3d",
    "design-reverse-engineering",
    "themes-i18n",
    "digital-media",
    "global-trade",
  ]) {
    const entry = manifest.modules.find((module) => module.id === id);
    const catalog = JSON.parse(await readFile(
      new URL(`../src/modules/${entry.catalog}`, import.meta.url),
      "utf8",
    ));
    const html = renderModuleWorkspace(catalog.module);
    assert.doesNotMatch(html, /No workspace is registered/);
    assert.ok(html.includes(catalog.module.name.replaceAll("&", "&amp;")));
  }
});
