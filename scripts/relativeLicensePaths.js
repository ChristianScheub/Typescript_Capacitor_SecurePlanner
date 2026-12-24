// license-checker writes absolute paths of the build machine into licenses.json.
// The file is committed, so make them relative to the project root.
import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';

const file = 'src/modules/legal/usedLibs/licenses.json';
const licenses = JSON.parse(readFileSync(file, 'utf8'));

// path, licenseFile, noticeFile and whatever else points into the project
for (const entry of Object.values(licenses)) {
  for (const [key, value] of Object.entries(entry)) {
    if (typeof value === 'string' && value.startsWith(process.cwd())) {
      entry[key] = relative(process.cwd(), value) || '.';
    }
  }
}

writeFileSync(file, `${JSON.stringify(licenses, null, 2)}\n`);
