# img-squeeze

Batch image optimizer CLI. Resize, compress, and generate WebP/AVIF versions from PNG/JPG sources. Built on [sharp](https://sharp.pixelplumbing.com/).

## Install

```bash
# Run directly with npx (no install needed)
npx img-squeeze ./public/images

# Or install globally
npm install -g img-squeeze
```

## Usage

```bash
# Optimize all images in a directory (resizes to 1200px max, generates WebP)
img-squeeze ./src/assets

# Custom max width and quality
img-squeeze --dir ./images --max-width 800 --quality 75

# Generate AVIF alongside WebP
img-squeeze ./public --avif --quality 70

# Preview changes without writing anything
img-squeeze ./photos --dry-run

# Skip WebP generation (optimize originals only)
img-squeeze ./assets --no-webp
```

## Options

| Flag | Default | Description |
|------|---------|-------------|
| `--dir <path>` | `.` | Directory to scan recursively |
| `--max-width <px>` | `1200` | Resize images wider than this value |
| `--quality <1-100>` | `80` | Compression quality for all formats |
| `--webp` | `true` | Generate WebP versions alongside originals |
| `--no-webp` | | Skip WebP generation |
| `--avif` | `false` | Generate AVIF versions alongside originals |
| `--dry-run` | `false` | Show what would happen without modifying files |
| `-h, --help` | | Show help message |

## Sample Output

```
img-squeeze v1.0.0
Scanning ./public/images ...
Found 4 image(s)
max-width: 1200px, quality: 80, webp: yes

File                                    Format    Before     After     Saved
------------------------------------------------------------------------------
hero-banner.png                            PNG    1.8 MB   412.5 KB  -77.6%
hero-banner.webp                         +WEBP    1.8 MB   298.1 KB  -83.8%
team-photo.jpg                            JPEG  845.2 KB   310.4 KB  -63.3%
team-photo.webp                          +WEBP  845.2 KB   245.8 KB  -70.9%
logo.png                                   PNG   52.3 KB    38.1 KB  -27.1%
logo.webp                               +WEBP   52.3 KB    24.6 KB  -53.0%
og-image.jpg                              JPEG  524.7 KB   198.3 KB  -62.2%
og-image.webp                            +WEBP  524.7 KB   156.2 KB  -70.2%
------------------------------------------------------------------------------
Total                                             4.2 MB     1.6 MB  -61.2%
```

## What It Does

1. Recursively scans the target directory for PNG, JPG, JPEG, and WebP files
2. Resizes any image wider than `--max-width` (preserves aspect ratio)
3. Compresses originals in place (PNG uses palette mode, JPG uses MozJPEG)
4. Generates a `.webp` copy next to each original (unless `--no-webp`)
5. Optionally generates `.avif` copies (`--avif`)
6. Prints a summary table with before/after sizes and savings percentage

## Requirements

- Node.js 18+

## License

MIT -- see [LICENSE](./LICENSE)
