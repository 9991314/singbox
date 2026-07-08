# V2Ray 转 Clash 一键助手

一个纯本地运行的网页工具，用来把常见代理节点、订阅文本、Clash YAML 或 sing-box JSON 转换成 Clash Meta 可用的 YAML 配置。页面可以直接用浏览器打开，不需要后端服务，转换过程不会上传任何内容。

## 主要功能

- 支持 `vmess://`、`vless://`、`trojan://`、`ss://`、`hy2://` / `hysteria2://`、`tuic://`、`anytls://` 分享链接。
- 支持 Base64 订阅文本自动解码。
- 支持导入 Clash YAML，并可选择保留原有 `proxy-groups` 和 `rules`。
- 支持从 sing-box JSON 的 `outbounds` 中提取可转换节点。
- 可自动美化节点名称，按地区和协议生成更容易识别的名称。
- 可自定义 `mixed-port`、`bind-address`、策略组名称、局域网访问和规则模板。
- 支持复制转换结果或下载生成的 YAML 文件。

## 项目文件

```text
.
├── index.html              # 浏览器界面
├── app.mjs                 # 页面交互逻辑
├── app.bundle.js           # 浏览器实际加载的打包文件
├── converter.mjs           # 转换核心逻辑
├── package.json            # npm 脚本和依赖
├── package-lock.json       # 依赖锁定文件
└── tests/
    └── converter.test.mjs  # 转换逻辑测试
```

## 使用方法

1. 直接双击打开 `index.html`，或在浏览器中打开这个文件。
2. 把原始节点链接、订阅内容、Clash YAML 或 sing-box JSON 粘贴到左侧输入框。
3. 根据需要调整右侧设置，例如端口、策略组名称、是否保留原结构。
4. 点击“`一键转换`”。
5. 在右侧复制 YAML，或点击“`下载文件`”保存为本地配置文件。

浏览器实际加载的是 `app.bundle.js`，所以普通使用时不需要启动服务器，也不需要安装 Node.js。

## 输入格式说明

### 分享链接

可以直接粘贴一行或多行分享链接，程序会自动识别支持的协议并生成 Clash Meta 节点。

```text
vless://uuid@example.com:443?security=tls&type=ws&host=example.com&path=%2Fws#hk-line
trojan://password@example.com:443?sni=example.com#trojan-line
```

### Base64 订阅

如果输入内容是常见订阅服务返回的 Base64 文本，工具会尝试自动解码，再按分享链接继续转换。

### Clash YAML

输入已有 Clash 配置时，工具会读取 `proxies`。如果勾选“保留原始分组和规则”，会尽量保留并重写 `proxy-groups`、`rules` 里的节点引用。

### sing-box JSON

输入 sing-box JSON 时，工具会尝试读取 `outbounds`，并跳过 `selector`、`urltest`、`direct` 等非代理出站。

## 设置项

- `mixed-port`: 生成配置的混合端口，默认 `7890`。
- `bind-address`: 监听地址，默认 `*`。
- `策略组名称`: 新生成的默认策略组名称。
- `允许局域网访问`: 对应 Clash 的 `allow-lan`。
- `自动美化节点名称`: 根据地区、协议和服务器信息重命名节点。
- `保留原始分组和规则`: 对 Clash YAML 输入尽量保留原有结构。
- `规则模板`: 生成 `rules` 时使用的模板，其中 `{{GROUP}}` 会被替换成策略组名称。

## 本地开发

安装依赖：

```bash
npm install
```

重新打包浏览器脚本：

```bash
npm run build
```

运行测试：

```bash
npm test
```

## 发布到 GitHub

建议上传以下文件：

- `index.html`
- `app.mjs`
- `app.bundle.js`
- `converter.mjs`
- `package.json`
- `package-lock.json`
- `README.md`
- `.gitignore`
- `tests/`

不要上传 `node_modules/`，依赖可以通过 `npm install` 重新安装。

## 隐私说明

所有解析和转换都在浏览器本地完成。工具不会主动向外部服务器发送订阅、节点、密码或生成后的 YAML。

## 许可证

当前项目使用 `package.json` 中声明的 `ISC` 许可证。
