import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

// Produce a single offline page with a hash for every inline asset.
const read = async name => (await readFile(new URL(name, import.meta.url), "utf8")).replaceAll("\r\n", "\n");
const hash = content => "'sha256-" + createHash("sha256").update(content).digest("base64") + "'";
const [template, css, ...scripts] = await Promise.all(
  ["index.html", "screen.css", "draft.js", "strings.js", "review.js", "marks.js", "picture.js", "twins.js", "example.js", "surface.js", "screenshot.js", "screen.js"].map(read),
);
const output = template.replace("style-src 'self'", () => "style-src " + hash(css))
  .replace("script-src 'self'", () => "script-src " + scripts.map(hash).join(" "))
  .replace('<link rel="stylesheet" href="screen.css">', () => "<style>" + css + "</style>")
  .replace(/  <script src="(?:draft|strings|review|marks|picture|twins|example|surface|screenshot|screen)\.js" defer><\/script>\n/g, "")
  .replace("</body>", () => scripts.map(source => "<script>" + source + "</script>\n").join("") + "</body>");
if (output.includes(' src=') || output.includes(' href=') || !output.includes("<style>")) {
  throw new Error("Expected a self-contained page");
}
await writeFile(process.argv[2] ?? "feedback.html", output, "utf8");
console.log("Feedback draft", Buffer.byteLength(output), "bytes");
