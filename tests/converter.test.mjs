import test from "node:test";
import assert from "node:assert/strict";

import { convertTextToClash } from "../converter.mjs";

test("converts a vmess link into clash yaml", () => {
  const vmessConfig = {
    v: "2",
    ps: "sg relay",
    add: "sg-demo.example.com",
    port: "443",
    id: "11111111-1111-1111-1111-111111111111",
    aid: "0",
    scy: "auto",
    net: "ws",
    host: "sg-demo.example.com",
    path: "/ws",
    tls: "tls",
    sni: "sg-demo.example.com",
  };

  const link = `vmess://${Buffer.from(JSON.stringify(vmessConfig)).toString("base64")}`;
  const result = convertTextToClash(link);

  assert.equal(result.config.proxies.length, 1);
  assert.equal(result.config.proxies[0].type, "vmess");
  assert.equal(result.config.proxies[0]["ws-opts"].path, "/ws");
  assert.equal(result.config.proxies[0].servername, "sg-demo.example.com");
  assert.match(result.yaml, /vmess/i);
});

test("preserves clash groups and rewrites proxy references after renaming", () => {
  const input = `mixed-port: 7890
proxies:
  - name: old-one
    type: vmess
    server: hk-demo.example.com
    port: 443
    uuid: "11111111-1111-1111-1111-111111111111"
    alterId: 0
    cipher: auto
  - name: old-two
    type: anytls
    server: sg-demo.example.com
    port: 443
    password: "11111111-1111-1111-1111-111111111111"
proxy-groups:
  - name: 🚀 节点选择
    type: select
    proxies:
      - old-one
      - old-two
rules:
  - MATCH,🚀 节点选择
`;

  const result = convertTextToClash(input, { preserveStructure: true });
  const names = result.config.proxies.map((proxy) => proxy.name);

  assert.deepEqual(result.config["proxy-groups"][0].proxies, names);
  assert.deepEqual(result.config.rules, ["MATCH,🚀 节点选择"]);
});

test("parses sing-box json outbounds", () => {
  const input = JSON.stringify({
    outbounds: [
      { type: "selector", tag: "select" },
      {
        type: "vless",
        tag: "reality-a",
        server: "34.80.208.217",
        server_port: 14685,
        uuid: "11111111-1111-1111-1111-111111111111",
        flow: "xtls-rprx-vision",
        tls: {
          enabled: true,
          server_name: "apple.com",
          reality: {
            enabled: true,
            public_key: "EXAMPLEPUBLICKEY0000000000000000000000000",
            short_id: "c79188d2",
          },
          utls: {
            fingerprint: "chrome",
          },
        },
      },
      {
        type: "hysteria2",
        tag: "hy2-b",
        server: "google.6668888.xyz",
        server_port: 27579,
        password: "11111111-1111-1111-1111-111111111111",
        tls: {
          server_name: "google.6668888.xyz",
          alpn: ["h3"],
        },
      },
    ],
  });

  const result = convertTextToClash(input);

  assert.equal(result.config.proxies.length, 2);
  assert.equal(result.config.proxies[0].type, "vless");
  assert.equal(result.config.proxies[1].type, "hysteria2");
  assert.equal(result.meta.inputKind, "sing-box-json");
});

test("decodes base64 subscription payload", () => {
  const links = [
    "vless://11111111-1111-1111-1111-111111111111@hk-demo.example.com:443?security=tls&type=ws&host=hk-demo.example.com&path=%2Fws#hk-line",
    "hy2://demo-pass@sg-demo.example.com:8443?sni=sg-demo.example.com#hy2-line",
  ].join("\n");

  const input = Buffer.from(links).toString("base64");
  const result = convertTextToClash(input);

  assert.equal(result.config.proxies.length, 2);
  assert.equal(result.meta.inputKind, "share-links");
});
