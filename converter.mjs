import { parse as parseYaml, stringify as stringifyYaml } from "./node_modules/yaml/browser/index.js";

export const DEFAULT_RULES_TEMPLATE = [
  "PROCESS-NAME,nac_agent.exe,DIRECT",
  "PROCESS-NAME,GameViewer.exe,DIRECT",
  "PROCESS-NAME,GameViewerService.exe,DIRECT",
  "PROCESS-NAME,Ingress.exe,DIRECT",
  "MATCH,{{GROUP}}",
].join("\n");

export const DEFAULT_OPTIONS = {
  mixedPort: 7890,
  allowLan: true,
  bindAddress: "*",
  mode: "rule",
  logLevel: "info",
  groupName: "🚀 节点选择",
  renameNodes: true,
  preserveStructure: true,
  rulesTemplate: DEFAULT_RULES_TEMPLATE,
};

export const SAMPLE_INPUT = `mixed-port: 7890
allow-lan: true
bind-address: "*"
proxies:
  - name: Fast Tunnel
    type: anytls
    server: hk-demo.example.com
    port: 443
    password: "11111111-1111-1111-1111-111111111111"
    sni: hk-demo.example.com

  - name: Reality Node
    type: vless
    server: 34.80.208.217
    port: 14685
    uuid: "11111111-1111-1111-1111-111111111111"
    network: tcp
    tls: true
    flow: xtls-rprx-vision
    servername: apple.com
    client-fingerprint: chrome
    reality-opts:
      public-key: EXAMPLEPUBLICKEY0000000000000000000000000
      short-id: c79188d2

  - name: VMess Node
    type: vmess
    server: sg-demo.example.com
    port: 2083
    uuid: "11111111-1111-1111-1111-111111111111"
    alterId: 0
    cipher: auto
    network: ws
    tls: true
    servername: sg-demo.example.com
    ws-opts:
      path: /demo-vm
      headers:
        Host: sg-demo.example.com

proxy-groups:
  - name: 🚀 节点选择
    type: select
    proxies:
      - Fast Tunnel
      - Reality Node
      - VMess Node

rules:
  - MATCH,🚀 节点选择
`;

const TOP_LEVEL_PROXY_KEYS = new Set(["proxies", "proxy-groups", "rules"]);
const SUPPORTED_URL_SCHEMES = ["vmess", "vless", "trojan", "ss", "hy2", "hysteria2", "tuic", "anytls"];
const DEFAULT_HEADERS = {
  "mixed-port": DEFAULT_OPTIONS.mixedPort,
  "allow-lan": DEFAULT_OPTIONS.allowLan,
  "bind-address": DEFAULT_OPTIONS.bindAddress,
  mode: DEFAULT_OPTIONS.mode,
  "log-level": DEFAULT_OPTIONS.logLevel,
};

const REGION_PATTERNS = [
  { flag: "🇭🇰", label: "Hong Kong", patterns: [/香港/i, /\bhk\b/i, /hong[-\s]?kong/i, /\bhkg\b/i] },
  { flag: "🇸🇬", label: "Singapore", patterns: [/新加坡/i, /\bsg\b/i, /singapore/i, /\bsgp\b/i] },
  { flag: "🇯🇵", label: "Japan", patterns: [/日本/i, /\bjp\b/i, /japan/i, /tokyo/i, /osaka/i] },
  { flag: "🇺🇸", label: "United States", patterns: [/美国/i, /\bus\b/i, /united[-\s]?states/i, /\busa\b/i, /los[-\s]?angeles/i, /seattle/i, /san[-\s]?jose/i] },
  { flag: "🇹🇼", label: "Taiwan", patterns: [/台湾/i, /\btw\b/i, /taiwan/i, /taipei/i] },
  { flag: "🇰🇷", label: "Korea", patterns: [/韩国/i, /\bkr\b/i, /korea/i, /seoul/i] },
  { flag: "🇩🇪", label: "Germany", patterns: [/德国/i, /\bde\b/i, /germany/i, /frankfurt/i] },
  { flag: "🇬🇧", label: "United Kingdom", patterns: [/英国/i, /\buk\b/i, /united[-\s]?kingdom/i, /london/i] },
  { flag: "🇫🇷", label: "France", patterns: [/法国/i, /\bfr\b/i, /france/i, /paris/i] },
  { flag: "🇨🇦", label: "Canada", patterns: [/加拿大/i, /\bca\b/i, /canada/i, /toronto/i, /vancouver/i] },
  { flag: "🇦🇺", label: "Australia", patterns: [/澳大利亚/i, /\bau\b/i, /australia/i, /sydney/i, /melbourne/i] },
  { flag: "🇮🇳", label: "India", patterns: [/印度/i, /\bin\b/i, /india/i, /mumbai/i, /delhi/i] },
];

