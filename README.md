<h1 align="center">Chronospp Model Studio</h1>

<p align="center">
  <strong>Chronospp 的 .chm 模型与插件包工作台：校验、打包、检查，一个本地窗口全做完。</strong>
</p>

<p align="center">
  <a href="https://github.com/polear234/chronospp-model-studio">github.com/polear234/chronospp-model-studio</a>
</p>

---

## What is Chronospp Model Studio?

Chronospp Model Studio 是 Chronospp 脚本语言的 `.chm` 包工作台。它把一个模型或插件包从目录变成可分发的归档：读取 `chm.json` 校验清单、把包目录写成带 CRC32 与 SHA-256 的 `.chm`、再检查归档内容，还能为新包生成模板、为仓库生成索引。

所有处理都在本机完成，不依赖云端。后端用 Chronospp 编写，提供本地 HTTP API；前端是可直接运行的桌面工作台，附 Windows WebView2 原生窗口宿主。

## Features

- **清单校验** — 读取包目录的 `chm.json`，校验 `name`、`import`、`version`、`main`、`requires`、`descriptions`，并检查入口文件与说明文件是否存在。
- **打包 `.chm`** — 把包目录内文件写成 ZIP（store 模式）归档，逐文件计算 CRC32，并输出 SHA-256 摘要。
- **检查包** — 同时支持包目录和生成的 `.chm`，读取 ZIP 中央目录、条目大小、CRC32、压缩方式与包内 `chm.json`。
- **模板初始化** — `POST /api/init` 为新包生成 `chm.json`、`index.chpp` 和 `README.md`，已有 `chm.json` 时拒绝覆盖。
- **仓库索引** — `POST /api/index` 扫描目录下的 `.chm`，生成 `index.json`，无效包进入 `errors` 而不影响其他条目。
- **两套工作台 UI** — 默认版按 App Craft Pro V3.0 构建，Apple Design 版提供可拖动分段控件、弹簧原位缩放与半透明材质；两套界面共用同一组 API。
- **原生 Windows 窗口** — `ChmStudio.exe` 启动本地服务并打开 WebView2 窗口；没有 WebView2 Runtime 时可用 Edge/Chrome 应用窗口脚本。

## Mechanics

| 工作 | API | 结果 |
|---|---|---|
| 校验目录 | `POST /api/validate` | `ok`、规范化后的 `manifest`、`files`，或 `errors` |
| 打包目录 | `POST /api/pack` | 写入 `.chm`，返回 `bytes`、`entries`、`sha256` |
| 检查归档 | `POST /api/inspect` | 归档类型、中央目录条目、包内清单与摘要 |
| 初始化包 | `POST /api/init` | 生成清单、入口和 README 模板，不覆盖已有清单 |
| 生成仓库索引 | `POST /api/index` | 写入 `index.json`，返回 `packages` 与 `errors` |

## Tech Stack

- **应用逻辑：** [Chronospp](https://github.com/polear234/chronospp)，通过 `chpp run` 运行或用 `chpp cbe` 编译为原生可执行文件
- **Windows 原生窗口：** [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) 与 .NET Framework WinForms
- **界面：** App Craft Pro V3.0 与 Apple Design 风格的原生 HTML/CSS/JS
- **归档格式：** `.chm`（ZIP store），清单为根目录 `chm.json`

## Getting Started

### Windows 预编译版

仓库附带 `ChmStudio.exe`、`chm-studio.exe` 和 WebView2 DLL。把它们与 `ui/` 放在同一目录，然后双击或运行：

```powershell
# 原生 WebView2 窗口（启动本地服务并使用 ui/apple）
.\ChmStudio.exe

# 只用本地服务，自己在浏览器打开 http://localhost:8787
.\chm-studio.exe

# 没有 WebView2 Runtime 时，用 Edge/Chrome 的应用窗口启动
.\chm-studio-window.cmd
```

原生窗口需要系统已安装 WebView2 Runtime；服务默认监听 `http://localhost:8787`。

### 从源码运行

先安装 [Chronospp](https://github.com/polear234/chronospp) 的 `chpp`，然后在仓库目录执行：

```bash
# 直接运行 Chronospp 源码
chpp run chm-studio.chpp

# 或编译成原生可执行文件（Windows 内置 TinyCC，不需要 Go 工具链）
chpp cbe chm-studio.chpp -o chm-studio.exe
./chm-studio.exe
```

打开 [http://localhost:8787](http://localhost:8787)。直接运行服务时默认使用 `ui/index.html`；要切换界面或端口，可在启动前设置环境变量：

```powershell
$env:CHM_STUDIO_UI = "ui/apple"
$env:CHM_STUDIO_PORT = "18789"
.\chm-studio.exe
```

### 测试

测试会启动编译后的 `chm-studio.exe`，覆盖健康检查、UI 静态页、校验、打包、检查、`init`、`index` 以及坏归档错误收集：

```bash
node tests/smoke.mjs
```

## API

| 方法 | 路径 | 请求体 | 说明 |
|---|---|---|---|
| GET | `/api/health` | — | 健康检查，返回版本 |
| POST | `/api/validate` | `{"dir":"..."}` | 校验包目录 |
| POST | `/api/pack` | `{"dir":"...","out":"..."}` | 打包 `.chm`；`out` 可省略 |
| POST | `/api/inspect` | `{"path":"..."}` | 检查目录或 `.chm` 文件 |
| POST | `/api/init` | `{"dir":"...","name":"...","import":"..."}` | 生成新包模板；`name` / `import` 可省略 |
| POST | `/api/index` | `{"dir":"...","out":"..."}` | 扫描 `.chm` 生成仓库索引；`out` 默认 `<dir>/index.json` |

环境变量：

| 变量 | 默认值 | 作用 |
|---|---|---|
| `CHM_STUDIO_PORT` | `8787` | 本地 HTTP 服务端口 |
| `CHM_STUDIO_UI` | `ui` | 静态 UI 目录；原生窗口启动时使用 `ui/apple` |
| `CHM_STUDIO_WEBVIEW_BROWSER` | 自动查找 | 原生窗口可指定的 WebView2 浏览器路径 |
| `CHM_STUDIO_WEBVIEW_DATA` | 默认用户数据目录 | WebView2 用户数据目录 |

## Known boundaries

- `.chm` 目前只支持 ZIP **store**（未压缩）条目；压缩或加密归档不在当前里程碑内。
- UI 通过本地路径访问文件，不提供浏览器上传目录。
- `init` / `index` 已有本地 API 与 smoke 覆盖，但 UI 按钮尚未接入。
- `chm.json` 的 `requires` 目前只校验依赖包名；版本约束由 `chm-store` 在安装时求值。
- 预编译的 Windows 文件随仓库提供；其他平台需要自行编译 `chpp` 与 `chm-studio.exe`。

## License

[MIT](LICENSE) — 你可以使用、修改和分发这个项目，保留版权与许可声明即可。

---

<p align="center">
  Built by <a href="https://github.com/polear234">@polear234</a>
</p>
