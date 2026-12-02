import { handleEvaluateCoverage } from '../../src/resolvers/comparison.resolver';
import * as repository from '../../src/db/repository';
import * as auth from '../../src/services/authorization.service';
import * as access from '../../src/services/access.service';
import * as confluence from '../../src/services/confluence.service';
import { AuthorizationError } from '../../src/utils/errors';
import { reviewFixture } from '../fixtures/review-workflow';

jest.mock('../../src/db/repository');
jest.mock('../../src/services/authorization.service');
jest.mock('../../src/services/access.service');
jest.mock('../../src/services/confluence.service');

describe('evaluateCoverage resolver: bounded What If read', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    const fixture = reviewFixture();
    (auth.getCurrentUser as jest.Mock).mockResolvedValue({ accountId: 'reviewer' });
    (access.requireDeployment as jest.Mock).mockResolvedValue(fixture.deployment);
    (access.selectCurrentEvidence as jest.Mock).mockReturnValue(fixture.evidence);
    (access.requireEvidence as jest.Mock).mockResolvedValue(undefined);
    (repository.getEvidenceRevisionsByDeploymentId as jest.Mock).mockResolvedValue([fixture.evidence]);
    (confluence.getPageWithVersion as jest.Mock).mockResolvedValue({ version: 3, content: 'matte epoxy' });
  });

  it('returns covered and gap outcomes through the actual resolver', async () => {
    const covered: any = await handleEvaluateCoverage({
      deploymentId: 'dep',
      proposedAttribute: 'surface_finish',
      proposedValue: 'matte_epoxy',
      expectedEvidenceId: 'ev',
      expectedPageRevision: 3,
    }, {});
    const gap: any = await handleEvaluateCoverage({
      deploymentId: 'dep',
      proposedAttribute: 'surface_finish',
      proposedValue: 'high_gloss_clear_finish',
      expectedEvidenceId: 'ev',
      expectedPageRevision: 3,
    }, {});

    expect(covered.evaluation.result).toBe('covered');
    expect(covered.evaluation.explanation).toContain('matches declared scope');
    expect(gap.evaluation.result).toBe('gap');
    expect(gap.evaluation.explanation).toContain('does not establish coverage');
  });

  it('denies the read before fetching or comparing a restricted baseline', async () => {
    (access.requireEvidence as jest.Mock).mockRejectedValue(new AuthorizationError('permission denied'));

    await expect(handleEvaluateCoverage({
      deploymentId: 'dep',
      proposedAttribute: 'surface_finish',
      proposedValue: 'matte_epoxy',
    }, {})).rejects.toThrow('permission denied');
    expect(confluence.getPageWithVersion).not.toHaveBeenCalled();
  });

  it('rejects a replaced evidence revision instead of comparing another baseline', async () => {
    const replacement = { ...reviewFixture().evidence, id: 'replacement' };
    (access.selectCurrentEvidence as jest.Mock).mockReturnValue(replacement);

    await expect(handleEvaluateCoverage({
      deploymentId: 'dep',
      proposedAttribute: 'surface_finish',
      proposedValue: 'matte_epoxy',
      expectedEvidenceId: 'ev',
      expectedPageRevision: 3,
    }, {})).rejects.toThrow('Baseline changed');
    expect(confluence.getPageWithVersion).not.toHaveBeenCalled();
  });

  it('rejects a changed registered page revision before evaluation', async () => {
    const changed = { ...reviewFixture().evidence, confluence_page_version: 4 };
    (access.selectCurrentEvidence as jest.Mock).mockReturnValue(changed);

    await expect(handleEvaluateCoverage({
      deploymentId: 'dep',
      proposedAttribute: 'surface_finish',
      proposedValue: 'matte_epoxy',
      expectedEvidenceId: 'ev',
      expectedPageRevision: 3,
    }, {})).rejects.toThrow('page revision changed');
    expect(confluence.getPageWithVersion).not.toHaveBeenCalled();
  });
});