const TYPE_THEME = {
  anytls: { icon: "🔐", label: "AnyTLS" },
  hysteria2: { icon: "🚀", label: "Hysteria2" },
  hy2: { icon: "🚀", label: "Hysteria2" },
  tuic: { icon: "🌌", label: "TUIC" },
  vless: { icon: "💎", label: "VLESS" },
  vmess: { icon: "🌐", label: "VMess" },
  trojan: { icon: "🛡️", label: "Trojan" },
  ss: { icon: "⚡", label: "Shadowsocks" },
};

export function convertTextToClash(rawInput, userOptions = {}) {
  const options = normalizeOptions(userOptions);
  const warnings = [];
  const parsedInput = parseInput(rawInput, warnings);
  const normalized = [];

  for (const proxy of parsedInput.proxies) {
    const cleaned = normalizeProxy(proxy, options);
    if (!cleaned) {
      continue;
    }
    const validation = validateProxy(cleaned);
    if (validation.length > 0) {
      warnings.push(`已跳过不完整节点: ${validation.join("、")}`);
      continue;
    }
    normalized.push(cleaned);
  }

  if (normalized.length === 0) {
    throw new Error("没有识别到可转换的节点。请粘贴 vmess/vless/trojan/ss/hy2/tuic/anytls 链接、Clash YAML，或 sing-box JSON。");
  }

  const { proxies, nameMap } = applyNames(normalized, options.renameNodes);
  const config = buildConfig(parsedInput, proxies, nameMap, options);
  const yaml = stringifyConfig(config);

  return {
    yaml,
    config,
    warnings,
    meta: {
      inputKind: parsedInput.kind,
      total: proxies.length,
      preservedStructure: Boolean(options.preserveStructure && parsedInput.hasStructure),
    },
  };
}

function normalizeOptions(userOptions) {
  return {
    ...DEFAULT_OPTIONS,
    ...userOptions,
    mixedPort: toInt(userOptions.mixedPort, DEFAULT_OPTIONS.mixedPort),
    allowLan: toBool(userOptions.allowLan, DEFAULT_OPTIONS.allowLan),
    bindAddress: userOptions.bindAddress || DEFAULT_OPTIONS.bindAddress,
    mode: userOptions.mode || DEFAULT_OPTIONS.mode,
    logLevel: userOptions.logLevel || DEFAULT_OPTIONS.logLevel,
    groupName: userOptions.groupName || DEFAULT_OPTIONS.groupName,
    renameNodes: toBool(userOptions.renameNodes, DEFAULT_OPTIONS.renameNodes),
    preserveStructure: toBool(userOptions.preserveStructure, DEFAULT_OPTIONS.preserveStructure),
    rulesTemplate: typeof userOptions.rulesTemplate === "string" ? userOptions.rulesTemplate : DEFAULT_OPTIONS.rulesTemplate,
  };
}

function parseInput(rawInput, warnings) {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    throw new Error("输入为空，请先粘贴节点文本。");
  }

  const expanded = expandSubscription(raw);
  const jsonResult = tryParseJsonInput(expanded, warnings);
  if (jsonResult) {
    return jsonResult;
  }

  const yamlResult = tryParseYamlInput(expanded, warnings);
  if (yamlResult) {
    return yamlResult;
  }

  const linkResult = parseLinks(expanded, warnings);
  if (linkResult.proxies.length > 0) {
    return linkResult;
  }

  throw new Error("未识别到可用输入格式。");
}

function expandSubscription(raw) {
  let current = raw;
  for (let index = 0; index < 2; index += 1) {
    const decoded = maybeDecodeSubscription(current);
    if (!decoded || decoded === current) {
      return current;
    }
    current = decoded;
  }
  return current;
}

