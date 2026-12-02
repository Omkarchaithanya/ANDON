// Forge CLI setup: https://developer.atlassian.com/platform/forge/getting-started/.
function supportedNode(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) return false;
  const [major, minor, patch] = match.slice(1).map(Number);
  return (major === 22 && (minor > 23 || (minor === 23 && patch >= 4))) ||
    (major === 24 && (minor > 22 || (minor === 22 && patch >= 1)));
}
if (require.main === module) {
  const v = process.versions.node;
  if (!supportedNode(v)) {
    console.error(`[ANDON] Node ${v} is unsupported. Use Node 22.23.4+ in 22.x or 24.22.1+ in 24.x.`);
    process.exitCode = 1;
  } else console.log(`[ANDON] Node ${v}: supported Forge CLI LTS.`);
}
module.exports = { supportedNode };
