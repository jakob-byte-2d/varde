// Gir filene et nytt versjonsmerke, så nettleserne ikke henger igjen på gammel kode.
import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const v = createHash('sha256').update(readFileSync('app.js')).update(readFileSync('fysikk.js')).update(readFileSync('stil.css')).digest('hex').slice(0, 8);
writeFileSync('index.html', readFileSync('index.html', 'utf8').replace(/\?v=\w+/g, '?v=' + v));
