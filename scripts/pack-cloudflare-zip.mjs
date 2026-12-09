import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const outZipPath = path.join(rootDir, 'apron3d-cloudflare-pages.zip');

if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('Error: dist/ directory not found. Run `npm run build` first.');
  process.exit(1);
}

const zip = new JSZip();

function addDirToZip(dirPath, relativeBase = '') {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    const relPath = relativeBase ? `${relativeBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDirToZip(fullPath, relPath);
    } else if (entry.isFile()) {
      const content = fs.readFileSync(fullPath);
      // Avoid re-compressing already-compressed zip files for speed
      const isAlreadyCompressed = entry.name.endsWith('.zip') || entry.name.endsWith('.gz');
      zip.file(relPath, content, {
        compression: isAlreadyCompressed ? 'STORE' : 'DEFLATE',
        compressionOptions: isAlreadyCompressed ? undefined : { level: 9 },
      });
    }
  }
}

addDirToZip(distDir);

const buffer = await zip.generateAsync({ type: 'nodebuffer' });
fs.writeFileSync(outZipPath, buffer);

const fileList = Object.keys(zip.files).filter((k) => !zip.files[k].dir);
console.log(
  `Packaged ${fileList.length} files into ${path.basename(outZipPath)} (${(
    buffer.length / 1024
  ).toFixed(1)} KB)`
);
console.log('Root entries:', fileList.join(', '));
