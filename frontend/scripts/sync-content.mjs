/* Copies Plumb-written content from ../sales into the frontend so it ships with the build:
     ../sales/new-ria-exam-checklist.md  -> src/content/new-ria-checklist.md
     ../sales/new-ria-exam-checklist.pdf -> public/new-ria-checklist.pdf (if present)
   and records whether a PDF exists in src/content/checklistMeta.ts. Run by hand when the
   source changes (`node scripts/sync-content.mjs`), then commit the copies: the Vercel build
   does not read ../sales. */
import { copyFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sales = resolve(root, '..', 'sales');
const md = join(sales, 'new-ria-exam-checklist.md');
const pdf = join(sales, 'new-ria-exam-checklist.pdf');

if (!existsSync(md)) {
  console.error(`sync-content: ${md} not found`);
  process.exit(1);
}
copyFileSync(md, join(root, 'src/content/new-ria-checklist.md'));
const hasPdf = existsSync(pdf);
if (hasPdf) copyFileSync(pdf, join(root, 'public/new-ria-checklist.pdf'));
else rmSync(join(root, 'public/new-ria-checklist.pdf'), { force: true });
writeFileSync(
  join(root, 'src/content/checklistMeta.ts'),
  `/* Written by scripts/sync-content.mjs. */\nexport const CHECKLIST_PDF: string | null = ${hasPdf ? "'/new-ria-checklist.pdf'" : 'null'};\n`,
);
console.log(`sync-content: checklist copied${hasPdf ? ' with PDF' : ' (no PDF)'}`);
