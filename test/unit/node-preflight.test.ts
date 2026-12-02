const { supportedNode } = require('../../scripts/check-node.js');
describe('Judge workstation preflight', () => {
  it.each(['22.23.4','22.24.0','24.22.1','24.23.0'])('accepts supported LTS %s', (v) => expect(supportedNode(v)).toBe(true));
  it.each(['22.23.3','23.9.0','24.22.0','25.0.0','24.23.0-rc.1','bogus'])('rejects unsupported version %s', (v) => expect(supportedNode(v)).toBe(false));
});
