# 反馈隐私检查

[下载离线版](Feedback.zip?raw=true)　[截图实测](pictures.md)　[文字性能](measurements.md)　[English](#english)

导出在 52% 中断，同一邮箱五秒内收到两次通知。怎样向支持人员展示这两个时间和 HTTP 503，同时隐藏收件地址与笔记本名？

解压后打开 `feedback.html`。文字和截图都在本机处理。

## 试一张截图

1. 点「截图遮挡」「遮住邮箱」「找相同图块」。橙框会标出第二个地址。
2. 点「遮住此处」，再点「遮住笔记本名」。打开「预览成图」，核对两次通知时间和错误码。
3. 点「保存 PNG」。重新打开图片，可以看到三个实色方框。

![首次通知的地址已经遮住，橙框和右侧放大图标出第二次通知的地址](copies.png)

也可以打开或粘贴自己的 PNG、JPEG。用手指或鼠标拖出方框，拖动四角调整大小。用键盘时点「添加遮挡」，按方向键移动，按住 Shift 每次移动十个像素。位置和尺寸使用原图像素，从左上角的零开始计算。

查找按原图里每个像素的颜色匹配。相同文字换了字号、底色，或经过有损压缩，可能产生不同像素。保存前逐一检查头像、角标和其他文字。图片上限 24 MiB、1,200 万像素，单边最长 8,192 像素，最多添加 100 处遮挡。

图片与文字分别保存。关掉截图窗口可继续撰写文字，再打开会保留位置和编辑记录。「移除截图」回到示例，关闭页面清除本次内容。导出的 PNG 使用白色底图，移除原文件名和备注。查看[手机预览](saved.png)和[触屏复测](mobile/README.md)。

## 写一份反馈

点「试用示例」。选「邮箱 × 2」「下一处」「定位原文」，光标会选中期望结果里的收件地址。

![同一个收件地址在分享草稿里沿用相同编号](review.png)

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
node --test draft.test.mjs review.test.mjs bundle.test.mjs marks.test.mjs twins.test.mjs
node bundle.mjs feedback.html
python download.py --check
```

在文件地址后加 `#example` 打开中文示例，`#example&lang=en` 打开英文示例，`#example&image` 直接进入截图演示。运行 `python download.py` 可重新打包。

浏览器测试使用 `playwright-core` 和对应浏览器。测试在内存中接收复制内容，逐字核对下载文件，并检查隐藏原文、打印样式和长文定位。

```sh
node browser.mjs chromium feedback.html
node browser.mjs firefox feedback.html
node browser.mjs webkit feedback.html
node shot-browser.mjs chromium feedback.html
node copies-browser.mjs chromium feedback.html
```

## English

[Download the offline page](Feedback.zip?raw=true). Extract the file and open `feedback.html`. Choose **English**, then **Try example**. Select **Email × 2** and follow the second occurrence back to the expected result.

Paste a short log excerpt and choose the diagnostic codes you want to share. Select a name in the original or the draft to mask it. Use **Undo mask** to reverse a selection. Review the text with **Hide original** before copying or downloading Markdown. Source positions and counts stay on the page.

Choose **Mask image**, then **Mask email** and **Find copies**. Inspect the highlighted address before masking it. Review the PNG, check the names and timestamps, then save it separately. Drag to add masks or enter their pixel coordinates. Matching compares exact pixel values. Look for other sizes, backgrounds and compressed copies by eye. The exported PNG is flattened onto white and checked by reopening its masked pixels.
