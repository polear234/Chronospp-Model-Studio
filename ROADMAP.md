# Chm Studio 路线图

## 已完成（首个里程碑）

- [x] `chm.json` 校验（name / import / version / main / requires / descriptions / 路径安全）
- [x] ZIP store 打包（本地文件头、中央目录、EOCD、CRC32）
- [x] 包检查（目录与 `.chm`；中央目录、条目、清单）
- [x] 本地 Web API 与工作台 UI
- [x] CBE 原生可执行文件
- [x] smoke 测试与 chmm 安装验证
- [x] App Craft Pro V3.0 UI 体检 100/100
- [x] `init` 清单模板 API（`chm.json` / `index.chpp` / `README.md`，不覆盖已有清单）
- [x] 仓库索引 JSON API（扫描 `.chm`，输出包名/导入名/版本/入口/依赖/SHA-256/大小与错误列表）
- [x] 默认工作台 UI 接入 `init` / `index` 模式（包名、导入名、索引输出路径、结果与错误展示）
- [x] 发布到 GitHub Releases（v0.2.0）

## 已完成（0.4.0）

- [x] `chm-studio` CLI 参数入口（`validate` / `pack` / `inspect` / `init` / `index`）
- [x] `init` / `index` 的 CLI 参数入口

## 已完成（0.5.0）

- [x] Apple Design 版 UI（`ui/apple/index.html`）接入 `init` / `index` 模式（五种模式、包名/导入名输入、索引输出路径与错误展示、窄屏分段控件适配）

## 已完成（0.6.0）

- [x] `SHA256SUMS` 摘要清单生成与校验：`pack --sums` / `POST /api/pack` 的 `sums` 参数写入或更新同目录清单（保留其他包条目），`verify-sums` CLI 与 `POST /api/verify-sums` 校验 `.chm` 与清单；两套 UI 的打包模式新增摘要清单开关

## 已完成（0.7.0）

- [x] `chm.json` 可选 `changelog` 字段（字符串或非空字符串数组）：校验、`validate` 返回、`index` 输出与 `init` 模板；smoke 覆盖非法类型/空项拒绝；修复 CBE 无参数启动 `cliArgs()` 越界

## 下一步

- [ ] ZIP deflate 压缩写入与读取
- [ ] 包签名（非对称，`SHA256SUMS` 只是摘要清单）