function maybeDecodeSubscription(value) {
  const trimmed = String(value || "").trim();
  if (!trimmed || trimmed.includes("://") || trimmed.includes("\n")) {
    return null;
  }
  if (!/^[A-Za-z0-9+/_=-]+$/.test(trimmed)) {
    return null;
  }
  try {
    const decoded = decodeBase64(trimmed);
    if (!decoded) {
      return null;
    }
    if (decoded.includes("://") || decoded.includes("proxies:") || decoded.includes("\"outbounds\"") || decoded.includes("'outbounds'")) {
      return decoded;
    }
  } catch {
    return null;
  }
  return null;
}

function tryParseJsonInput(text, warnings) {
  if (!/^\s*[\[{]/.test(text)) {
    return null;
  }

  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      return {
        kind: "json-array",
        proxies: parsed,
        baseConfig: {},
        proxyGroups: [],
        rules: [],
        hasStructure: false,
      };
    }

    if (Array.isArray(parsed?.proxies)) {
      return {
        kind: "json-proxies",
        proxies: parsed.proxies,
        baseConfig: extractBaseConfig(parsed),
        proxyGroups: Array.isArray(parsed["proxy-groups"]) ? parsed["proxy-groups"] : [],
        rules: Array.isArray(parsed.rules) ? parsed.rules : [],
        hasStructure: Array.isArray(parsed["proxy-groups"]) || Array.isArray(parsed.rules),
      };
    }

    if (Array.isArray(parsed?.outbounds)) {
      const proxies = parsed.outbounds
        .map(convertSingboxOutbound)
        .filter(Boolean);

      if (proxies.length === 0) {
        warnings.push("sing-box JSON 已识别，但没有可转换的代理出站。");
      }

      return {
        kind: "sing-box-json",
        proxies,
        baseConfig: {},
        proxyGroups: [],
        rules: [],
        hasStructure: false,
      };
    }
  } catch {
    return null;
  }

  return null;
}

function tryParseYamlInput(text, warnings) {
  if (!/^\s*(mixed-port|port|proxies|proxy-groups|rules)\s*:/m.test(text)) {
    return null;
  }

  try {
    const parsed = parseYaml(text);
    if (Array.isArray(parsed)) {
      return {
        kind: "yaml-array",
        proxies: parsed,
        baseConfig: {},
        proxyGroups: [],
        rules: [],
        hasStructure: false,
      };
    }

    if (Array.isArray(parsed?.proxies)) {
      return {
        kind: "clash-yaml",
        proxies: parsed.proxies,
        baseConfig: extractBaseConfig(parsed),
        proxyGroups: Array.isArray(parsed["proxy-groups"]) ? parsed["proxy-groups"] : [],
        rules: Array.isArray(parsed.rules) ? parsed.rules : [],
        hasStructure: Array.isArray(parsed["proxy-groups"]) || Array.isArray(parsed.rules),
      };
    }
  } catch (error) {
    warnings.push(`YAML 解析失败，已尝试回退为链接模式: ${error.message}`);
    return null;
  }

  return null;
}

function parseLinks(text, warnings) {
  const matches = text.match(new RegExp(`(?:${SUPPORTED_URL_SCHEMES.join("|")}):\\/\\/[^\\s]+`, "g")) || [];
  const proxies = [];
  for (const link of matches) {
    try {
      const proxy = parseShareLink(link);
      if (proxy) {
        proxies.push(proxy);
      }
    } catch (error) {
      warnings.push(`链接解析失败: ${shorten(link, 72)} (${error.message})`);
    }
  }

  return {
    kind: "share-links",
    proxies,
    baseConfig: {},
    proxyGroups: [],
    rules: [],
    hasStructure: false,
  };
}

function parseShareLink(link) {
  const normalized = link.trim();
  const scheme = normalized.slice(0, normalized.indexOf("://")).toLowerCase();

  switch (scheme) {
    case "vmess":
      return parseVmessLink(normalized);
    case "vless":
      return parseVlessLink(normalized);
    case "trojan":
      return parseTrojanLink(normalized);
    case "ss":
      return parseShadowsocksLink(normalized);
    case "hy2":
    case "hysteria2":
      return parseHysteria2Link(normalized);
    case "tuic":
      return parseTuicLink(normalized);
    case "anytls":
      return parseAnyTlsLink(normalized);
    default:
      throw new Error(`暂不支持 ${scheme}`);
  }
}

