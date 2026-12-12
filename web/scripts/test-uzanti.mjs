// Birim testleri için: tsc çıktısındaki göreli içe aktarmalara .js ekler (Node ESM uzantısız yolu çözmez).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const gez = (d) => readdirSync(d).flatMap((a) => (statSync(join(d, a)).isDirectory() ? gez(join(d, a)) : [join(d, a)]));
for (const f of gez('.test').filter((f) => f.endsWith('.js'))) {
  const t = readFileSync(f, 'utf8');
  const y = t.replace(/(from\s+['"])(\.\.?\/[^'"]+?)(?<!\.js)(['"])/g, '$1$2.js$3');
  if (y !== t) writeFileSync(f, y);
}
