import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..");
const srcWasm = resolve(rootDir, "node_modules/@mediapipe/tasks-vision/wasm");
const dstWasm = resolve(rootDir, "public/wasm");

if (existsSync(srcWasm)) {
  mkdirSync(dstWasm, { recursive: true });
  cpSync(srcWasm, dstWasm, { recursive: true });
  console.log(`Copied MediaPipe WASM runtime to ${dstWasm}`);
}