function parseVmessLink(link) {
  const encoded = link.slice("vmess://".length);
  const decoded = decodeBase64(encoded);
  const vmess = JSON.parse(decoded);
  const network = (vmess.net || vmess.type || "tcp").toLowerCase();
  const proxy = {
    name: decodeText(vmess.ps || vmess.name || "VMess"),
    type: "vmess",
    server: vmess.add || vmess.server,
    port: toInt(vmess.port),
    uuid: vmess.id,
    alterId: toInt(vmess.aid, 0),
    cipher: vmess.scy || vmess.cipher || "auto",
    network,
    tls: asTlsFlag(vmess.tls),
    udp: true,
    servername: vmess.sni || vmess.servername || vmess.host || undefined,
    "client-fingerprint": vmess.fp || undefined,
  };

  if (network === "ws") {
    proxy["ws-opts"] = {
      path: vmess.path || "/",
      headers: vmess.host ? { Host: vmess.host } : undefined,
    };
  }

  if (network === "grpc") {
    proxy["grpc-opts"] = {
      "grpc-service-name": vmess.path || vmess.serviceName || vmess.service_name || undefined,
    };
  }

  if (vmess.alpn) {
    proxy.alpn = splitList(vmess.alpn);
  }

  return proxy;
}

function parseVlessLink(link) {
  const url = new URL(link);
  const query = url.searchParams;
  const network = (query.get("type") || query.get("network") || "tcp").toLowerCase();
  const security = (query.get("security") || "").toLowerCase();
  const proxy = {
    name: decodeText(url.hash.slice(1) || "VLESS"),
    type: "vless",
    server: url.hostname,
    port: toInt(url.port, security === "reality" || security === "tls" ? 443 : undefined),
    uuid: decodeText(url.username),
    network,
    tls: security === "reality" || security === "tls",
    udp: true,
    flow: query.get("flow") || undefined,
    servername: query.get("sni") || query.get("servername") || query.get("host") || undefined,
    "client-fingerprint": query.get("fp") || query.get("fingerprint") || undefined,
    "skip-cert-verify": parseBool(query.get("insecure") || query.get("allowInsecure")),
  };

  if (network === "ws") {
    proxy["ws-opts"] = {
      path: query.get("path") || "/",
      headers: query.get("host") ? { Host: query.get("host") } : undefined,
    };
  }

  if (network === "grpc") {
    proxy["grpc-opts"] = {
      "grpc-service-name": query.get("serviceName") || query.get("service_name") || undefined,
    };
  }

  if (query.get("alpn")) {
    proxy.alpn = splitList(query.get("alpn"));
  }

  if (security === "reality") {
    proxy["reality-opts"] = {
      "public-key": query.get("pbk") || query.get("public-key") || query.get("publicKey") || undefined,
      "short-id": query.get("sid") || query.get("short-id") || query.get("shortId") || undefined,
    };
  }

  return proxy;
}

function parseTrojanLink(link) {
  const url = new URL(link);
  const query = url.searchParams;
  const network = (query.get("type") || query.get("network") || "tcp").toLowerCase();
  const proxy = {
    name: decodeText(url.hash.slice(1) || "Trojan"),
    type: "trojan",
    server: url.hostname,
    port: toInt(url.port, 443),
    password: decodeText(url.username),
    udp: true,
    sni: query.get("sni") || query.get("peer") || query.get("host") || undefined,
    alpn: splitList(query.get("alpn")),
    network: network !== "tcp" ? network : undefined,
    "client-fingerprint": query.get("fp") || query.get("fingerprint") || undefined,
    "skip-cert-verify": parseBool(query.get("insecure") || query.get("allowInsecure")),
  };

  if (network === "ws") {
    proxy["ws-opts"] = {
      path: query.get("path") || "/",
      headers: query.get("host") ? { Host: query.get("host") } : undefined,
    };
  }

  if (network === "grpc") {
    proxy["grpc-opts"] = {
      "grpc-service-name": query.get("serviceName") || query.get("service_name") || undefined,
    };
  }

  return proxy;
}

