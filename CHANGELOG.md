# Changelog

## 0.7.0

- `chm.json` 新增可选 `changelog` 字段（字符串或非空字符串数组）：`validateDir` / `POST /api/validate` 校验并返回规范化数组；非法类型、空字符串项与非字符串项报错。
- `buildIndex` / `POST /api/index` 的包条目新增 `changelog` 数组，供 `chm-store` 在包详情与更新日志中展示。
- `init` 模板默认写入 `changelog: ["Initial release."]`；`examples/hello-package` 增加示例更新说明。
- 修复 CBE 无参数启动时 `cliArgs()` 读取短参数数组越界导致服务无法启动的问题（嵌套长度判断，不依赖 `&&` 短路）。
- smoke 测试新增 `changelog` 校验、打包/检查保留、`init` 模板、索引输出与两种非法输入拒绝断言；CBE 与解释器两种模式通过；两套 UI 体检保持 100/100。
- 版本号提升到 `0.7.0`；README、ROADMAP 与根文档同步。

## 0.6.0

- 发布流水线：新增 GitHub Actions Release 工作流，tag 推送时构建 Windows amd64 可执行文件与 MSI（安装到 Program Files，自动把安装目录加入系统 PATH，并安装 `ChmStudio.exe`、WebView2 DLL、两套 UI 与示例）、Linux amd64/arm64 二进制、deb（wrapper 安装到 `/usr/local/bin/chm-studio`，UI 在 `/usr/share/chm-studio/ui`）与 tar.gz；Windows/Linux 均运行 CBE 与解释器 smoke。
- 新增 `SHA256SUMS` 摘要清单支持：`pack --sums` 与 `POST /api/pack` 的 `sums: true` 会在 `.chm` 同目录写入或更新标准 `sha256sum` 格式清单，保留其他包条目，并返回 `sums` 结果（路径、文件名、SHA-256、条目数）。
- 新增 `verify-sums <文件.chm> [--sums-path <文件>]` CLI 与 `POST /api/verify-sums` API，校验 `.chm` 与摘要清单；缺失清单、缺少条目、SHA-256 不匹配均返回可读错误。
- 默认版与 Apple Design 版 UI 的打包模式新增“打包时同时写入或更新同目录的 SHA256SUMS”开关，打包成功横幅会显示清单路径。
- smoke 测试新增摘要清单生成、合并保留其他条目、API/CLI 校验成功、缺失与不匹配失败路径，以及两套 UI 的开关静态断言；版本号提升到 `0.6.0`，README、ROADMAP 同步。

## 0.5.0

- Apple Design 版 UI（`ui/apple/index.html`）接入 `init` 与 `index` 两种模式：分段控件现在有“验证清单 / 打包 .chm / 检查包 / 初始化包 / 生成索引”五项，可切换并调用 `/api/init`、`/api/index`。
- 初始化模式新增可选的包名与导入名输入框；索引模式复用输出路径输入框，并在成功、部分坏包和失败时展示结果与错误。切换模式时同步更新目录标签、帮助文字、输出标签，并显示或隐藏对应输入区。
- 分段控件加宽到 560px，窄屏（≤520px）自动缩小字号和内边距，保持 44px 最小触控高度；可拖动胶囊的选中计算随五项按钮工作。
- smoke 测试新增 Apple Design 版静态断言（五种模式、init 字段、`/api/init` 与 `/api/index` 处理），版本号提升到 `0.5.0`；README、ROADMAP 同步。

## 0.4.0

- 新增 CLI 参数入口：`chm-studio --version` / `--help`、`validate <目录>`、`pack <目录> [--out <文件>]`、`inspect <路径>`、`init <目录> [--name <包名>] [--import <导入名>]`、`index <仓库目录> [--out <文件>]`；不带参数时仍启动本地 Web 工作台。
- CLI 与 HTTP API 共用 `validateDir` / `packDir` / `inspectPath` / `initPackage` / `buildIndex` 实现，输出包名、版本、导入名、文件数、SHA-256、条目与错误列表。
- Windows 通过 FFI 读取 `GetCommandLineA`，Unix 读取 `/proc/self/cmdline`；解释器下可用 `CHM_STUDIO_ARGS` 传入参数。
- `index` 遇到坏包时仍写出索引 JSON，同时列出错误并以非零状态退出；`init` 拒绝覆盖已有 `chm.json`；未知选项/未知命令/缺失目录均返回非零状态。
- smoke 测试扩展为支持 `CHM_STUDIO_MODE=interpreter`，新增 CLI 全流程与错误路径覆盖；CBE 与解释器两种模式均通过，UI 体检保持 100/100。
- 版本号提升到 `0.4.0`；README、ROADMAP 同步。

