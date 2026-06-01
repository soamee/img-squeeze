#!/usr/bin/env node

import { readdir, stat } from "node:fs/promises";
import { join, extname, basename, dirname } from "node:path";
import { existsSync } from "node:fs";
import sharp from "sharp";

// ── Colors ──────────────────────────────────────────────────────────────────

const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m",
  red: "\x1b[31m",
  white: "\x1b[37m",
  gray: "\x1b[90m",
};

// ── Helpers ─────────────────────────────────────────────────────────────────

function formatBytes(bytes) {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return (bytes / Math.pow(1024, i)).toFixed(1) + " " + units[i];
}

function savingsColor(pct) {
  if (pct >= 50) return c.green;
  if (pct >= 20) return c.yellow;
  return c.dim;
}

function padRight(str, len) {
  return str.length >= len ? str.slice(0, len) : str + " ".repeat(len - str.length);
}

function padLeft(str, len) {
  return str.length >= len ? str : " ".repeat(len - str.length) + str;
}

// ── Arg parsing ─────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const args = {
    dir: ".",
    maxWidth: 1200,
    quality: 80,
    webp: true,
    avif: false,
    dryRun: false,
    help: false,
  };

  const raw = argv.slice(2);

  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    if (a === "--help" || a === "-h") {
      args.help = true;
    } else if (a === "--dir") {
      args.dir = raw[++i];
    } else if (a === "--max-width") {
      args.maxWidth = parseInt(raw[++i], 10);
    } else if (a === "--quality") {
      args.quality = parseInt(raw[++i], 10);
    } else if (a === "--webp") {
      args.webp = true;
    } else if (a === "--no-webp") {
      args.webp = false;
    } else if (a === "--avif") {
      args.avif = true;
    } else if (a === "--dry-run") {
      args.dryRun = true;
    } else if (!a.startsWith("--")) {
      args.dir = a;
    }
  }

  return args;
}

// ── Scan directory ──────────────────────────────────────────────────────────

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

async function scanImages(dir) {
  const files = [];

  async function walk(d) {
    const entries = await readdir(d, { withFileTypes: true });
    for (const entry of entries) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (IMAGE_EXTS.has(extname(entry.name).toLowerCase())) {
        files.push(full);
      }
    }
  }

  await walk(dir);
  return files.sort();
}

// ── Process single image ────────────────────────────────────────────────────

async function processImage(filePath, opts) {
  const results = [];
  const originalStat = await stat(filePath);
  const originalSize = originalStat.size;
  const ext = extname(filePath).toLowerCase();
  const nameNoExt = join(dirname(filePath), basename(filePath, extname(filePath)));

  const image = sharp(filePath);
  const metadata = await image.metadata();

  const needsResize = metadata.width > opts.maxWidth;
  const resizeOpts = needsResize ? { width: opts.maxWidth } : undefined;

  // Optimize original format
  let pipeline = sharp(filePath);
  if (resizeOpts) pipeline = pipeline.resize(resizeOpts);

  if (ext === ".png") {
    pipeline = pipeline.png({ quality: opts.quality, palette: true });
  } else if (ext === ".jpg" || ext === ".jpeg") {
    pipeline = pipeline.jpeg({ quality: opts.quality, mozjpeg: true });
  } else if (ext === ".webp") {
    pipeline = pipeline.webp({ quality: opts.quality });
  }

  if (!opts.dryRun) {
    const buf = await pipeline.toBuffer();
    const { default: fsPromises } = await import("node:fs/promises");
    await fsPromises.writeFile(filePath, buf);
    const newSize = buf.length;
    results.push({
      file: filePath,
      format: ext.replace(".", "").toUpperCase(),
      originalSize,
      newSize,
    });
  } else {
    results.push({
      file: filePath,
      format: ext.replace(".", "").toUpperCase(),
      originalSize,
      newSize: originalSize,
      dryRun: true,
    });
  }

  // Generate WebP
  if (opts.webp && ext !== ".webp") {
    const webpPath = nameNoExt + ".webp";
    let webpPipeline = sharp(filePath);
    if (resizeOpts) webpPipeline = webpPipeline.resize(resizeOpts);
    webpPipeline = webpPipeline.webp({ quality: opts.quality });

    if (!opts.dryRun) {
      const buf = await webpPipeline.toBuffer();
      const { default: fsPromises } = await import("node:fs/promises");
      await fsPromises.writeFile(webpPath, buf);
      results.push({
        file: webpPath,
        format: "WEBP",
        originalSize,
        newSize: buf.length,
        generated: true,
      });
    } else {
      results.push({
        file: webpPath,
        format: "WEBP",
        originalSize,
        newSize: null,
        dryRun: true,
        generated: true,
      });
    }
  }

  // Generate AVIF
  if (opts.avif) {
    const avifPath = nameNoExt + ".avif";
    let avifPipeline = sharp(filePath);
    if (resizeOpts) avifPipeline = avifPipeline.resize(resizeOpts);
    avifPipeline = avifPipeline.avif({ quality: opts.quality });

    if (!opts.dryRun) {
      const buf = await avifPipeline.toBuffer();
      const { default: fsPromises } = await import("node:fs/promises");
      await fsPromises.writeFile(avifPath, buf);
      results.push({
        file: avifPath,
        format: "AVIF",
        originalSize,
        newSize: buf.length,
        generated: true,
      });
    } else {
      results.push({
        file: avifPath,
        format: "AVIF",
        originalSize,
        newSize: null,
        dryRun: true,
        generated: true,
      });
    }
  }

  return results;
}