function parseShadowsocksLink(link) {
  const raw = link.slice("ss://".length);
  const name = decodeFragment(raw);
  const queryText = extractQuery(raw);
  const main = raw.split("#")[0].split("?")[0];

  let decoded = main;
  if (!main.includes("@")) {
    decoded = decodeBase64(main);
  } else {
    const atIndex = main.lastIndexOf("@");
    const credentials = main.slice(0, atIndex);
    if (!credentials.includes(":")) {
      decoded = `${decodeBase64(credentials)}@${main.slice(atIndex + 1)}`;
    }
  }

  const match = decoded.match(/^([^:]+):(.+)@([^:]+):(\d+)$/);
  if (!match) {
    throw new Error("Shadowsocks 链接格式不正确");
  }

  const [, cipher, password, server, port] = match;
  const proxy = {
    name: name || "Shadowsocks",
    type: "ss",
    server,
    port: toInt(port),
    cipher,
    password,
    udp: true,
  };

  const query = new URLSearchParams(queryText);
  const plugin = query.get("plugin");
  if (plugin) {
    applyShadowsocksPlugin(proxy, plugin);
  }

  return proxy;
}

function parseHysteria2Link(link) {
  const url = new URL(link);
  const query = url.searchParams;
  return {
    name: decodeText(url.hash.slice(1) || "Hysteria2"),
    type: "hysteria2",
    server: url.hostname,
    port: toInt(url.port),
    password: decodeText(url.username || url.password),
    sni: query.get("sni") || query.get("peer") || undefined,
    alpn: splitList(query.get("alpn")),
    obfs: query.get("obfs") || undefined,
    "obfs-password": query.get("obfs-password") || query.get("obfsPassword") || undefined,
    "skip-cert-verify": parseBool(query.get("insecure")),
  };
}

function parseTuicLink(link) {
  const url = new URL(link);
  const query = url.searchParams;
  return {
    name: decodeText(url.hash.slice(1) || "TUIC"),
    type: "tuic",
    server: url.hostname,
    port: toInt(url.port),
    uuid: decodeText(url.username),
    password: decodeText(url.password),
    sni: query.get("sni") || undefined,
    alpn: splitList(query.get("alpn")),
    "congestion-controller": query.get("congestion_control") || query.get("congestion-controller") || undefined,
    "udp-relay-mode": query.get("udp_relay_mode") || query.get("udp-relay-mode") || undefined,
    "reduce-rtt": parseBool(query.get("reduce_rtt")),
    "skip-cert-verify": parseBool(query.get("insecure") || query.get("allowInsecure")),
  };
}

function parseAnyTlsLink(link) {
  const url = new URL(link);
  const query = url.searchParams;
  return {
    name: decodeText(url.hash.slice(1) || "AnyTLS"),
    type: "anytls",
    server: url.hostname,
    port: toInt(url.port),
    password: decodeText(url.username || url.password),
    sni: query.get("sni") || query.get("servername") || query.get("serverName") || undefined,
    servername: query.get("servername") || query.get("serverName") || query.get("sni") || undefined,
    "skip-cert-verify": parseBool(query.get("insecure") || query.get("allowInsecure")),
  };
}

