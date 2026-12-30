# Android 触屏复测

[测试程序](Trial.java)用 WebView 打开同一份离线页面，在应用窗口分发手指触摸事件。图片来自页面自带的虚构示例。程序把坐标和像素数量写到 `MaskFixture` 日志。测试范围到 PNG 回读预览，下载文件另在桌面浏览器里检验。

构建用 Node.js 24、Python 3、JDK 17、Android SDK Platform 36 和 Build Tools 35.0.0。将 `ANDROID_HOME` 指向 SDK，并把 Java 和 adb 加进命令路径。

在本目录执行下列命令。每次构建都在临时目录中生成测试签名，安装时使用一台新启动的临时模拟器。将示例序列号换为自己的模拟器序列号。

```sh
python build.py touch.apk
adb -s emulator-5554 install -t touch.apk
adb -s emulator-5554 shell am start -W -n offline.fixture.masks/.Trial
adb -s emulator-5554 logcat -s MaskFixture:I
```

## 本次结果

Android 15、WebView 124.0.6367.219，页面宽 320、高 568 CSS 像素。[六轮冷启动](steps.txt)均通过 18 项检查。每轮包含 19 次触摸，末行显示 `FINISHED 18`。测试在页面完成滚动绘制后分发下一次手势。

![重开截图，三处遮挡和通知时间一并保留](restored.png)

| 操作 | 检查结果 |
| --- | --- |
| 遮住首次通知里的邮箱，查找另一处 | 原图上从 (318, 370) 定位到 (318, 465)，两处各 300 × 58 像素 |
| 遮住笔记本名，撤销再重做 | 三处遮挡共 52,160 像素，PNG 逐点回读一致 |
| 在原图拖出第四个方框，移动并拉伸左上角 | 方框变为 443 × 99，PNG 中的遮挡面积为 96,017 像素 |
| 连续撤销三次，关闭重开 | 依次恢复尺寸、位置和数量，重开保留三处遮挡 |

最初的复测发现，同一邮箱在原画布上逐点一致，按原尺寸绘制到另一张画布后，有 18 个颜色通道相差一级。关掉一比一绘制时的插值后，两处像素重新一致。现在[编辑与导出](../picture.js)和[查找原图](../twins.js)使用同一条绘制路径。
