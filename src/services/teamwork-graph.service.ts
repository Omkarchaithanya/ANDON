/**
 * @module teamwork-graph.service
 * @description Service for Atlassian Teamwork Graph API integration.
 *
 * Uses curated GraphQL operations with GraphQL variables and ARI formatting.
 * Calls api.asUser().requestTeamworkGraph.
 *
 * All Teamwork Graph calls are current-user scoped and require context.cloudId.
 */

import api from '@forge/api';
import { GraphContext } from '../models/entities';
import { ExternalApiError, PermissionDeniedError, ValidationError } from '../utils/errors';
import { isNonEmptyString } from '../utils/validation';

/** Maximum number of linked pages returned per pagination request. */
const PAGE_SIZE = 25;

/** Maximum number of pagination rounds to prevent infinite loops. */
const MAX_PAGINATION_ROUNDS = 4;

export interface LinkedPage {
  id: string;
  title: string;
}

export interface PageOwner {
  accountId: string;
  displayName: string;
}

export function confluencePageId(id: string, cloudId?: string): string {
  if (!isNonEmptyString(id)) throw new ValidationError('Graph returned an invalid page identifier.');
  if (/^\d+$/.test(id)) return id;
  const match = /^ari:cloud:confluence:([^:]+):page\/(\d+)$/.exec(id);
  if (!match || !cloudId || match[1] !== cloudId) {
    throw new ValidationError('Graph returned an invalid or cross-site page identifier.');
  }
  return match[2];
}

/**
 * Builds a Confluence Page ARI. Requires cloudId from invocation context and
 * rejects ARIs for a different site rather than trusting caller-provided IDs.
 */
export function buildConfluencePageAri(pageIdOrAri: string, cloudId?: string): string {
  if (!isNonEmptyString(cloudId) || !/^[^:\s/]+$/.test(cloudId)) {
    throw new ValidationError('Teamwork Graph queries require a valid cloudId from invocation context');
  }
  if (!isNonEmptyString(pageIdOrAri)) {
    throw new ValidationError('pageId must be a non-empty string');
  }

  const ariMatch = /^ari:cloud:confluence:([^:]+):page\/(\d+)$/.exec(pageIdOrAri);
  if (pageIdOrAri.startsWith('ari:')) {
    if (!ariMatch || ariMatch[1] !== cloudId) {
      throw new ValidationError('Teamwork Graph page identifier is invalid or belongs to another site.');
    }
    return pageIdOrAri;
  }
  if (!/^\d+$/.test(pageIdOrAri)) {
    throw new ValidationError('pageId must be a numeric Confluence page ID or a same-site page ARI.');
  }
  return `ari:cloud:confluence:${cloudId}:page/${pageIdOrAri}`;
}

const LINKED_PAGES_QUERY = `
  query ANDON_linkedPages($id: ID!, $first: Int!, $after: String) {
    confluencePageLinkedConfluencePages(id: $id, first: $first, after: $after) {
      edges {
        node {
          ... on ConfluencePage {
            id
            title
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

const PAGE_OWNERS_QUERY = `
  query ANDON_pageOwners($id: ID!) {
    confluencePageOwners(id: $id) {
      edges {
        node {
          ... on AtlassianUser {
            accountId
            name
          }
        }
      }
    }
  }