function convertSingboxOutbound(outbound) {
  if (!outbound || typeof outbound !== "object") {
    return null;
  }

  const tls = outbound.tls || {};
  const transport = outbound.transport || {};
  const network = (transport.type || outbound.network || "tcp").toLowerCase();
  const name = outbound.tag || outbound.name || TYPE_THEME[outbound.type]?.label || outbound.type || "Proxy";
  const common = {
    name,
    server: outbound.server,
    port: toInt(outbound.server_port || outbound.port),
  };

  switch (outbound.type) {
    case "vmess":
      return {
        ...common,
        type: "vmess",
        uuid: outbound.uuid,
        alterId: toInt(outbound.alter_id, 0),
        cipher: outbound.security || "auto",
        network,
        tls: Boolean(tls.enabled),
        udp: true,
        servername: tls.server_name || undefined,
        "client-fingerprint": tls.utls?.fingerprint || undefined,
        "ws-opts": network === "ws" ? {
          path: transport.path || "/",
          headers: transport.headers?.Host ? { Host: transport.headers.Host } : undefined,
        } : undefined,
        "grpc-opts": network === "grpc" ? {
          "grpc-service-name": transport.service_name || undefined,
        } : undefined,
      };
    case "vless":
      return {
        ...common,
        type: "vless",
        uuid: outbound.uuid,
        network,
        tls: Boolean(tls.enabled || tls.reality?.enabled),
        udp: true,
        flow: outbound.flow || undefined,
        servername: tls.server_name || undefined,
        "client-fingerprint": tls.utls?.fingerprint || undefined,
        "reality-opts": tls.reality ? {
          "public-key": tls.reality.public_key,
          "short-id": tls.reality.short_id,
        } : undefined,
        "ws-opts": network === "ws" ? {
          path: transport.path || "/",
          headers: transport.headers?.Host ? { Host: transport.headers.Host } : undefined,
        } : undefined,
        "grpc-opts": network === "grpc" ? {
          "grpc-service-name": transport.service_name || undefined,
        } : undefined,
      };
    case "trojan":
      return {
        ...common,
        type: "trojan",
        password: outbound.password,
        network: network !== "tcp" ? network : undefined,
        udp: true,
        sni: tls.server_name || undefined,
        "client-fingerprint": tls.utls?.fingerprint || undefined,
        "ws-opts": network === "ws" ? {
          path: transport.path || "/",
          headers: transport.headers?.Host ? { Host: transport.headers.Host } : undefined,
        } : undefined,
      };
    case "shadowsocks":
      return {
        ...common,
        type: "ss",
        cipher: outbound.method,
        password: outbound.password,
        udp: true,
      };
    case "hysteria2":
      return {
        ...common,
        type: "hysteria2",
        password: outbound.password,
        sni: tls.server_name || undefined,
        alpn: Array.isArray(tls.alpn) ? tls.alpn : undefined,
        obfs: outbound.obfs?.type || undefined,
        "obfs-password": outbound.obfs?.password || undefined,
      };
    case "tuic":
      return {
        ...common,
        type: "tuic",
        uuid: outbound.uuid,
        password: outbound.password,
        sni: tls.server_name || undefined,
        alpn: Array.isArray(tls.alpn) ? tls.alpn : undefined,
        "congestion-controller": outbound.congestion_control || undefined,
        "udp-relay-mode": outbound.udp_relay_mode || undefined,
        "reduce-rtt": outbound.zero_rtt_handshake === true ? true : undefined,
      };
    case "anytls":
      return {
        ...common,
        type: "anytls",
        password: outbound.password,
        sni: tls.server_name || undefined,
        servername: tls.server_name || undefined,
      };
    default:
      return null;
  }
}

function normalizeProxy(proxy, options) {
  if (!proxy || typeof proxy !== "object") {
    return null;
  }

  const type = normalizeType(proxy.type);
  const next = deepClone(proxy);
  next.type = type;

  if (next.port !== undefined) {
    next.port = toInt(next.port, next.port);
  }

  if (next.alterId !== undefined) {
    next.alterId = toInt(next.alterId, 0);
  }

  if (type === "vmess" || type === "vless" || type === "trojan" || type === "ss") {
    if (next.udp === undefined) {
      next.udp = true;
    }
  }

  if (type === "hysteria2" && Array.isArray(next.alpn) && next.alpn.length === 0) {
    next.alpn = ["h3"];
  }

  if (type === "tuic" && next["congestion-controller"] === undefined && next.congestionController) {
    next["congestion-controller"] = next.congestionController;
  }

  if (options.renameNodes) {
    next.__sourceName = proxy.name || proxy.tag || "";
  }

  return pruneEmpty(next);
}

function validateProxy(proxy) {
  const missing = [];
  if (!proxy.type) {
    missing.push("缺少 type");
  }
  if (!proxy.server) {
    missing.push("缺少 server");
  }
  if (!proxy.port) {
    missing.push("缺少 port");
  }
  if (proxy.type === "vmess" || proxy.type === "vless" || proxy.type === "tuic") {
    if (!proxy.uuid) {
      missing.push("缺少 uuid");
    }
  }
  if (proxy.type === "trojan" || proxy.type === "ss" || proxy.type === "hysteria2" || proxy.type === "anytls") {
    if (!proxy.password) {
      missing.push("缺少 password");
    }
  }
  return missing;
}