// ── Table output ────────────────────────────────────────────────────────────

function printResults(allResults) {
  const colFile = 40;
  const colFmt = 6;
  const colBefore = 10;
  const colAfter = 10;
  const colSaved = 10;

  const header =
    c.bold +
    padRight("File", colFile) +
    padLeft("Format", colFmt) +
    padLeft("Before", colBefore) +
    padLeft("After", colAfter) +
    padLeft("Saved", colSaved) +
    c.reset;

  const separator = c.gray + "-".repeat(colFile + colFmt + colBefore + colAfter + colSaved) + c.reset;

  console.log();
  console.log(header);
  console.log(separator);

  let totalBefore = 0;
  let totalAfter = 0;

  for (const r of allResults) {
    const shortFile = r.file.length > colFile - 2 ? "..." + r.file.slice(-(colFile - 5)) : r.file;
    const tag = r.generated ? `${c.cyan}+${r.format}${c.reset}` : r.format;
    const before = formatBytes(r.originalSize);

    if (r.dryRun && r.newSize === null) {
      const line =
        padRight(shortFile, colFile) +
        padLeft(tag, colFmt + (r.generated ? c.cyan.length + c.reset.length : 0)) +
        padLeft(before, colBefore) +
        padLeft(c.dim + "--" + c.reset, colAfter + c.dim.length + c.reset.length) +
        padLeft(c.dim + "dry-run" + c.reset, colSaved + c.dim.length + c.reset.length);
      console.log(line);
      continue;
    }

    const after = formatBytes(r.newSize);
    const pct = ((1 - r.newSize / r.originalSize) * 100).toFixed(1);
    const pctNum = parseFloat(pct);
    const savedStr = pctNum > 0 ? `-${pct}%` : `+${Math.abs(pctNum)}%`;
    const savedColored = savingsColor(pctNum) + savedStr + c.reset;

    totalBefore += r.originalSize;
    totalAfter += r.newSize;

    const line =
      padRight(shortFile, colFile) +
      padLeft(tag, colFmt + (r.generated ? c.cyan.length + c.reset.length : 0)) +
      padLeft(before, colBefore) +
      padLeft(after, colAfter) +
      padLeft(savedColored, colSaved + savingsColor(pctNum).length + c.reset.length);

    console.log(line);
  }

  console.log(separator);

  const totalPct = totalBefore > 0 ? ((1 - totalAfter / totalBefore) * 100).toFixed(1) : "0.0";
  console.log(
    c.bold +
      padRight("Total", colFile) +
      padLeft("", colFmt) +
      padLeft(formatBytes(totalBefore), colBefore) +
      padLeft(formatBytes(totalAfter), colAfter) +
      padLeft(`${c.green}-${totalPct}%${c.reset}`, colSaved + c.green.length + c.reset.length) +
      c.reset
  );
  console.log();
}

// ── Help ────────────────────────────────────────────────────────────────────

function printHelp() {
  console.log(`
${c.bold}img-squeeze${c.reset} -- Batch image optimizer

${c.bold}Usage:${c.reset}
  img-squeeze [dir] [options]
  npx img-squeeze ./public/images

${c.bold}Options:${c.reset}
  --dir <path>        Directory to scan (default: current dir)
  --max-width <px>    Resize images wider than this (default: 1200)
  --quality <1-100>   Compression quality (default: 80)
  --webp              Generate WebP versions (default: true)
  --no-webp           Skip WebP generation
  --avif              Generate AVIF versions
  --dry-run           Show what would be done without writing files
  -h, --help          Show this help message

${c.bold}Examples:${c.reset}
  img-squeeze ./src/assets
  img-squeeze --dir ./images --max-width 800 --quality 75
  img-squeeze ./public --avif --quality 70
  img-squeeze ./photos --dry-run
`);
}

// ── Main ────────────────────────────────────────────────────────────────────

async function main() {
  const opts = parseArgs(process.argv);

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  if (!existsSync(opts.dir)) {
    console.error(`${c.red}Error:${c.reset} Directory not found: ${opts.dir}`);
    process.exit(1);
  }

  console.log(`\n${c.bold}img-squeeze${c.reset} ${c.dim}v1.0.0${c.reset}`);
  console.log(`${c.dim}Scanning ${opts.dir} ...${c.reset}`);

  const files = await scanImages(opts.dir);

  if (files.length === 0) {
    console.log(`${c.yellow}No images found in ${opts.dir}${c.reset}\n`);
    process.exit(0);
  }

  console.log(`${c.cyan}Found ${files.length} image(s)${c.reset}`);

  if (opts.dryRun) {
    console.log(`${c.yellow}Dry run mode -- no files will be modified${c.reset}`);
  }

  const config = [
    `max-width: ${opts.maxWidth}px`,
    `quality: ${opts.quality}`,
    opts.webp ? "webp: yes" : "webp: no",
    opts.avif ? "avif: yes" : null,
  ]
    .filter(Boolean)
    .join(", ");

  console.log(`${c.dim}${config}${c.reset}`);

  const allResults = [];

  for (const file of files) {
    try {
      const results = await processImage(file, opts);
      allResults.push(...results);
    } catch (err) {
      console.error(`${c.red}Error processing ${file}:${c.reset} ${err.message}`);
    }
  }

  printResults(allResults);
}

main().catch((err) => {
  console.error(`${c.red}Fatal:${c.reset} ${err.message}`);
  process.exit(1);
});
