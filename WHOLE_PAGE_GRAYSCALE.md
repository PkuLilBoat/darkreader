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

### YouTube 仍显示彩色

若弹窗出现 **Dark theme detected**，说明 Dark Reader 检测到网站原生深色主题并自动停用，整页灰度也会随之停用。点击弹窗左上角的网站域名按钮，显式启用该站点，使域名前出现勾选。无需全局关闭深色主题检测。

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

2026-12-05 验证：ESLint、发布/API 构建通过，17 组/77 项单元测试、30 项浏览器检查、48 项截图像素检查通过。浏览器检查覆盖四种渲染模式、0/50/100%、全屏、跨域 iframe、动态媒体、站点设置和开关清理。真实哔哩哔哩首页及用户 Edge 中的 YouTube 首页、频道页已验证黑白显示；YouTube 刷新及站内切换后仍生效。

Firefox、Safari、HDR、受保护视频、系统画中画窗口未实测。浏览器自身设置页、扩展商店等受限页面不适用。

## 实现说明

新增配置字段 `pageGrayscale`，默认 0，范围 0–100，不改变原有 `grayscale` 字段含义。动态和静态模式在顶层页面添加最终 CSS 灰度；CSS Filter 模式在原滤镜之后追加灰度。子 iframe 不重复去色。

Chromium 的 SVG URL 滤镜在跨进程 iframe 上可能遗漏最终去色，因此 Filter+ 开启新增灰度时改用 CSS 滤镜合成路径；数值归零后恢复原路径。滤镜作用于根元素，保留固定定位布局。

基线：Dark Reader `4.9.136`，提交 `6b354cdb0cf9673b15ac00789281cc1411eff806`。
