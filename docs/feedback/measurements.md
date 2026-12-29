# 草稿编辑性能

把 512 KiB 日志留在输入框里连续改写正文，新版只在日志变化时统计错误码。遇到大量相邻代称，页面保留全部文字，给前 96 处和当前选中的代称添加独立按钮。每 64 个后续代称之间放一个可选换行点。

## 浏览器实测

同一台 Windows 电脑，窗口 1280 × 820。每次重新打开离线页面，输入合成文本，预热一轮，再交替先后次序测六轮。表中为每轮总耗时的中位数，单位为毫秒。计时从改写输入框内容开始，包含输入事件、草稿生成和读取布局，文件读取、首屏加载与屏幕绘制另计。

| 浏览器及原始记录 | 大日志下编辑 30 次，原版 | 新版 | 密集代称下编辑 3 次，原版 | 新版 |
| --- | ---: | ---: | ---: | ---: |
| [Chromium 153](bench/chromium.json) | 81.05 | 8.40 | 420.90 | 113.10 |
| [Firefox 155](bench/firefox.json) | 109.50 | 16.00 | 89.00 | 45.50 |
| [WebKit 26.6](bench/webkit.json) | 115.50 | 14.00 | 1373.00 | 28.50 |

日志用例每次保留两处代称和三个错误码。密集用例以单字作为隐藏词，生成 5,120 处替换。每轮都将两版的预览正文逐字比较。三个浏览器的结果全部一致。

## 复测

原版出自 [2084107](https://github.com/Vickylines/dsh-purge1/tree/20841071f5bf8d3069fb8b50ea31c89260ad4b8f/docs/feedback)。分别打开两版的 `docs/feedback` 目录，运行 `node bundle.mjs`。将生成的文件放到同一工作目录，分别命名为 `before.html` 和 `after.html`。

在新版目录准备好 `playwright-core` 与浏览器。将以下参数换成相应文件路径。结果包含两个页面的 SHA-256、浏览器版本、每次用时、代称元素数量和中位数。

```sh
node benchmark.mjs chromium before.html after.html chromium.json
node benchmark.mjs firefox before.html after.html firefox.json
node benchmark.mjs webkit before.html after.html webkit.json
```
