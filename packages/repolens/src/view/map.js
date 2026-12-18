const get = id => document.getElementById(id);
const report = JSON.parse(get("report").textContent);
const { files, tour } = report;
get("download").href = URL.createObjectURL(new Blob([report.guide], { type: "text/markdown;charset=utf-8" }));
const byPath = new Map(files.map(file => [file.path, file]));
const tree = get("tree");
const graph = get("graph");
const steps = get("steps");
const search = get("search");
const links = new Map();
const base = path => path.split("/").at(-1);
const dir = path => path.slice(0, -base(path).length) || "./";
let current;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(path, label) {
  const a = element("a", label);
  a.href = "#" + encodeURIComponent(path);
  a.title = path;
  return a;
}

function filterTree() {
  const query = search.value.trim().toLowerCase();
  for (const file of files) {
    const match = !query || file.path.toLowerCase().includes(query) ||
      file.symbols.some(symbol => symbol.name.toLowerCase().includes(query));
    links.get(file.path).hidden = !match;
  }
  for (const folder of tree.querySelectorAll("details")) {
    folder.hidden = !folder.querySelector("a:not([hidden])");
    folder.open = query ? !folder.hidden : folder.contains(links.get(current));
  }
  get("count").textContent = tree.querySelectorAll("a:not([hidden])").length + " / " + files.length;
}

function buildTree() {
  const folders = new Map([["", tree]]);
  for (const { path } of files) {
    let prefix = "";
    let parent = tree;
    for (const part of path.split("/").slice(0, -1)) {
      prefix += part + "/";
      if (!folders.has(prefix)) {
        const folder = element("details");
        const children = element("div");
        folder.append(element("summary", part), children);
        parent.append(folder);
        folders.set(prefix, children);
      }
      parent = folders.get(prefix);
    }
    const a = link(path, base(path));
    parent.append(a);
    links.set(path, a);
  }
  search.oninput = filterTree;
  search.onkeydown = event => {
    if (event.key === "Enter") tree.querySelector("a:not([hidden])")?.click();
  };
}

// Measure the rendered nodes to keep arrowheads aligned after wrapping or expanding a lane.
function drawConnections() {
  const svg = graph.querySelector("svg");
  if (!svg || !svg.clientWidth) return;
  const box = svg.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
  const center = graph.querySelector(".focus").getBoundingClientRect();
  svg.replaceChildren();
  for (const node of graph.querySelectorAll("a.node")) {
    const rect = node.getBoundingClientRect();
    const incoming = rect.left < center.left;
    const [from, to] = incoming ? [rect, center] : [center, rect];
    const x = from.right - box.left, y = from.top + from.height / 2 - box.top;
    const end = to.left - box.left, bottom = to.top + to.height / 2 - box.top;
    const mid = (x + end) / 2;
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", `M${x} ${y} C${mid} ${y} ${mid} ${bottom} ${end-2} ${bottom} m-6 -4 l6 4 -6 4`);
    path.setAttribute("stroke", incoming ? "#6582be" : "#269688");
    path.setAttribute("stroke-width", "1.6");
    path.setAttribute("fill", "none");
    svg.append(path);
  }
}

function lane(title, paths, focus = false, areas = false) {
  const column = element("div", undefined, "lane");
  const nodes = element("div", undefined, "nodes");
  column.append(element("h2", focus ? title : title + " · " + paths.length), nodes);
  if (!paths.length) nodes.append(element("span", "No links detected", "none"));
  let shown = 0;
  function more() {
    for (const path of paths.slice(shown, shown + 6)) {
      const area = areas && areaByName.get(path);
      const card = focus ? element("div") : link(area ? area.start : path);
      card.className = focus ? "node focus" : "node";
      if (area) card.append(element("strong", path + "/"), element("small", area.count === 1 ? "1 file" : area.count + " files"));
      else card.append(element("strong", base(path)), element("small", dir(path)));
      nodes.append(card);
      shown++;
    }
    if (shown < paths.length) {
      const button = element("button", `Show more (${paths.length - shown})`);
      button.onclick = () => { button.remove(); more(); };
      nodes.append(button);
    }
  }
  more();
  graph.append(column);
}

