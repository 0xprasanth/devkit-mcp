const areaByName = new Map(report.areas.map(area => [area.dir, area]));
const outgoing = new Map(), incoming = new Map();
let architecture = false;

function indexLinks() {
  for (const file of files) incoming.set(file.path, []);
  for (const file of files) {
    const targets = get("runtime").checked
      ? [...new Set(file.references.filter(ref => !ref.typeOnly).map(ref => ref.target))]
      : file.imports;
    outgoing.set(file.path, targets);
    for (const path of targets) incoming.get(path).push(file.path);
  }
}

function drawMap(file) {
  const connections = get("connections");
  connections.replaceChildren();
  if (!architecture) {
    lane("Imported by", incoming.get(file.path));
    lane("Selected file", [current], true);
    lane("Imports", outgoing.get(file.path));
    return;
  }
  const sources = new Set(), destinations = new Set();
  const edges = element("details");
  let count = 0;
  for (const source of files) {
    for (const path of outgoing.get(source.path)) {
      const target = byPath.get(path);
      if (source.area === target.area) continue;
      if (source.area === file.area) destinations.add(target.area);
      else if (target.area === file.area) sources.add(source.area);
      else continue;
      const row = element("div");
      row.append(link(source.path, source.path), " → ", link(path, path));
      edges.append(row);
      count++;
    }
  }
  lane("Imported by", [...sources], false, true);
  lane("Selected area", [file.area], true, true);
  lane("Imports", [...destinations], false, true);
  edges.prepend(element("summary", count + " imports across area boundaries"));
  connections.append(edges);
}

for (const id of ["architecture", "files"]) {
  get(id).onclick = () => {
    architecture = id === "architecture";
    get("files").setAttribute("aria-pressed", String(!architecture));
    get("architecture").setAttribute("aria-pressed", String(architecture));
    show();
  };
}

get("runtime").onchange = () => { indexLinks(); show(); };
indexLinks();
for (const file of files) get("choices").append(new Option(file.path, file.path));
get("trace").onsubmit = event => {
  event.preventDefault();
  const end = get("target").value;
  const route = get("route");
  route.replaceChildren();
  if (!byPath.has(end)) {
    route.textContent = "Choose a file from the project tree.";
    return;
  }
  const parents = new Map([[current, null]]);
  for (const path of parents.keys()) {
    if (path === end) break;
    for (const next of outgoing.get(path)) if (!parents.has(next)) parents.set(next, path);
  }
  if (!parents.has(end)) {
    route.textContent = "No import path found with these filters.";
    return;
  }
  for (let path = end; path !== null; path = parents.get(path)) {
    if (route.childNodes.length) route.prepend(" → ");
    route.prepend(link(path, path));
  }
};

let scale = 100;
const viewport = get("viewport");
function zoom(value) {
  scale = Math.min(200, Math.max(60, value));
  graph.style.zoom = scale + "%";
  graph.style.minWidth = scale > 100 ? viewport.clientWidth + "px" : "";
  get("scale").textContent = scale + "%";
  requestAnimationFrame(drawConnections);
}
get("smaller").onclick = () => zoom(scale - 20);
get("larger").onclick = () => zoom(scale + 20);
get("scale").onclick = () => zoom(100);
window.addEventListener("resize", () => zoom(scale));
viewport.onpointerdown = event => {
  if (event.pointerType !== "mouse" || event.button || event.target.closest("a,button")) return;
  viewport.setPointerCapture(event.pointerId);
  viewport.onpointermove = move => viewport.scrollBy(-move.movementX, -move.movementY);
};
viewport.onlostpointercapture = () => { viewport.onpointermove = null; };