function applyNames(proxies, renameNodes) {
  const counters = new Map();
  const nameMap = new Map();
  const named = proxies.map((proxy) => {
    const baseName = renameNodes ? buildPrettyName(proxy) : sanitizeName(proxy.name || proxy.__sourceName || "Proxy");
    const nextIndex = (counters.get(baseName) || 0) + 1;
    counters.set(baseName, nextIndex);
    const finalName = `${baseName} · ${String(nextIndex).padStart(2, "0")}`;
    if (proxy.name) {
      nameMap.set(proxy.name, finalName);
    }
    if (proxy.__sourceName) {
      nameMap.set(proxy.__sourceName, finalName);
    }
    return pruneEmpty({
      ...proxy,
      name: finalName,
    });
  });

  return {
    proxies: named.map(stripPrivateFields),
    nameMap,
  };
}

function buildPrettyName(proxy) {
  const { icon, label } = resolveTypeLabel(proxy);
  const region = inferRegion(proxy);
  const primary = region.label === "Global" ? inferEndpointLabel(proxy.server) : region.label;
  return sanitizeName(`${icon} ${primary} · ${label}`);
}

function resolveTypeLabel(proxy) {
  const theme = TYPE_THEME[proxy.type] || { icon: "🔗", label: proxy.type || "Proxy" };

  if (proxy.type === "vless" && (proxy["reality-opts"] || proxy.flow === "xtls-rprx-vision")) {
    return { icon: theme.icon, label: "VLESS Reality" };
  }

  if (proxy.type === "vmess" && proxy.network === "ws" && proxy.tls) {
    return { icon: theme.icon, label: "VMess WS TLS" };
  }

  if (proxy.type === "vless" && proxy.network === "ws") {
    return { icon: theme.icon, label: "VLESS WS" };
  }

  if (proxy.type === "trojan" && proxy.network === "ws") {
    return { icon: theme.icon, label: "Trojan WS" };
  }

  return theme;
}

function inferRegion(proxy) {
  const parts = [
    proxy.__sourceName,
    proxy.name,
    proxy.server,
    proxy.servername,
    proxy.sni,
    proxy["ws-opts"]?.headers?.Host,
  ].filter(Boolean);
  const subject = parts.join(" ");

  for (const region of REGION_PATTERNS) {
    if (region.patterns.some((pattern) => pattern.test(subject))) {
      return region;
    }
  }

  return { flag: "🌍", label: "Global" };
}

function inferEndpointLabel(server) {
  if (!server) {
    return "Global";
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(server)) {
    const parts = server.split(".");
    return `IP ${parts[0]}.${parts[1]}`;
  }

  const segments = server.split(".").filter(Boolean);
  const picked = segments.find((segment) => /[a-z]/i.test(segment) && !/^\d+$/.test(segment) && segment !== "www");
  if (!picked) {
    return "Global";
  }
  return picked.charAt(0).toUpperCase() + picked.slice(1);
}

function buildConfig(parsedInput, proxies, nameMap, options) {
  const config = {
    ...parsedInput.baseConfig,
    ...DEFAULT_HEADERS,
    "mixed-port": options.mixedPort,
    "allow-lan": options.allowLan,
    "bind-address": options.bindAddress,
    mode: options.mode,
    "log-level": options.logLevel,
    proxies,
  };

  if (options.preserveStructure && parsedInput.proxyGroups.length > 0) {
    config["proxy-groups"] = rewriteProxyGroups(parsedInput.proxyGroups, nameMap);
  } else {
    config["proxy-groups"] = [
      {
        name: options.groupName,
        type: "select",
        proxies: proxies.map((proxy) => proxy.name),
      },
    ];
  }

  if (options.preserveStructure && parsedInput.rules.length > 0) {
    config.rules = [...parsedInput.rules];
  } else {
    config.rules = buildRules(options.rulesTemplate, options.groupName);
  }

  return pruneEmpty(config);
}

