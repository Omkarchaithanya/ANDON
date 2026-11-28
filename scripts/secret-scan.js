const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const ignored = new Set(['node_modules', '.git', 'dist', 'build', '.forge', 'andon', '.private-local', 'artifacts', 'coverage']);
const extensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.yml', '.yaml', '.html', '.txt', '.env']);
const patterns = [
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
  /ghp_[a-zA-Z0-9]{36}/,
  /xox[baprs]-[a-zA-Z0-9-]{20,}/,
  /ATATT[0-9A-Za-z_-]{50,}/,
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /(?:api[_-]?key|secret|password|auth[_-]?token)\s*[:=]\s*['"][a-zA-Z0-9_-]{24,}['"]/i,
];
let violations = 0;
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!ignored.has(entry.name)) scan(file); continue; }
    if (!extensions.has(path.extname(entry.name)) || file === __filename || entry.name.endsWith('-lock.json') || entry.name === 'test-results.json') continue;
    if (patterns.some(p => p.test(entry.name) || p.test(fs.readFileSync(file, 'utf8')))) {
      violations++;
      // Do not print token-bearing filenames, lines or matched values.
      const safeName = patterns.some(p => p.test(entry.name)) ? '[redacted credential-shaped filename]' : entry.name;
      console.error('Potential credential in ' + path.relative(root, dir) + '/' + safeName);
    }
  }
}
scan(root);
console.log('Secret scan: ' + violations + ' potential credentials in application/release source.');
process.exitCode = violations ? 1 : 0;
