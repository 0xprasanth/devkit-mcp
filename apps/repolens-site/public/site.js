// A small snapshot of the package's import graph, independent of the CLI.
const files = [
  { path: "src/analyze.ts", imports: ["src/imports.ts", "src/scan.ts"], exports: ["FileInfo", "analyze", "Report"] },
  { path: "src/cli.ts", imports: ["src/analyze.ts", "src/render.ts"], exports: ["run"] },
  { path: "src/dash.ts", imports: [], exports: ["dash"] },
  { path: "src/imports.ts", imports: [], exports: ["javascript", "resolveFile", "parseSource"] },
  { path: "src/render.ts", imports: ["src/analyze.ts"], exports: ["markdown", "html"] },
  { path: "src/scan.ts", imports: [], exports: ["readSmallFile", "scan"] },
  { path: "test/onboard.test.ts", imports: ["src/analyze.ts"], exports: [] },
];

const tree = document.querySelector("#files");
const search = document.querySelector('input[type="search"]');
const select = document.querySelector("select");
const graph = document.querySelector("#graph");
const lanes = graph.querySelectorAll(".lane > div");
const edges = graph.querySelector(".edges");
const folders = new Map();
const rows = new Map();

function fileLabel(path) {
  const label = document.createElement("span");
  label.className = "filename";
  label.textContent = path.split("/").pop();
  return label;
}

function fileButton(path) {
  const button = document.createElement("button");
  button.append(fileLabel(path));
  button.onclick = () => show(path);
  return button;
}

for (const { path } of files) {
  const name = path.split("/")[0];
  if (!folders.has(name)) {
    const folder = document.createElement("details");
    const summary = document.createElement("summary");
    summary.innerHTML = '<svg aria-hidden="true"><use href="#folder"/></svg>';
    summary.append(name);
    folder.open = true;
    folder.append(summary);
    folders.set(name, folder);
    tree.append(folder);
  }
  const button = fileButton(path);
  rows.set(path, button);
  folders.get(name).append(button);
  select.add(new Option(path, path));
}

function filter() {
  const query = search.value.trim().toLowerCase();
  for (const file of files) {
    rows.get(file.path).hidden = ![file.path, ...file.exports].some(value => value.toLowerCase().includes(query));
  }
  for (const folder of folders.values()) {
    folder.hidden = !folder.querySelector("button:not([hidden])");
    folder.open = true;
  }
  document.querySelector("#empty").hidden = !!tree.querySelector("button:not([hidden])");
}

search.oninput = filter;
search.onkeydown = event => {
  if (event.key === "Enter") tree.querySelector("button:not([hidden])")?.click();
};
select.onchange = () => show(select.value);

function drawEdges() {
  edges.replaceChildren();
  const origin = graph.getBoundingClientRect();
  if (!origin.width) return;
  const center = graph.querySelector(".selected").getBoundingClientRect();
  for (const node of graph.querySelectorAll("button")) {
    const target = node.getBoundingClientRect();
    const incoming = target.left < center.left;
    const [start, end] = incoming ? [target, center] : [center, target];
    const x = start.right - origin.left, y = start.top + start.height / 2 - origin.top;
    const u = end.left - origin.left, v = end.top + end.height / 2 - origin.top;
    const mid = (x + u) / 2;
    const path = document.createElementNS(edges.namespaceURI, "path");
    path.setAttribute("d", `M${x} ${y} C${mid} ${y} ${mid} ${v} ${u - 2} ${v} m-5 -4 5 4 -5 4`);
    path.setAttribute("stroke", incoming ? "var(--blue)" : "var(--accent)");
    edges.append(path);
  }
}

function show(path) {
  const file = files.find(f => f.path === path);
  const row = rows.get(path);
  if (row.hidden) {
    search.value = "";
    filter();
  }
  tree.querySelector("[aria-current]")?.removeAttribute("aria-current");
  row.setAttribute("aria-current", "true");
  row.parentElement.open = true;
  select.value = path;

  const incoming = files.filter(f => f.imports.includes(path)).map(f => f.path);
  [incoming, [path], file.imports].forEach((paths, index) => {
    const lane = lanes[index];
    lane.replaceChildren();
    for (const item of paths) {
      const node = item === path ? document.createElement("div") : fileButton(item);
      if (item === path) {
        node.className = "selected";
        node.append(fileLabel(item));
      }
      const dir = document.createElement("small");
      dir.textContent = item.split("/")[0] + "/";
      node.append(dir);
      lane.append(node);
    }
    if (!paths.length) lane.textContent = "None";
  });

  const symbols = document.querySelector(".exports");
  symbols.textContent = "Named exports";
  for (const name of file.exports.length ? file.exports : ["None"]) {
    const code = document.createElement("code");
    code.textContent = name;
    symbols.append(code);
  }
  drawEdges();
}

show(files[0].path);
new ResizeObserver(drawEdges).observe(graph);

const demo = document.querySelector("#demo");
const panel = document.querySelector(".window");
const dialog = document.querySelector("dialog");
const resize = document.querySelector("#resize");

function setExpanded(expanded) {
  resize.title = expanded ? "Close expanded demo" : "Expand demo";
  resize.setAttribute("aria-label", resize.title);
  resize.querySelector("use").setAttribute("href", expanded ? "#close" : "#expand");
  demo.style.height = expanded ? demo.offsetHeight + "px" : "";
  (expanded ? dialog : demo).append(panel);
  if (expanded) dialog.showModal();
  resize.focus({ preventScroll: true });
}
resize.onclick = () => dialog.open ? dialog.close() : setExpanded(true);
dialog.onclose = () => setExpanded(false);

for (const command of document.querySelectorAll(".command")) {
  const button = command.querySelector("button");
  const status = command.querySelector('[role="status"]');
  const code = command.querySelector("code");
  let timer;
  button.onclick = async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.querySelector("use").setAttribute("href", "#check");
      status.textContent = "Copied!";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = "Command selected. Copy manually.";
    }
    timer = setTimeout(() => {
      status.textContent = "";
      button.querySelector("use").setAttribute("href", "#copy");
    }, 2400);
  };
}