function rewriteProxyGroups(groups, nameMap) {
  return groups.map((group) => {
    if (!Array.isArray(group?.proxies)) {
      return group;
    }
    return {
      ...group,
      proxies: group.proxies.map((name) => nameMap.get(name) || name),
    };
  });
}

function buildRules(template, groupName) {
  const lines = String(template || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/\{\{GROUP\}\}/g, groupName));

  if (!lines.some((line) => line.startsWith("MATCH,"))) {
    lines.push(`MATCH,${groupName}`);
  }

  return lines;
}

function stringifyConfig(config) {
  return stringifyYaml(config, {
    blockQuote: "literal",
    defaultStringType: "QUOTE_DOUBLE",
    lineWidth: 0,
  });
}

function extractBaseConfig(parsed) {
  const baseConfig = {};
  for (const [key, value] of Object.entries(parsed || {})) {
    if (!TOP_LEVEL_PROXY_KEYS.has(key)) {
      baseConfig[key] = value;
    }
  }
  return baseConfig;
}

function applyShadowsocksPlugin(proxy, pluginText) {
  const segments = pluginText.split(";");
  const pluginName = segments.shift();
  if (!pluginName) {
    return;
  }
  proxy.plugin = pluginName;

  const pluginOptions = {};
  for (const segment of segments) {
    const [rawKey, ...rawValue] = segment.split("=");
    const key = rawKey?.trim();
    const value = rawValue.join("=").trim();
    if (!key) {
      continue;
    }
    pluginOptions[key] = value === "" ? true : value;
  }

  if (Object.keys(pluginOptions).length > 0) {
    proxy["plugin-opts"] = pluginOptions;
  }
}

function decodeFragment(text) {
  const hashIndex = text.indexOf("#");
  if (hashIndex === -1) {
    return "";
  }
  return decodeText(text.slice(hashIndex + 1).split("?")[0]);
}

function extractQuery(text) {
  const hashless = text.split("#")[0];
  const queryIndex = hashless.indexOf("?");
  if (queryIndex === -1) {
    return "";
  }
  return hashless.slice(queryIndex + 1);
}

function asTlsFlag(value) {
  const normalized = String(value || "").toLowerCase();
  return normalized === "tls" || normalized === "xtls" || normalized === "1" || normalized === "true";
}

function splitList(value) {
  if (!value) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value.filter(Boolean);
  }
  return String(value)
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function normalizeType(type) {
  const normalized = String(type || "").toLowerCase();
  if (normalized === "hy2") {
    return "hysteria2";
  }
  if (normalized === "shadowsocks") {
    return "ss";
  }
  return normalized;
}

function sanitizeName(value) {
  return String(value || "Proxy").replace(/\s+/g, " ").trim();
}

function stripPrivateFields(proxy) {
  const next = {};
  for (const [key, value] of Object.entries(proxy)) {
    if (!key.startsWith("__")) {
      next[key] = value;
    }
  }
  return next;
}

function deepClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function pruneEmpty(value) {
  if (Array.isArray(value)) {
    const items = value
      .map(pruneEmpty)
      .filter((item) => item !== undefined);
    return items.length > 0 ? items : undefined;
  }

  if (value && typeof value === "object") {
    const next = {};
    for (const [key, child] of Object.entries(value)) {
      const cleaned = pruneEmpty(child);
      if (cleaned !== undefined) {
        next[key] = cleaned;
      }
    }
    return Object.keys(next).length > 0 ? next : undefined;
  }

  if (value === "" || value === null) {
    return undefined;
  }

  return value;
}

function toInt(value, fallback = undefined) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseBool(value) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  const normalized = String(value).toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }
  return undefined;
}

function toBool(value, fallback) {
  if (typeof value === "boolean") {
    return value;
  }
  const parsed = parseBool(value);
  return parsed === undefined ? fallback : parsed;
}

function decodeText(value) {
  const input = String(value || "");
  try {
    return decodeURIComponent(input.replace(/\+/g, "%20"));
  } catch {
    return input;
  }
}

function decodeBase64(value) {
  const normalized = String(value || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .replace(/\s+/g, "");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");

  if (typeof Buffer !== "undefined") {
    return Buffer.from(padded, "base64").toString("utf8");
  }

  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function shorten(value, maxLength) {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength - 1)}…`;
}