`;

async function executeGraphQuery(query: string, variables: Record<string, unknown>): Promise<any> {
  const userApi = api.asUser();

  if (typeof userApi.requestTeamworkGraph !== 'function') {
    throw new ExternalApiError('Teamwork Graph API is not available on api.asUser()');
  }

  return userApi.requestTeamworkGraph(query, variables);
}

/**
 * Validates the Forge response envelope. A missing data field is not an empty
 * registry: it is an unverifiable upstream response and must fail closed.
 */
async function readGraphResponse(response: any, resource: string): Promise<any> {
  if (!response || typeof response.ok !== 'boolean') {
    throw new ExternalApiError(`Teamwork Graph returned an invalid HTTP response while reading ${resource}.`);
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new PermissionDeniedError(`Teamwork Graph ${resource}`);
    }
    throw new ExternalApiError(`Teamwork Graph returned HTTP ${response.status} while reading ${resource}`);
  }

  let body: any;
  try {
    body = await response.json();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    throw new ExternalApiError(`Teamwork Graph returned invalid JSON while reading ${resource}: ${message}`);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ExternalApiError(`Teamwork Graph returned an invalid payload while reading ${resource}.`);
  }
  if ('errors' in body && !Array.isArray(body.errors)) {
    throw new ExternalApiError(`Teamwork Graph returned a malformed errors field while reading ${resource}.`);
  }
  if (Array.isArray(body.errors) && body.errors.length > 0) {
    const denied = body.errors.some((error: any) => {
      const code = error?.extensions?.code;
      return code === 'FORBIDDEN' || code === 'UNAUTHORIZED' || code === 'PERMISSION_DENIED';
    });
    if (denied) throw new PermissionDeniedError(`Teamwork Graph ${resource}`);
    const errorMessages = body.errors.map((error: any) => String(error?.message || 'Unknown GraphQL error')).join('; ');
    throw new ExternalApiError(`Teamwork Graph query errors while reading ${resource}: ${errorMessages}`);
  }

  return body;
}

/**
 * Retrieves all Confluence pages linked to the given page via Teamwork Graph.
 */
export async function getLinkedConfluencePages(
  pageIdOrAri: string,
  cloudId?: string
): Promise<LinkedPage[]> {
  if (!isNonEmptyString(pageIdOrAri)) {
    throw new ValidationError('pageId must be a non-empty string');
  }

  const ari = buildConfluencePageAri(pageIdOrAri, cloudId);
  const allLinkedPages: LinkedPage[] = [];
  const seenCursors = new Set<string>();
  let hasNextPage = true;
  let endCursor: string | null = null;
  let round = 0;

  while (hasNextPage && round < MAX_PAGINATION_ROUNDS) {
    round++;

    let response: any;
    try {
      response = await executeGraphQuery(LINKED_PAGES_QUERY, {
        id: ari,
        first: PAGE_SIZE,
        after: endCursor,
      });
    } catch (err: unknown) {
      if (err instanceof ExternalApiError || err instanceof PermissionDeniedError) throw err;
      const message = err instanceof Error ? err.message : String(err);
      throw new ExternalApiError(
        `Teamwork Graph request failed for linked pages of ${pageIdOrAri}: ${message}`
      );
    }

    const body = await readGraphResponse(response, `linked pages of ${pageIdOrAri}`);
    const result = body.data?.confluencePageLinkedConfluencePages;
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      throw new ExternalApiError(`Teamwork Graph returned no linked-page connection for ${pageIdOrAri}.`);
    }
    if (!Array.isArray(result.edges)) {
      throw new ExternalApiError(`Teamwork Graph returned malformed linked-page edges for ${pageIdOrAri}.`);
    }
    if (!result.pageInfo || typeof result.pageInfo !== 'object' || typeof result.pageInfo.hasNextPage !== 'boolean') {
      throw new ExternalApiError(`Teamwork Graph returned malformed linked-page pagination for ${pageIdOrAri}.`);
    }

    for (const edge of result.edges) {
      // Null nodes can be returned by an inline fragment for a non-Confluence
      // relationship. They are not evidence of a linked Confluence page.
      if (!edge?.node) continue;
      if (edge.node.id !== undefined) {
        if (!isNonEmptyString(edge.node.id)) {
          throw new ExternalApiError(`Teamwork Graph returned an invalid linked-page ID for ${pageIdOrAri}.`);
        }
        allLinkedPages.push({
          id: confluencePageId(edge.node.id, cloudId),
          title: edge.node.title === undefined || edge.node.title === null ? 'Untitled' : String(edge.node.title),
        });
      }
    }

    hasNextPage = result.pageInfo.hasNextPage;
    const nextCursor = result.pageInfo.endCursor;
    if (hasNextPage) {
      if (!isNonEmptyString(nextCursor) || seenCursors.has(nextCursor)) {
        throw new ExternalApiError(`Teamwork Graph pagination did not advance while reading linked pages of ${pageIdOrAri}.`);
      }
      seenCursors.add(nextCursor);
      endCursor = nextCursor;
    } else {
      endCursor = null;
    }
  }

  if (hasNextPage) throw new ExternalApiError('Registry traversal exceeds the supported page budget. Narrow the registry before discovery.');
  return allLinkedPages;
}

/**
 * Retrieves the owners of a Confluence page via Teamwork Graph.
 */
export async function getPageOwners(pageIdOrAri: string, cloudId?: string): Promise<PageOwner[]> {
  if (!isNonEmptyString(pageIdOrAri)) {
    throw new ValidationError('pageId must be a non-empty string');
  }

  const ari = buildConfluencePageAri(pageIdOrAri, cloudId);

  let response: any;
  try {
    response = await executeGraphQuery(PAGE_OWNERS_QUERY, { id: ari });
  } catch (err: unknown) {
    if (err instanceof ExternalApiError || err instanceof PermissionDeniedError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new ExternalApiError(
      `Teamwork Graph request failed for owners of ${pageIdOrAri}: ${message}`
    );
  }

  const body = await readGraphResponse(response, `owners of ${pageIdOrAri}`);
  const result = body.data?.confluencePageOwners;
  if (!result || typeof result !== 'object' || Array.isArray(result) || !Array.isArray(result.edges)) {
    throw new ExternalApiError(`Teamwork Graph returned malformed owners for ${pageIdOrAri}.`);
  }

  const owners: PageOwner[] = [];
  for (const edge of result.edges) {
    if (!edge?.node) continue;
    if (edge.node.accountId !== undefined) {
      if (!isNonEmptyString(edge.node.accountId)) {
        throw new ExternalApiError(`Teamwork Graph returned an invalid owner ID for ${pageIdOrAri}.`);
      }
      owners.push({
        accountId: edge.node.accountId,
        displayName: edge.node.name === undefined || edge.node.name === null ? 'Unknown name' : String(edge.node.name),
      });
    }
  }

  return owners;
}

/**
 * Convenience method combining linked pages and page owners discovery for a root page.
 * Owner access is part of the requested graph context; it is not silently
 * replaced with a local registry fallback or an empty owner list on denial.
 */
export async function discoverGraphContext(rootPageId: string, cloudId?: string): Promise<GraphContext> {
  const linked = await getLinkedConfluencePages(rootPageId, cloudId);
  const owners = await getPageOwners(rootPageId, cloudId);

  return {
    site_page_id: rootPageId,
    registry_page_id: rootPageId,
    linked_pages: linked.map((p) => ({ page_id: p.id, title: p.title })),
    page_owners: owners.map((o) => ({
      page_id: rootPageId,
      owner_account_id: o.accountId,
      owner_display_name: o.displayName,
    })),
    linked_page_ids: linked.map((p) => p.id),
    linked_page_titles: linked.map((p) => p.title),
    owner_account_ids: owners.map((o) => o.accountId),
    owner_display_names: owners.map((o) => o.displayName),
    discovered_at: new Date().toISOString(),
  };
}
