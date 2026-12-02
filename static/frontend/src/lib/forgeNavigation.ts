import { NavigationTarget, router } from '@forge/bridge';

export type SourceLinkKind = 'jira' | 'confluence';

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function canOpenJiraIssue(issueKey: unknown): issueKey is string {
  return nonEmpty(issueKey) && /^[A-Z][A-Z0-9_]*-\d+$/.test(issueKey.trim());
}

export function canOpenConfluencePage(pageId: unknown): pageId is string {
  return nonEmpty(pageId) && /^[A-Za-z0-9:_-]+$/.test(pageId.trim());
}

/**
 * Navigate through Forge's host router. We deliberately do not construct /browse
 * or /wiki URLs: the host owns the correct site, tenant and permission boundary.
 */
export async function openJiraIssue(issueKey: string): Promise<void> {
  if (!canOpenJiraIssue(issueKey)) throw new Error('The recorded Jira issue key is unavailable.');
  await router.open({ target: NavigationTarget.Issue, issueKey: issueKey.trim() });
}

export async function openConfluencePage(pageId: string): Promise<void> {
  if (!canOpenConfluencePage(pageId)) throw new Error('The recorded Confluence page is unavailable.');
  await router.open({ target: NavigationTarget.ContentView, contentId: pageId.trim() });
}
