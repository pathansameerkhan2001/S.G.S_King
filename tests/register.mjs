import { existsSync, readFileSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const rootDir = path.resolve(import.meta.dirname, "..");
const srcDir = path.join(rootDir, "src");
const nextLinkUrl = pathToFileURL(path.join(import.meta.dirname, "stubs", "next-link.mjs")).href;
const nextImageUrl = pathToFileURL(path.join(import.meta.dirname, "stubs", "next-image.mjs")).href;
const serverOnlyUrl = pathToFileURL(path.join(import.meta.dirname, "stubs", "server-only.mjs")).href;

const NEXT_SUBPATHS = new Set(["next/server", "next/headers", "next/navigation", "next/cache"]);

function isFile(filePath) {
  try {
    return existsSync(filePath) && statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function resolveCandidate(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.mts`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  return candidates.find(isFile);
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "server-only") {
      return { shortCircuit: true, url: serverOnlyUrl };
    }
    if (specifier === "next/link") {
      return { shortCircuit: true, url: nextLinkUrl };
    }
    if (specifier === "next/image") {
      return { shortCircuit: true, url: nextImageUrl };
    }
    if (NEXT_SUBPATHS.has(specifier)) {
      return nextResolve(`${specifier}.js`, context);
    }

    if (specifier.startsWith("@/")) {
      const target = resolveCandidate(path.join(srcDir, specifier.slice(2)));
      if (target) {
        return {
          shortCircuit: true,
          url: pathToFileURL(target).href,
        };
      }
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:") &&
      !context.parentURL.includes("node_modules")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = resolveCandidate(path.resolve(parentDir, specifier));
      if (target) {
        return {
          shortCircuit: true,
          url: pathToFileURL(target).href,
        };
      }
    }

    return nextResolve(specifier, context);
  },

  load(url, context, nextLoad) {
    if (url.startsWith("file:") && (url.endsWith(".tsx") || (url.endsWith(".ts") && !url.includes("node_modules")))) {
      const filePath = fileURLToPath(url);
      const source = readFileSync(filePath, "utf8");
      const { outputText } = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      });
      return {
        shortCircuit: true,
        format: "module",
        source: outputText,
      };
    }

    return nextLoad(url, context);
  },
});
