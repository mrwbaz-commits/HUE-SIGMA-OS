const formatter = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });

export function calculateUnitCost(values) {
  const amounts = [
    values.fabric,
    values.accessories,
    values.cutting,
    values.finishing,
    values.packaging,
    values.overhead,
    values.wastagePercent,
  ];
  if (amounts.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error("Enter non-negative numbers for every cost field.");
  }
  if (values.wastagePercent > 100) throw new Error("Wastage must not exceed 100%.");

  const material = roundMoney(values.fabric * (1 + values.wastagePercent / 100));
  const total = roundMoney(
    material + values.accessories + values.cutting + values.finishing + values.packaging + values.overhead,
  );
  return { material, total };
}

export function calculateLandedCost(values) {
  const inputs = [
    values.goods,
    values.freight,
    values.insurance,
    values.dutyPercent,
    values.fees,
    values.quantity,
  ];
  if (inputs.some((value) => !Number.isFinite(value) || value < 0) || values.quantity === 0) {
    throw new Error("Enter non-negative amounts and a quantity greater than zero.");
  }
  if (values.dutyPercent > 100) throw new Error("Duty rate must not exceed 100%.");

  const customsValue = roundMoney(values.goods + values.freight + values.insurance);
  const duty = roundMoney(customsValue * values.dutyPercent / 100);
  const total = roundMoney(customsValue + duty + values.fees);
  return { customsValue, duty, total, unitCost: roundMoney(total / values.quantity) };
}

export function inspectSvg(source) {
  if (typeof source !== "string" || source.length > 5_000_000) {
    throw new Error("Choose an SVG file smaller than 5 MB.");
  }
  const parser = new DOMParser();
  const document = parser.parseFromString(source, "image/svg+xml");
  if (document.querySelector("parsererror") || document.documentElement.localName !== "svg") {
    throw new Error("The selected file is not a valid SVG document.");
  }

  const root = document.documentElement;
  const viewBox = root.getAttribute("viewBox");
  const dimensions = viewBox?.trim().split(/[ ,]+/).map(Number);
  if (!dimensions || dimensions.length !== 4 || dimensions.some((value) => !Number.isFinite(value))) {
    throw new Error("The SVG must declare a numeric viewBox to measure its canvas.");
  }
  return {
    width: dimensions[2],
    height: dimensions[3],
    elements: root.querySelectorAll("*").length,
    scripts: root.querySelectorAll("script, foreignObject").length,
  };
}

export function parseSdf3d(source) {
  if (typeof source !== "string" || source.length > 5_000_000) {
    throw new Error("The molecular record is empty or too large.");
  }
  const lines = source.split(/\r?\n/);
  if (lines.length < 5 || !/V2000/.test(lines[3] ?? "")) {
    throw new Error("PubChem did not return a supported 3D SDF record.");
  }

  const atomCount = Number(lines[3].slice(0, 3).trim());
  const bondCount = Number(lines[3].slice(3, 6).trim());
  if (!Number.isInteger(atomCount) || atomCount < 1 || atomCount > 5000
    || !Number.isInteger(bondCount) || bondCount < 0 || bondCount > 10000) {
    throw new Error("The molecular record has invalid atom or bond counts.");
  }

  const atoms = lines.slice(4, 4 + atomCount).map((line) => {
    const [x, y, z] = [Number(line.slice(0, 10)), Number(line.slice(10, 20)), Number(line.slice(20, 30))];
    const element = line.slice(31, 34).trim();
    if (![x, y, z].every(Number.isFinite) || !/^[A-Z][a-z]?$/.test(element)) {
      throw new Error("The molecular record contains an invalid atom coordinate.");
    }
    return { x, y, z, element };
  });
  const bonds = lines.slice(4 + atomCount, 4 + atomCount + bondCount).map((line) => {
    const from = Number(line.slice(0, 3).trim()) - 1;
    const to = Number(line.slice(3, 6).trim()) - 1;
    const order = Number(line.slice(6, 9).trim());
    if (!Number.isInteger(from) || !Number.isInteger(to)
      || from < 0 || from >= atomCount || to < 0 || to >= atomCount
      || !Number.isInteger(order) || order < 1 || order > 3) {
      throw new Error("The molecular record contains an invalid bond.");
    }
    return { from, to, order };
  });

  return { atoms, bonds };
}

