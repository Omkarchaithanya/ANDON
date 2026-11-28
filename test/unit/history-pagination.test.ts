import { REVIEW_DECISIONS_QUERIES } from '../../src/db/queries';

describe('review decision history pagination SQL', () => {
  it('inlines a validated integer offset because Forge SQL rejects bound LIMIT/OFFSET parameters', () => {
    const sql = REVIEW_DECISIONS_QUERIES.findAllPage(20);
    expect(sql).toBe('SELECT * FROM review_decisions ORDER BY created_at DESC, id DESC LIMIT 21 OFFSET 20');
    expect(sql).not.toContain('?');
  });

  it.each([-1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])('rejects unsafe offset %p', (offset) => {
    expect(() => REVIEW_DECISIONS_QUERIES.findAllPage(offset as number)).toThrow('Invalid history offset.');
  });

  it('rejects non-numeric injection attempts', () => {
    expect(() => REVIEW_DECISIONS_QUERIES.findAllPage('0; DROP TABLE review_decisions' as unknown as number)).toThrow();
  });
});
