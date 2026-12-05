# Dark Reader 整页灰度

基于 [Dark Reader](https://github.com/darkreader/darkreader) 的个人 Fork，沿用 MIT 许可证。不是 Dark Reader 官方发布版，未上架扩展商店。上游文档及署名保留。

## 功能

在原有 **Grayscale** 下方增加 **Whole-page grayscale / 整页灰度**，两项设置独立。

- 0%：保留原有颜色；100%：整页黑白；中间数值：部分去色，每次调节 5%。
- 作用于整页最终显示，包括图片、背景图、图标、Canvas、网页内视频和 iframe。全屏内容也应用滤镜。
- 支持全局设置及当前网站单独设置，沿用 Dark Reader 的站点开关。
- 保留原有深浅色模式及亮度、对比度、Sepia、Grayscale 设置。

## 安装与使用

在 [Releases](https://github.com/PkuLilBoat/darkreader/releases) 下载此 Fork 的 Chrome MV3 压缩包，解压后使用包含 `manifest.json` 的文件夹。也可以从源码构建。

1. 在 Edge 或 Chrome 的扩展管理页打开开发者模式，选择“加载解压缩的扩展”，选中上述文件夹。
2. 若已启用商店版 Dark Reader，先停用它，避免两个版本同时处理页面。
3. 打开目标网站，点击 Dark Reader，将新增的 **Whole-page grayscale** 调到 100%。需要仅当前站点生效时，使用 **Only for… / 仅用于…** 设置。

### 原生深色网站与旧版更新

修复版 2 将整页灰度与深色主题自动停用分开处理。网站自带深色主题（如 YouTube、Oil Book）或位于 Dark Reader 深色站点列表时，会保留网站原有配色，仅叠加整页灰度；无需逐站点手动启用。弹窗显示站点已启用，并提示 **Whole-page grayscale / 整页灰度**。

总开关关闭、手动禁用当前网站、仅启用列表模式，以及 PDF / 文件 / 受保护页面的限制仍然有效。灰度归零后，恢复 Dark Reader 原有的深色主题停用行为。

若旧版仍显示 **Dark theme detected** 且域名前是叉号，下载最新修复版，将原先加载的扩展文件夹内容更新后，在扩展管理页面点击该扩展的“重新加载”，再刷新网页。扩展详情中的版本名称应为 `4.9.136 Whole-page grayscale fix 2`。仅刷新网页不会重启旧版后台逻辑。旧版临时办法仍是点击域名按钮显式启用该站点。

## 构建与验证

```sh
npm ci --ignore-scripts
npm run lint
npm test
node tasks/cli.js build --release --chrome-mv3 --api
```

可加载的文件夹：`build/release/chrome-mv3/`。

额外浏览器与像素检查：

```sh
node test-whole-page-grayscale.mjs
python3 test-grayscale-pixels.py
```

浏览器脚本依赖已安装的 Google Chrome，默认使用 macOS `/Applications/Google Chrome.app`；其他位置通过环境变量 `CHROME_EXECUTABLE_PATH` 指定。像素检查依赖 Python Pillow。两份脚本默认将结果写入忽略追踪的 `test-results/whole-page-grayscale/`，可用 `GRAYSCALE_TEST_OUTPUT` 指定其他目录。测试会在独立的临时浏览器配置中加载扩展，不操作日常浏览器配置。

2026-12-05 验证：ESLint、发布/API 构建通过，17 组/80 项单元测试、48 项浏览器检查、53 项截图像素检查通过。浏览器检查覆盖四种渲染模式、0/50/100%、全屏、跨域 iframe、动态媒体、站点设置和开关清理；新增原生深色主题检测后的灰度保留、强度更新、归零、总开关、站点按钮及刷新回归。修复版在 Oil Book 原生深色页面（14 张已加载的大图片、没有启用站点例外）及哔哩哔哩上验证。YouTube 在此前用户 Edge 中已通过显式启用验证；本轮隔离浏览器未复现其原生深色模式，不能作为新版自动检测分支的实测证据。

Firefox、Safari、HDR、受保护视频、系统画中画窗口未实测。浏览器自身设置页、扩展商店等受限页面不适用。

## 实现说明

新增配置字段 `pageGrayscale`，默认 0，范围 0–100，不改变原有 `grayscale` 字段含义。动态和静态模式在顶层页面添加最终 CSS 灰度；CSS Filter 模式在原滤镜之后追加灰度。子 iframe 不重复去色。

Chromium 的 SVG URL 滤镜在跨进程 iframe 上可能遗漏最终去色，因此 Filter+ 开启新增灰度时改用 CSS 滤镜合成路径；数值归零后恢复原路径。滤镜作用于根元素，保留固定定位布局。

基线：Dark Reader `4.9.136`，提交 `6b354cdb0cf9673b15ac00789281cc1411eff806`。
