import api, { route } from '@forge/api';
import * as auth from './authorization.service';
import * as repository from '../db/repository';
import { SourceType } from '../models/enums';
import { AuthorizationError, NotFoundError, ValidationError } from '../utils/errors';
import { ChangeIntent, Deployment, EvidenceRevision } from '../models/entities';

export async function isAdministrator(): Promise<boolean> {
  try {
    const response = await api.asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`);
    if (!response.ok) return false;
    const body = await response.json() as { permissions?: { ADMINISTER?: { havePermission?: boolean } } };
    return body.permissions?.ADMINISTER?.havePermission === true;
  } catch { return false; }
}

export async function requireAdministrator() {
  const user = await auth.getCurrentUser();
  if (!(await isAdministrator())) throw new AuthorizationError('Jira administrator permission is required.');
  return user;
}

export async function requireSource(accountId: string, type: SourceType, id?: string | null): Promise<void> {
  if (!id || !(await auth.canAccessSource(accountId, type, id))) {
    throw new AuthorizationError('The source is unavailable or you do not have permission to access it.');
  }
}

export async function requireIntent(id: string, accountId: string): Promise<ChangeIntent> {
  const intent = await repository.getChangeIntentById(id);
  if (!intent) throw new NotFoundError('ChangeIntent', id);
  await requireSource(accountId, SourceType.JIRA_ISSUE, intent.jira_issue_id);
  if (intent.site_id) {
    const site = await repository.getSiteById(intent.site_id);
    await requireSource(accountId, SourceType.CONFLUENCE_PAGE, site?.confluence_page_id);
  }
  return intent;
}

export async function requireDeployment(id: string, accountId: string): Promise<Deployment> {
  const deployment = await repository.getDeploymentById(id);
  if (!deployment) throw new NotFoundError('Deployment', id);
  await requireSource(accountId, SourceType.CONFLUENCE_PAGE, deployment.confluence_page_id);
  return deployment;
}

export async function requireEvidence(evidence: EvidenceRevision, accountId: string): Promise<void> {
  await requireSource(accountId, SourceType.CONFLUENCE_PAGE, evidence.confluence_page_id);
}

export function selectCurrentEvidence(evidence: EvidenceRevision[]): EvidenceRevision {
  const current = evidence.filter(e => e.status === 'current');
  if (current.length !== 1) throw new ValidationError('Exactly one current baseline is required. Ask an administrator to publish a baseline.');
  return current[0];
}

export async function resolveIntentDeployment(intent: ChangeIntent): Promise<Deployment> {
  if (!intent.zone_id || !intent.deployment_id || !intent.baseline_evidence_id) throw new ValidationError('Candidate has no version-bound deployment. Run discovery again.');
  const deployments = (await repository.getDeploymentsByZoneId(intent.zone_id)).filter(d => d.status === 'active');
  if (deployments.length !== 1 || deployments[0].id !== intent.deployment_id) throw new ValidationError('Deployment mapping changed or is ambiguous. Run discovery again.');
  return deployments[0];
}
