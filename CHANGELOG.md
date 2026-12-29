# Changelog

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
