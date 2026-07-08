import {
  DEFAULT_OPTIONS,
  SAMPLE_INPUT,
  convertTextToClash,
} from "./converter.mjs";

const elements = {
  input: document.querySelector("#inputText"),
  output: document.querySelector("#outputText"),
  convert: document.querySelector("#convertButton"),
  copy: document.querySelector("#copyButton"),
  download: document.querySelector("#downloadButton"),
  clear: document.querySelector("#clearButton"),
  example: document.querySelector("#exampleButton"),
  importFile: document.querySelector("#importButton"),
  fileInput: document.querySelector("#fileInput"),
  mixedPort: document.querySelector("#mixedPort"),
  bindAddress: document.querySelector("#bindAddress"),
  groupName: document.querySelector("#groupName"),
  allowLan: document.querySelector("#allowLan"),
  renameNodes: document.querySelector("#renameNodes"),
  preserveStructure: document.querySelector("#preserveStructure"),
  rulesTemplate: document.querySelector("#rulesTemplate"),
  statusPill: document.querySelector("#statusPill"),
  stats: document.querySelector("#stats"),
  warnings: document.querySelector("#warnings"),
};

let lastYaml = "";

bootstrap();

function bootstrap() {
  elements.mixedPort.value = DEFAULT_OPTIONS.mixedPort;
  elements.bindAddress.value = DEFAULT_OPTIONS.bindAddress;
  elements.groupName.value = DEFAULT_OPTIONS.groupName;
  elements.allowLan.checked = DEFAULT_OPTIONS.allowLan;
  elements.renameNodes.checked = DEFAULT_OPTIONS.renameNodes;
  elements.preserveStructure.checked = DEFAULT_OPTIONS.preserveStructure;
  elements.rulesTemplate.value = DEFAULT_OPTIONS.rulesTemplate;

  elements.convert.addEventListener("click", handleConvert);
  elements.copy.addEventListener("click", handleCopy);
  elements.download.addEventListener("click", handleDownload);
  elements.clear.addEventListener("click", handleClear);
  elements.example.addEventListener("click", handleExample);
  elements.importFile.addEventListener("click", () => elements.fileInput.click());
  elements.fileInput.addEventListener("change", handleFileImport);

  renderIdleState();
}

function handleConvert() {
  const rawInput = elements.input.value;

  try {
    const result = convertTextToClash(rawInput, readOptions());
    lastYaml = result.yaml;
    elements.output.value = result.yaml;
    renderResult(result);
  } catch (error) {
    lastYaml = "";
    elements.output.value = "";
    renderError(error.message);
  }
}

async function handleCopy() {
  if (!lastYaml) {
    renderError("还没有生成 YAML。");
    return;
  }

  try {
    await navigator.clipboard.writeText(lastYaml);
    setStatus("已复制到剪贴板", "success");
  } catch {
    elements.output.select();
    document.execCommand("copy");
    setStatus("已复制到剪贴板", "success");
  }
}

function handleDownload() {
  if (!lastYaml) {
    renderError("还没有可下载的 YAML。");
    return;
  }

  const blob = new Blob([lastYaml], { type: "text/yaml;charset=utf-8" });
  const anchor = document.createElement("a");
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = `clash-meta-${stamp}.yaml`;
  anchor.click();
  URL.revokeObjectURL(anchor.href);
  setStatus("YAML 已下载", "success");
}

function handleClear() {
  elements.input.value = "";
  elements.output.value = "";
  lastYaml = "";
  renderIdleState();
}

function handleExample() {
  elements.input.value = SAMPLE_INPUT;
  elements.preserveStructure.checked = true;
  handleConvert();
}

async function handleFileImport(event) {
  const [file] = event.target.files || [];
  if (!file) {
    return;
  }

  const text = await file.text();
  elements.input.value = text;
  setStatus(`已载入 ${file.name}`, "success");
}

function readOptions() {
  return {
    mixedPort: Number(elements.mixedPort.value || DEFAULT_OPTIONS.mixedPort),
    bindAddress: elements.bindAddress.value.trim() || DEFAULT_OPTIONS.bindAddress,
    groupName: elements.groupName.value.trim() || DEFAULT_OPTIONS.groupName,
    allowLan: elements.allowLan.checked,
    renameNodes: elements.renameNodes.checked,
    preserveStructure: elements.preserveStructure.checked,
    rulesTemplate: elements.rulesTemplate.value,
  };
}

function renderIdleState() {
  setStatus("等待输入", "idle");
  elements.stats.innerHTML = `
    <li>支持 vmess / vless / trojan / ss / hy2 / hysteria2 / tuic / anytls</li>
    <li>兼容 Clash YAML 和 sing-box JSON</li>
    <li>所有转换都在本地完成，不上传任何内容</li>
  `;
  elements.warnings.innerHTML = "<li>把原始节点文本粘贴进左侧，点一次转换就行。</li>";
}

function renderResult(result) {
  setStatus(`已生成 ${result.meta.total} 个节点`, "success");
  elements.stats.innerHTML = `
    <li>输入类型: ${escapeHtml(result.meta.inputKind)}</li>
    <li>转换节点: ${result.meta.total}</li>
    <li>保留原结构: ${result.meta.preservedStructure ? "是" : "否"}</li>
  `;

  if (result.warnings.length === 0) {
    elements.warnings.innerHTML = "<li>没有发现异常，输出已经准备好了。</li>";
    return;
  }

  elements.warnings.innerHTML = result.warnings
    .map((warning) => `<li>${escapeHtml(warning)}</li>`)
    .join("");
}

function renderError(message) {
  setStatus("转换失败", "error");
  elements.stats.innerHTML = `<li>${escapeHtml(message)}</li>`;
  elements.warnings.innerHTML = "<li>检查一下输入是不是完整的订阅内容、分享链接、Clash YAML，或者 sing-box JSON。</li>";
}

function setStatus(text, tone) {
  elements.statusPill.textContent = text;
  elements.statusPill.dataset.tone = tone;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
