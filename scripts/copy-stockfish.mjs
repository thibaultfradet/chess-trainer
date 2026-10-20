// Copies the full NNUE multithreaded Stockfish build (js + wasm) from the
// `stockfish` npm package into public/stockfish/, where Vite serves it as a
// static asset. Runs on postinstall; public/stockfish/ is ignored by Git.
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const packageJsonPath = require.resolve("stockfish/package.json");
const packageDir = dirname(packageJsonPath);
const { buildVersion } = JSON.parse(readFileSync(packageJsonPath, "utf8"));

if (!buildVersion) {
  throw new Error("stockfish/package.json has no buildVersion field");
}

// "stockfish-<version>" is the full multithreaded build; the "-lite",
// "-single", "-lite-single" and "-asm" variants are not used.
const baseName = `stockfish-${buildVersion}`;
const files = [`${baseName}.js`, `${baseName}.wasm`];

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const targetDir = join(rootDir, "public", "stockfish");
mkdirSync(targetDir, { recursive: true });

for (const file of files) {
  const source = join(packageDir, "bin", file);
  if (!existsSync(source)) {
    throw new Error(`Stockfish file not found: ${source}`);
  }
  const target = join(targetDir, file);
  if (existsSync(target) && statSync(target).size === statSync(source).size) {
    continue;
  }
  copyFileSync(source, target, constants.COPYFILE_FICLONE);
  console.log(`copy-stockfish: ${file} -> public/stockfish/`);
}
