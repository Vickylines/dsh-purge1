# 反馈隐私检查

在浏览器里整理一份可以分享的反馈。打开 [index.html](index.html)，点「试用示例」。示例和自己的内容分开编辑，页面关闭时清空。

1. 写下实际情况和期望结果。可以选择填写使用环境。
2. 把诊断片段放进「诊断日志」，或读入 512 KiB 以内的 UTF-8 文本。草稿只引用识别出的常见错误码和 HTTP 4xx、5xx 状态。
3. 在原文中选中姓名或项目名，点「隐藏选中文字」。也可以展开「额外隐藏的词」逐行填写。匹配区分大小写。
4. 点「只看草稿」，复读一遍专有名称和业务细节，再复制或保存 Markdown。浏览器要求手动复制时，使用下方选中的草稿。

## 处理规则

描述里的常见邮箱、网址、本机路径、网络地址、联系方式和凭据会换成代称。同一份反馈中，重复出现的邮箱沿用同一个编号。凭据和私密正文统一隐藏。规则按文本模式匹配，真实姓名、业务代号和拼写变体适合加入自选词。

网页直接在本机运行。页面只在当前会话中保留原文，复制、下载和打印使用草稿。请只粘贴复现问题所需的片段。完整会话、真实密钥和附件请留在原处。

## 本地检查

在仓库根目录使用 Node.js 运行下面两条命令。

```sh
node --test docs/feedback/draft.test.mjs docs/feedback/bundle.test.mjs
node docs/feedback/bundle.mjs feedback.html
```

第二条命令把样式、处理规则和界面合成一个离线文件。打开 `feedback.html#example` 体验中文示例，打开 `feedback.html#example&lang=en` 体验英文示例。

浏览器测试另用 Playwright。准备好 `playwright-core` 和对应浏览器后，运行 `node docs/feedback/browser.mjs chromium feedback.html`。第一个参数也可换成 `webkit` 或 `firefox`。测试在内存中接收复制内容，逐字核对下载文件。

## English

Open [index.html](index.html) locally and select **English**. Use **Try example** to inspect a fictional report. Enter your own description, then paste a short excerpt in **Diagnostic log**. Only recognized error codes and HTTP error statuses from that field appear in the draft. Select names or internal references in your description and use **Mask selection**. Review the result with **Hide original** before copying or downloading Markdown.
