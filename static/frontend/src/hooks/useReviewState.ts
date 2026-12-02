import { useState, useCallback } from 'react';
import { invokeWithTimeout } from './useResolver';
import { EvidenceRedline, ReviewPackage } from '../types';
import { mapReviewPackageResponse } from '../lib/reviewPackageViewModel';

export function useReviewState() {
  const [redlineData, setRedlineData] = useState<EvidenceRedline | null>(null);
  const [packageData, setPackageData] = useState<ReviewPackage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRedline = useCallback(async (changeIntentId: string) => {
    if (!changeIntentId) {
      setError('No Change Intent ID provided.');
      setRedlineData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res: any = await invokeWithTimeout('getEvidenceRedline', { changeIntentId });
      if (res && res.changeIntent) {
        setRedlineData({
          changeIntent: {
            id: res.changeIntent.id || changeIntentId,
            status: (res.changeIntent.discovery_status || 'CANDIDATE').toUpperCase(),
            label: res.changeIntent.proposed_attribute
              ? `${res.changeIntent.proposed_attribute} change`
              : 'Unknown condition change',
            deployment: res.deployment?.deployment_identifier || 'Unknown',
            deploymentId: res.deployment?.id,
            zone: res.zone?.name || 'Unknown',
            changedAttribute: res.changeIntent.proposed_attribute || 'Unknown',
            currentValue: res.conditions?.find((c: any) => c.attribute_name === res.changeIntent.proposed_attribute)?.attribute_value || 'Unknown',
            proposedValue: res.changeIntent.proposed_value || 'Unknown',
            sourceReference: res.evidence?.confluence_page_id
              ? `Confluence Page (${res.evidence.confluence_page_id})`
              : 'Unknown Record',
            effectiveDate: res.changeIntent.effective_date || null,
            confidence: 0,
            discoveredAt: res.changeIntent.created_at || '',
          },
          proposedSource: {
            text: res.changeIntent.source_quoted_text || 'No verbatim quote recorded',
            sourceRef: res.changeIntent.jira_issue_key || 'Unknown Issue',
            sourceId: res.changeIntent.jira_issue_key || null,
            version: res.changeIntent.content_fingerprint || null,
            lastChecked: res.checkedAt || null,
            isStale: res.isStale !== false,
          },
          commissionedSource: {
            text: res.evidence?.source_quoted_text || 'No baseline quote available',
            evidenceId: res.evidence?.id || undefined,
            sourceId: res.evidence?.confluence_page_id || null,
            sourceRef: res.evidence?.confluence_page_id
              ? `Confluence Page ${res.evidence.confluence_page_id}`
              : 'Unknown Commissioning Document',
            version: res.evidence?.confluence_page_version || null,
            lastChecked: res.checkedAt || null,
            isStale: res.isStale !== false,
          },
          graphContext: {
            path: res.graphContext?.path || [],
            ownerName: res.graphContext?.ownerAccountId || 'Unknown Owner',
            ownerEmail: res.graphContext?.ownerAccountId || '',
            verifiedRootToBaseline: res.graphContext?.verifiedRootToBaseline === true,
            registryLabel: res.graphContext?.registryLabel,
          },
          recordedDueDate: res.recordedDueDate || null,
        });
      } else {
        setRedlineData(null);
        setError('No redline evidence returned for this candidate.');
      }
    } catch (err: any) {
      setRedlineData(null);
      setError(err?.message || 'Failed to load redline data from platform.');
    } finally {
      setLoading(false);
    }
  }, []);

  const confirmCandidate = useCallback(
    async (
      changeIntentId: string,
      deploymentId: string,
      attribute: string,
      value: string
    ): Promise<string> => {
      setLoading(true);
      setError(null);
      try {
        const res: any = await invokeWithTimeout('confirmRelationship', {
          changeIntentId,
          deploymentId,
          confirmedAttribute: attribute,
          confirmedValue: value,
        });
        const reviewDecisionId =
          res?.reviewDecisionId || res?.id || res?.data?.id || res?.data?.reviewDecisionId;
        if (!reviewDecisionId) {
          throw new Error(res?.reason || 'Platform did not return a valid Review Decision ID upon confirmation.');
        }
        return reviewDecisionId;
      } catch (err: any) {
        setError(err?.message || 'Failed to confirm relationship.');
        throw err;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const dismissCandidate = useCallback(async (changeIntentId: string, reason: string) => {
    setLoading(true);
    setError(null);
    try {
      await invokeWithTimeout('dismissRelationship', { changeIntentId, reason });
    } catch (err: any) {
      setError(err?.message || 'Failed to dismiss relationship.');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReviewPackage = useCallback(async (reviewDecisionId: string) => {
    if (!reviewDecisionId) {
      setError('No Review Decision ID provided.');
      setPackageData(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res: any = await invokeWithTimeout('getReviewPackage', { reviewDecisionId });
      if (res && res.reviewDecision) {
        setPackageData(mapReviewPackageResponse(res, reviewDecisionId));
      } else {
        setPackageData(null);
        setError('No review package data returned.');
      }
    } catch (err: any) {
      setPackageData(null);
      setError(err?.message || 'Failed to load review package.');
    } finally {
      setLoading(false);
    }
  }, []);

  const approveFollowup = useCallback(
    async (
      reviewDecisionId: string,
      projectKey: string,
      summary: string,
      description: string
    ) => {
      setLoading(true);
      setError(null);
      try {
        return await invokeWithTimeout('approveFollowup', {
          reviewDecisionId,
          targetProjectKey: projectKey,
          summary,
          description,
        });
      } catch (err: any) {
        setError(err?.message || 'Failed to approve follow-up task.');
        throw err;
      } finally {
        setLoading(false);
      }
      },
      []
  );

  const checkFollowupOutcome = useCallback(async (reviewDecisionId: string) => {
    if (!reviewDecisionId) throw new Error('No Review Decision ID provided.');
    setLoading(true);
    setError(null);
    try {
      return await invokeWithTimeout('checkFollowupOutcome', { reviewDecisionId });
    } catch (err: any) {
      setError(err?.message || 'Failed to check the follow-up outcome.');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    redlineData,
    packageData,
    loading,
    error,
    loadRedline,
    confirmCandidate,
    dismissCandidate,
    loadReviewPackage,
    approveFollowup,
    checkFollowupOutcome,
  };
}
