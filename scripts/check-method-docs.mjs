import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { scriptMethods } from "./method-docs.mjs";

// 应用、插件指南及阅读器构建产物由上游同步。站点自己的脚本检查 src/site 下的源文件。
const generated =
  /^(?:public\/(?:app\/|docs\/plugins\/|(?:moki-site|home-next)\.js$)|src\/site\/(?:app\/|docs\/plugins\/|moki-site\.js$|notes\/csharp\/notes-viewer\.js$))/;
const files = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  },
).split("\0");
let total = 0;
let missing = 0;
for (const file of files) {
  if (
    !/\.(?:[cm]?[jt]sx?)$/.test(file) ||
    generated.test(file) ||
    !existsSync(file)
  )
    continue;
  const text = readFileSync(file, "utf8");
  const methods = scriptMethods(file, text);
  total += methods.length;
  for (const method of methods) {
    if (method.documented) continue;
    console.error(
      file + ":" + method.line + "  " + method.name + " 缺少中文职责说明",
    );
    missing++;
  }
}
console.log("检查 " + total + " 个方法，缺少中文文档 " + missing + " 个。");
if (missing) process.exitCode = 1;
