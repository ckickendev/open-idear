// Runs every src/**/__tests__/*.test.ts file, a few at a time. Usage: npm test
import { spawn } from "node:child_process";
import { globSync } from "node:fs";
import os from "node:os";
import { pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const hook = pathToFileURL(path.join(import.meta.dirname, "test-resolve.mjs")).href;
const files = globSync("src/**/__tests__/*.test.ts", { cwd: root }).sort();
const queue = [...files];
const failed = [];

const runOne = (file) =>
  new Promise((resolve) => {
    let output = "";
    const child = spawn(
      process.execPath,
      ["--experimental-strip-types", "--no-warnings", "--import", hook, file],
      { cwd: root },
    );
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (code) => {
      console.log(`${code === 0 ? "PASS" : "FAIL"} ${file}`);
      if (code !== 0) {
        failed.push(file);
        console.log(output.split("\n").slice(-40).join("\n"));
      }
      resolve();
    });
  });

const workers = Math.max(1, Math.min(6, os.availableParallelism() - 1));
await Promise.all(
  Array.from({ length: workers }, async () => {
    while (queue.length) await runOne(queue.shift());
  }),
);

console.log(`\n${files.length - failed.length} of ${files.length} test files passed`);
process.exit(failed.length ? 1 : 0);
