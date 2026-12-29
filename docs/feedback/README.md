# 反馈隐私检查

[下载离线版](Feedback.zip?raw=true)　[性能对照](measurements.md)　[English](#english)

解压后打开 `feedback.html`，点「试用示例」。点草稿里的「邮箱 × 2」，切换到第二处，选「定位原文」。你会看到期望结果里的收件地址。

![一次导出失败的反馈，草稿用同一代称标出了两次出现的邮箱](review.png)

## 写一份反馈

1. 填写实际情况和期望结果。只粘贴复现问题所需的片段。
2. 把诊断片段放进「诊断日志」，或读入 512 KiB 以内的 UTF-8 文件。展开「选择诊断线索」，按出现次数选择要保留的错误码。每个选中的错误码在草稿里列一次。
3. 在原文或草稿中选中姓名、项目名，点对应的隐藏按钮。展开「额外隐藏的词」可以一次填写多行，或选择同时隐藏英文字母的大小写变体。误选时点「撤销隐藏」。
4. 在草稿上方点替换类别，用左右方向键逐处检查。勾选「只看同一代称」可追踪一个收件地址在两段文字中的位置。按 Esc 返回分类。
5. 点「只看草稿」，读一遍人名、单位和业务细节，再复制或保存 Markdown。浏览器要求手动复制时，使用选中的草稿文字。

## 处理范围

描述中的常见邮箱、网址、本机路径、网络地址、联系方式和凭据会换成代称。相同地址在同一份草稿中沿用一个编号。凭据和私密正文共用各自的类别名。自选词按完整字符替换，可以识别常见全角写法与组合重音。

诊断区只提取固定词表中的错误码和 HTTP 4xx、5xx 状态。原文位置留在页面内。打印、复制和下载使用草稿正文。页面关闭时清空，试用示例和个人草稿分开编辑。请把完整会话、真实密钥和附件留在原处。

## 运行检查

从本目录打开 [index.html](index.html) 可以直接试用源码版。使用支持 `Intl.Segmenter` 的浏览器。以下命令在本目录执行。

```sh
node --test draft.test.mjs review.test.mjs bundle.test.mjs
node bundle.mjs feedback.html
python download.py --check
```

加上 `#example` 打开中文示例，加上 `#example&lang=en` 打开英文示例。运行 `python download.py` 可重新打包。

浏览器测试使用 `playwright-core` 和对应浏览器。测试在内存中接收复制内容，逐字核对下载文件，并检查隐藏原文、打印样式和长文定位。

```sh
node browser.mjs chromium feedback.html
node browser.mjs firefox feedback.html
node browser.mjs webkit feedback.html
```

## English

[Download the offline page](Feedback.zip?raw=true). Extract the file and open `feedback.html`. Choose **English**, then **Try example**. Select **Email × 2** and follow the second occurrence back to the expected result.

Paste a short log excerpt and choose the diagnostic codes you want to share. Select a name in the original or the draft to mask it. Use **Undo mask** to reverse a selection. Review the text with **Hide original** before copying or downloading Markdown. Source positions and counts stay on the page.
