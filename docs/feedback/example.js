// A fictional export receipt. The guide coordinates match both language versions.
globalThis.FeedbackExample = english => {
  const image = document.createElement("canvas");
  image.width = 1080;
  image.height = 656;
  const c = image.getContext("2d");
  const navy = "#142f38", teal = "#006961", slate = "#506771";
  const say = (zh, en) => english ? en : zh;
  function box(x, y, w, h, color, r = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function label(text, x, y, size, weight = 500, color = navy) {
    c.fillStyle = color;
    c.font = weight + " " + size + 'px "Segoe UI", "Microsoft YaHei UI", sans-serif';
    c.fillText(text, x, y);
  }
  box(0, 0, 1080, 656, "#ffffff");
  box(0, 0, 1080, 113, "#dff4eb");
  c.save();
  c.beginPath();
  c.rect(0, 0, 1080, 113);
  c.clip();
  box(907, 13, 126, 126, "#f8c15a", 63);
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    c.moveTo(537, 119 + i * 8);
    c.bezierCurveTo(755, -24 + i * 10, 910, 164 + i * 8, 1090, 42 + i * 9);
    c.lineTo(1110, 140);
    c.lineTo(537, 140);
    c.closePath();
    c.fillStyle = ["#b7ddd1", "#9ad0c5", "#77bfb3", "#529f9c", "#347b7d", "#14616a", "#17474e"][i];
    c.fill();
  }
  c.restore();
  box(50, 30, 53, 54, teal, 13);
  for (let y = 46; y <= 68; y += 11) box(63, y, y === 68 ? 17 : 27, 4, "#fff", 2);
  label(say("笔记导出", "Export notes"), 122, 70, 36, 650);
  label(say("导出中断", "Export paused"), 54, 192, 40, 680);
  label("52%", 944, 192, 36, 650, teal);
  box(55, 221, 970, 14, "#e5eceb", 7);
  box(55, 221, 504, 14, teal, 7);
  label(say("笔记本", "Notebook"), 55, 314, 26, 500, slate);
  label(say("北岸巡查记录", "Northbank survey"), 332, 314, 30, 610);
  box(55, 348, 970, 2, "#e4ebea");
  label(say("首次通知", "First notification"), 55, 409, 26, 500, slate);
  const email = english ? "pat@example.test" : "lin@example.test";
  label(email, 332, 410, 30, 520);
  label("11:12:07", 882, 409, 26, 500, slate);
  box(55, 446, 970, 2, "#e4ebea");
  label(say("重复通知", "Duplicate"), 55, 504, 26, 500, slate);
  label(email, 332, 505, 30, 520);
  label("11:12:12", 882, 504, 26, 500, slate);
  box(55, 551, 970, 66, "#fcf2dc", 11);
  label("HTTP 503", 78, 594, 26, 700, "#7e4217");
  label(say("服务繁忙。请稍后重试。", "Service busy. Try again in a few minutes."), 280, 594, 26, 500, "#7e4217");
  return {
    image,
    suggestions: [
      { x: 318, y: 370, w: 300, h: 58 },
      { x: 318, y: 273, w: 310, h: 56 },
    ],
  };
};
