import {
  evaluateCoverage,
  findAlternativeCoverage,
  buildCoverageDetail,
} from '../../src/services/scope-comparison.service';
import { verifyExactQuote } from '../../src/utils/quote-verifier';
import { CoverageResult, EvidenceStatus, EvidenceType } from '../../src/models/enums';
import { DeclaredScope, EvidenceRevision } from '../../src/models/entities';

describe('Judge decision quality: coverage and quote grounding', () => {
  const multiValueLightingScope: DeclaredScope = {
    conditions: [
      { attribute_name: 'lighting_configuration', declared_value: 'high_output_led' },
      { attribute_name: 'lighting_configuration', declared_value: 'diffuse_fluorescent' },
    ],
  };

  test('classifies a value covered by an earlier member of a multi-valued scope', () => {
    const evaluation = evaluateCoverage(
      {
        attribute_name: 'lighting_configuration',
        proposed_value: 'high_output_led',
      },
      multiValueLightingScope
    );

    expect(evaluation.result).toBe(CoverageResult.COVERED);
    expect(evaluation.matched).toEqual([
      { attribute: 'lighting_configuration', value: 'high_output_led' },
    ]);
    expect(evaluation.unmatched).toHaveLength(0);
  });

  test('classifies a proposed change outside the declared set as a gap', () => {
    const evaluation = evaluateCoverage(
      {
        attribute_name: 'surface_finish',
        proposed_value: 'high gloss',
      },
      { conditions: [{ attribute_name: 'surface_finish', declared_value: 'matte_epoxy' }] }
    );
    const detail = buildCoverageDetail(evaluation);

    expect(evaluation.result).toBe(CoverageResult.GAP);
    expect(evaluation.unmatched).toEqual([
      {
        attribute: 'surface_finish',
        expected: 'high gloss',
        actual: 'matte_epoxy',
      },
    ]);
    expect(detail.explanation).toContain('does not establish coverage of the proposed');
  });

  test('fails closed as unknown when the proposed attribute is absent from evidence scope', () => {
    const evaluation = evaluateCoverage(
      {
        attribute_name: 'ambient_temperature',
        proposed_value: 'freezer_minus_20c',
      },
      { conditions: [{ attribute_name: 'surface_finish', declared_value: 'matte_epoxy' }] }
    );

    expect(evaluation.result).toBe(CoverageResult.UNKNOWN);
    expect(evaluation.missing).toEqual([{ attribute: 'ambient_temperature' }]);
    expect(evaluation.explanation).toContain('not declared in the evidence scope');
  });

  test('uses condition aliases when evaluating alternative evidence', () => {
    const alternativeEvidence: EvidenceRevision[] = [
      {
        id: 'ev-alias-equivalence-01',
        deployment_id: 'deploy-aisle-7',
        evidence_type: EvidenceType.EQUIVALENCE,
        declared_scope: {
          conditions: [
            { attribute_name: 'surface_finish', declared_value: 'matte-epoxy' },
            { attribute_name: 'surface_finish', declared_value: 'high gloss' },
          ],
        },
        status: EvidenceStatus.CURRENT,
        recorded_at: '2026-01-01T00:00:00.000Z',
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ];

    const proposed = {
      attribute_name: 'surface_finish',
      current_value: 'matte_epoxy',
      proposed_value: 'high_gloss_clear_finish',
    };
    const alternative = findAlternativeCoverage(proposed, alternativeEvidence);
    const evaluation = evaluateCoverage(
      proposed,
      { conditions: [{ attribute_name: 'surface_finish', declared_value: 'matte_epoxy' }] },
      alternativeEvidence
    );

    expect(alternative).toMatchObject({
      evidence_id: 'ev-alias-equivalence-01',
      covers_both: true,
      old_value_covered: true,
      new_value_covered: true,
    });
    expect(evaluation.result).toBe(CoverageResult.ALTERNATIVE_PATH);
    expect(evaluation.alternative_evidence_id).toBe('ev-alias-equivalence-01');
  });

  test('accepts verbatim source evidence but rejects a plausible paraphrase', () => {
    const source = 'Apply high-gloss clear finish to Aisle 7 next Saturday morning.';

    expect(verifyExactQuote(source, 'Apply high-gloss clear finish to Aisle 7 next Saturday').verified).toBe(true);
    expect(verifyExactQuote(source, 'Apply a high gloss coating to Aisle 7 next Saturday').verified).toBe(false);
  });
});
