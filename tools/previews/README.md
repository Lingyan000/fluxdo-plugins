# 市场展示素材

`scenes.json` 保存展示场景、文案和本地图片映射。页面由 FluxDO 的实际组件渲染，直接加载各插件已经生成的 `ui.rfwtxt`、语言目录和 `icons.json`；不会把截图布局写回插件。图片中的用户、商品、价格和订单都是模拟内容，未使用真实账号或交易记录。

`images/` 的 SVG 是为这些示例绘制的几何插画和头像，随场景保留源码，不依赖网络图床。页面正文使用标准文字缩放；明暗主题跟随宿主。随手记使用真实服务卡片外壳，避免将一张卡片截成大半屏空白。

在已经初始化的 FluxDO 工作区设置 `PREVIEW_CJK_FONT` 为本机中文字体路径，然后运行：

```sh
flutter test --no-pub test/preview/plugin_market_screenshots_test.dart \
  --dart-define=PLUGIN_PREVIEW_CATALOG=/path/to/fluxdo-plugins \
  --dart-define=PLUGIN_PREVIEW_OUTPUT=build/plugin-market-previews
```

导出入口位于 [FluxDO 的预览目录](https://github.com/Lingyan000/fluxdo/tree/dev/test/preview)。不传场景目录时跳过，日常测试不会生成市场素材。

每张图输出为 1080 × 1680 PNG。导出会检查关键文字的可见范围、图片映射和布局异常；仍需人工检查文字裁切、图标、图片与明暗对比。确认后复制到插件的 `previews/`，先提交图片，再让条目的 `screenshots` 引用该不可变提交，并运行 `node tools/catalog.mjs` 同步目录。截图可以独立更新，插件包的版本、下载地址、摘要与签名保持原发行记录。

发布展示图只选正常使用的代表场景；大字、离线失败和加载态截图继续用于宿主回归，不混入展示图。旧版本素材仍可通过原提交或发行标签访问。
