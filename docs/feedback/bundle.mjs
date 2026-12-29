import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

// Produce one offline file. The two script hashes authorize exactly its contents.
const read = async name => (await readFile(new URL(name, import.meta.url), "utf8")).replaceAll("\r\n", "\n");
const hash = content => "'sha256-" + createHash("sha256").update(content).digest("base64") + "'";
const [template, css, draft, ui] = await Promise.all(["index.html", "screen.css", "draft.js", "screen.js"].map(read));
const output = template.replace("style-src 'self'", () => "style-src " + hash(css))
  .replace("script-src 'self'", () => "script-src " + hash(draft) + " " + hash(ui))
  .replace('<link rel="stylesheet" href="screen.css">', () => "<style>" + css + "</style>")
  .replace(/  <script src="(?:draft|screen)\.js" defer><\/script>\n/g, "")
  .replace("</body>", () => "<script>" + draft + "</script>\n<script>" + ui + "</script>\n</body>");
if (output.includes(' src=') || output.includes(' href=') || !output.includes("<style>")) {
  throw new Error("Expected a self-contained page");
}
await writeFile(process.argv[2] ?? "feedback.html", output, "utf8");
console.log("Feedback draft", Buffer.byteLength(output), "bytes");