export function formatSrtAsVtt(source) {
  const entries = source.trim().replace(/^\uFEFF/, "").split(/\r?\n\s*\r?\n/);
  if (!source.trim()) throw new Error("Paste subtitle cues before converting.");
  const cues = entries.map((entry) => {
    const lines = entry.split(/\r?\n/);
    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex < 0 || !/^\d{2}:\d{2}:\d{2}[,.]\d{3}\s+-->\s+\d{2}:\d{2}:\d{2}[,.]\d{3}/.test(lines[timingIndex])) {
      throw new Error("Each subtitle cue needs a valid SRT time range.");
    }
    const timing = lines[timingIndex].replaceAll(",", ".");
    const text = lines.slice(timingIndex + 1).join("\n").trim();
    if (!text) throw new Error("Subtitle cues cannot be empty.");
    return `${timing}\n${text}`;
  });
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

export async function fetchPubChemCompound(query, fetcher = fetch) {
  const clean = query.trim();
  if (!clean) throw new Error("Enter a compound name to search PubChem.");
  const base = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound";
  const propertiesUrl = `${base}/name/${encodeURIComponent(clean)}/property/Title,MolecularFormula,MolecularWeight,IUPACName/JSON`;
  let propertiesResponse;
  try {
    propertiesResponse = await fetcher(propertiesUrl);
  } catch {
    throw new Error("Unable to reach NCBI PubChem. Check the network and try again.");
  }
  if (!propertiesResponse.ok) {
    throw new Error(`PubChem compound lookup failed (${propertiesResponse.status}).`);
  }
  const propertiesJson = await propertiesResponse.json();
  const property = propertiesJson?.PropertyTable?.Properties?.[0];
  if (!property?.CID || !property.MolecularFormula || !property.MolecularWeight) {
    throw new Error("PubChem returned no verified compound properties for that query.");
  }

  let structureResponse;
  try {
    structureResponse = await fetcher(`${base}/cid/${property.CID}/SDF?record_type=3d`);
  } catch {
    throw new Error("Unable to reach NCBI PubChem for the 3D structure. Check the network and try again.");
  }
  if (!structureResponse.ok) {
    throw new Error(`PubChem 3D structure lookup failed (${structureResponse.status}).`);
  }
  const structure = parseSdf3d(await structureResponse.text());
  return {
    cid: property.CID,
    title: property.Title,
    formula: property.MolecularFormula,
    molecularWeight: property.MolecularWeight,
    iupacName: property.IUPACName,
    url: `https://pubchem.ncbi.nlm.nih.gov/compound/${property.CID}`,
    ...structure,
  };
}

export function renderMoleculeSvg(compound, rotation = 0) {
  const radians = rotation * Math.PI / 180;
  const points = compound.atoms.map((atom) => ({
    ...atom,
    px: atom.x * Math.cos(radians) + atom.z * Math.sin(radians),
    py: atom.y,
  }));
  const maxExtent = Math.max(1, ...points.flatMap(({ px, py }) => [Math.abs(px), Math.abs(py)]));
  const scale = 130 / maxExtent;
  const xy = ({ px, py }) => ({ x: 180 + px * scale, y: 145 - py * scale });
  const bonds = compound.bonds.map(({ from, to, order }) => {
    const a = xy(points[from]);
    const b = xy(points[to]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const offsets = order === 3 ? [-3, 0, 3] : order === 2 ? [-2, 2] : [0];
    return offsets.map((offset) => {
      const ox = -dy / length * offset;
      const oy = dx / length * offset;
      return `<line x1="${a.x + ox}" y1="${a.y + oy}" x2="${b.x + ox}" y2="${b.y + oy}" stroke="#8892a6" stroke-width="2" />`;
    }).join("");
  }).join("");
  const atoms = points.map((atom) => {
    const p = xy(atom);
    return `<g><circle cx="${p.x}" cy="${p.y}" r="11" fill="#171c2b" stroke="#77e3d0" stroke-width="2" /><text x="${p.x}" y="${p.y + 4}" fill="#f0f2f8" text-anchor="middle" font-size="9">${atom.element}</text></g>`;
  }).join("");
  return `<svg class="molecule-view" viewBox="0 0 360 290" role="img" aria-label="Rotatable PubChem molecular structure">${bonds}${atoms}</svg>`;
}

export function escapeWorkspaceHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

export function formatUsd(value) {
  return formatter.format(value);
}

const roundMoney = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
