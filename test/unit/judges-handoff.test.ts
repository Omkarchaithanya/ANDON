import { assertSnapshotMatches } from '../../src/services/review-integrity.service';
import { ValidationError } from '../../src/utils/errors';
import { SourceType } from '../../src/models/enums';
import { SourceVersionSnapshot } from '../../src/models/entities';

const current: SourceVersionSnapshot = {
  sources: [
    { source_type: SourceType.JIRA_ISSUE, source_id: 'OPS-1', version: 'jira-fingerprint', checked_at: '2026-11-21T00:00:00Z' },
    { source_type: SourceType.CONFLUENCE_PAGE, source_id: '200', version: '3', checked_at: '2026-11-21T00:00:00Z' },
    { source_type: SourceType.CONFLUENCE_PAGE, source_id: '300', version: '7', checked_at: '2026-11-21T00:00:00Z' },
  ],
  membership: { root_page_id: '300', target_page_id: '200', relationship: 'direct_linked_confluence_page', checked_at: '2026-11-21T00:00:00Z' },
};

function reviewWith(snapshot: unknown): any {
  return { source_versions_at_review: snapshot };
}

describe('review-to-follow-up handoff evidence binding', () => {
  it('accepts the exact source set captured at review time', () => {
    expect(() => assertSnapshotMatches(reviewWith(current), current)).not.toThrow();
    expect(() => assertSnapshotMatches(reviewWith(JSON.stringify(current)), current)).not.toThrow();
  });

  it('rejects an old snapshot that appends an unrelated stale source', () => {
    const staleExtraSource = {
      source_type: SourceType.CONFLUENCE_PAGE,
      source_id: 'old-baseline-201',
      version: '1',
      checked_at: '2026-10-01T00:00:00Z',
    };
    const snapshot = { sources: [...current.sources, staleExtraSource] };

    expect(() => assertSnapshotMatches(reviewWith(snapshot), current)).toThrow(ValidationError);
    expect(() => assertSnapshotMatches(reviewWith(snapshot), current)).toThrow('Create a new review');
  });

  it('rejects duplicate source identities instead of treating them as equivalent evidence', () => {
    const duplicate = { sources: [current.sources[0], current.sources[0]] };

    expect(() => assertSnapshotMatches(reviewWith(duplicate), current)).toThrow(ValidationError);
  });

  it('rejects a legacy snapshot without registry membership evidence', () => {
    const legacy = { sources: current.sources };
    expect(() => assertSnapshotMatches(reviewWith(legacy), current)).toThrow('Create a new review');
  });

  it('turns corrupted persisted JSON into a typed review-refresh error', () => {
    expect(() => assertSnapshotMatches(reviewWith('{not-json'), current)).toThrow(ValidationError);
    expect(() => assertSnapshotMatches(reviewWith('{not-json'), current)).toThrow('Create a new review');
  });
});