function group(label, items) {
  if (!items.length) return;
  const section = element("section");
  section.append(element("h2", label));
  for (const item of items) {
    const chip = element("span", item.name ?? item, "chip");
    if (item.line) chip.append(element("small", "L" + item.line));
    section.append(chip);
  }
  get("details").append(section);
}

function overview() {
  if (!report.areas.length) return;
  const areas = get("areas");
  areas.append(element("h2", "Where things live"));
  for (const area of report.areas) {
    const row = link(area.start);
    const label = element("strong", area.dir + "/");
    label.append(element("small", area.count === 1 ? "1 file" : area.count + " files"));
    row.append(label, element("span", area.description), element("code", base(area.start) + " ↗"));
    areas.append(row);
  }
}

function showImpact(file) {
  const panel = get("impact");
  const seen = new Set([file.path]);
  for (const path of seen) for (const next of incoming.get(path)) seen.add(next);
  seen.delete(file.path);
  const tests = [...seen].filter(path => byPath.get(path).kind === "Test");
  panel.replaceChildren(element("summary", `Impact · ${seen.size} dependents · ${tests.length} related tests`));
  const direct = new Set(incoming.get(file.path));
  for (const path of seen) {
    const row = link(path, path);
    row.prepend(element("small", byPath.get(path).kind === "Test" ? "Test" : direct.has(path) ? "Direct" : "Indirect"));
    panel.append(row);
  }
}

function show() {
  let path;
  try { path = decodeURIComponent(location.hash.slice(1)); } catch { path = ""; }
  const file = byPath.get(path) ?? byPath.get(tour[0]);
  if (!file) {
    get("summary").textContent = "No visible files found. Check the directory and its ignore rules.";
    for (const id of ["tour", "viewport", "tools", "trace", "impact"]) get(id).hidden = true;
    return;
  }
  links.get(current)?.removeAttribute("aria-current");
  current = file.path;
  const active = links.get(current);
  if (active.hidden) search.value = "";
  filterTree();
  active.setAttribute("aria-current", "page");
  active.scrollIntoView({block:"nearest", inline:"nearest"});
  const step = tour.indexOf(current);
  steps.value = String(step);
  get("prev").disabled = step <= 0;
  get("next").disabled = step === tour.length - 1;
  get("prev").onclick = () => links.get(tour[step - 1]).click();
  get("next").onclick = () => links.get(tour[step + 1]).click();
  const title = element("div", undefined, "title");
  title.append(element("h1", base(current)), element("span", file.entry.length ? "Entry point" : file.kind, "badge"));
  get("summary").replaceChildren(element("div", dir(current), "path"), title, element("p", file.purpose));
  graph.replaceChildren(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  drawMap(file);
  get("route").replaceChildren();
  showImpact(file);
  get("details").replaceChildren();
  group("Named exports", file.symbols);
  group("Other modules", file.external);
  group("Unresolved paths", file.unresolved);
  const pkg = report.packages.find(p => p.path === current);
  if (pkg) {
    group("Package scripts", pkg.scripts);
    group("Runtime dependencies", pkg.dependencies);
  }
  document.querySelector("main").scrollTop = 0;
  requestAnimationFrame(drawConnections);
}

/* explorer */

document.title = report.name + " · RepoLens";
get("repo").textContent = report.name;
if (report.warnings.length) get("warnings").textContent = report.warnings.length + " scan warnings in the guide.";
steps.add(new Option("Jump to a step…", "-1", false, false));
steps.options[0].disabled = true;
tour.forEach((path, i) => steps.add(new Option(`${i+1} / ${tour.length}   ${path}`, i)));
steps.onchange = () => links.get(tour[Number(steps.value)]).click();
buildTree();
overview();
new ResizeObserver(drawConnections).observe(graph);
window.addEventListener("hashchange", show);
show();