## 0.3.0

- 默认工作台 UI 接入 `init` 与 `index` 模式：分段控件新增“初始化包”和“生成索引”，输入目录即可在页面里创建新包模板或扫描仓库生成 `index.json`。
- 初始化模式提供可选的包名、导入名输入；成功后显示新清单与生成文件，并提示已创建的文件列表。已有 `chm.json` 时显示服务端拒绝覆盖的错误。
- 索引模式复用输出路径输入框（可留空，默认写入仓库目录的 `index.json`）；结果列表显示包文件、包名、版本与大小，坏包错误会显示在结果横幅和日志中。
- 切换模式时按用途更新目录标签、输出路径标签、帮助文字，并显示或隐藏对应的输入区；`init`/`index` 的按钮文案同步到运行按钮和 finally 恢复逻辑。
- smoke 测试新增 UI 包含 `data-mode="init"`、`data-mode="index"` 以及对应标签的断言；App Craft Pro 体检保持 100/100（0 FAIL / 0 WARN）。
- `APP_VERSION` 升为 `0.3.0`。

## 0.2.0

- 新增 `POST /api/init`：为新包目录生成 `chm.json`（name / import / version `[0, 1, 0]` / main `index.chpp` / descriptions）、`index.chpp` 和 `README.md` 模板；`name`、`import` 可省略（默认取目录名），不会覆盖已有的 `chm.json`，并返回生成后的校验结果。
- 新增 `POST /api/index`：扫描目录下的 `.chm`（读取 ZIP 中央目录与包内 `chm.json`），生成 `index.json`（`version: 1`、`packages[]` 含 name/import/version/description/author/main/requires/descriptions/file/bytes/sha256）；无效 `.chm` 记录到 `errors`，不影响有效包；默认输出到 `<dir>/index.json`。
- smoke 测试扩展到 init（含拒绝覆盖、生成后 validate）与 index（含无效 `.chm` 错误收集）；`APP_VERSION` 升为 `0.2.0`。

- 修复 Apple Design 版“打包 .chm / 检查包”分段按钮点击无反应：分段控件原先在 `pointerdown` 就调用 `setPointerCapture`，导致 WebView2 把随后的 `click` 事件重定向到容器，按钮的点击监听不触发。改为移动超过 4px、确认进入拖动后才捕获指针；拖拽手势仍正常，普通点击可切换模式。真实鼠标事件已验证 `验证清单 / 打包 .chm / 检查包` 切换，以及打包、检查完整流程。
- 原生宿主与浏览器启动脚本的页面 URL 增加时间戳查询参数，避免 WebView2/Edge 在 CBE 静态服务没有 `Cache-Control` 时继续使用旧 UI 缓存；已重新编译 `ChmStudio.exe`。

## 0.1.1（UI 变体）

- 默认版与 Apple Design 版新增“选择目录”按钮：原生 `ChmStudio.exe` 中通过 WebView2 消息桥打开资源管理器目录选择器并回填路径；浏览器模式给出提示。
- `ChmStudio.exe` 原生宿主支持 `pickFolder` / `pickFolderResult` 消息；已实测 WebView2 收到页面消息并返回测试路径。
- 新增 `ui/apple/index.html`：按 `apple-design` 技能实现的可切换界面变体，包含可拖动分段控件（1:1 跟手、边界橡皮筋、速度交接、动量投影）、弹簧驱动的原位缩放详情、半透明材质、系统字体排印与 reduced-motion / reduced-transparency / contrast 降级。
- 默认 `ui/index.html` 保持不变；两套界面共用同一组 Chronospp API。
- 两套 UI 均通过 App Craft Pro 18 项体检：100/100，0 FAIL，0 WARN。

## 0.1.0

- 新增 Chronospp 后端：`validate` / `pack` / `inspect`，支持 `chm.json` 校验、ZIP store 打包、CRC32、SHA-256、ZIP 中央目录读取。
- 新增 App Craft Pro V3.0 桌面工作台 UI：四极柔光场、液态玻璃、同心圆角、日光/暗夜主题、水滴标签、0.20s 原位缩放详情、飞珠反馈、星花完成礼、棱镜开屏。
- 新增 `examples/hello-package` 示例包和 `tests/smoke.mjs` 端到端测试。
- 验证：CBE 原生构建通过；smoke 测试通过；`chmm --install` 可安装生成的 `.chm`；App Craft Pro 体检 100/100（0 FAIL / 0 WARN）。
