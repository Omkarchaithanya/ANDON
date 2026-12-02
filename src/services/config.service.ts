/**
 * @module config.service
 * @description Centralized, validated configuration and secrets service for enterprise production use.
 *
 * Ensures no hardcoded credentials, endpoints, or entity IDs exist in code.
 * Validates required configuration at runtime and provides actionable errors.
 */

import * as repository from '../db/repository';
import { ValidationError } from '../utils/errors';
import { isNonEmptyString } from '../utils/validation';
import { z } from 'zod';

export interface AppConfiguration {
  siteRegistryPageId: string;
  defaultFollowupProjectKey: string;
  /** Empty means the native Needs Review intake is disabled. */
  needsReviewIntakeProjectKey: string;
  environment: 'production' | 'staging' | 'development';
  reviewerPolicyMode: 'owner_only' | 'configured_list';
  allowedReviewerAccountIds?: string[];
  maxTraversalDepth?: number;
}

export const CONFIG_KEYS = {
  SITE_REGISTRY_PAGE_ID: 'SITE_REGISTRY_PAGE_ID',
  DEFAULT_FOLLOWUP_PROJECT_KEY: 'DEFAULT_FOLLOWUP_PROJECT_KEY',
  NEEDS_REVIEW_INTAKE_PROJECT_KEY: 'NEEDS_REVIEW_INTAKE_PROJECT_KEY',
  ENVIRONMENT: 'ENVIRONMENT',
  REVIEWER_POLICY: 'REVIEWER_POLICY',
  MAX_TRAVERSAL_DEPTH: 'MAX_TRAVERSAL_DEPTH',
} as const;

/**
 * Validates and retrieves the full application configuration.
 * Throws a ValidationError with specific missing keys if required configuration is absent.
 */
export async function getValidatedConfig(): Promise<AppConfiguration> {
  const siteRegistryPageId = await repository.getAppConfig(CONFIG_KEYS.SITE_REGISTRY_PAGE_ID);
  const defaultFollowupProjectKey = await repository.getAppConfig(CONFIG_KEYS.DEFAULT_FOLLOWUP_PROJECT_KEY);
  const needsReviewIntakeProjectKey = await getNeedsReviewIntakeProjectKey();
  const environment = ((await repository.getAppConfig(CONFIG_KEYS.ENVIRONMENT)) || 'production') as AppConfiguration['environment'];
  const reviewerPolicyRaw = await repository.getAppConfig(CONFIG_KEYS.REVIEWER_POLICY);

  const missingConfigs: string[] = [];

  if (!isNonEmptyString(siteRegistryPageId)) {
    missingConfigs.push('SITE_REGISTRY_PAGE_ID (Confluence Site Registry Page)');
  }

  if (missingConfigs.length > 0) {
    throw new ValidationError(
      `Enterprise Configuration Incomplete: Missing required configuration setting(s): ${missingConfigs.join(', ')}. ` +
      `Please configure these in the ANDON Administration panel before proceeding.`
    );
  }

  let reviewerPolicy = { mode: 'configured_list' as const, allowed_account_ids: [] as string[] };
  if (reviewerPolicyRaw) {
    try {
      reviewerPolicy = JSON.parse(reviewerPolicyRaw);
    } catch {
      // Keep default safe policy
    }
  }

  return {
    siteRegistryPageId: siteRegistryPageId!,
    defaultFollowupProjectKey: defaultFollowupProjectKey || '',
    needsReviewIntakeProjectKey,
    environment,
    reviewerPolicyMode: reviewerPolicy.mode,
    allowedReviewerAccountIds: reviewerPolicy.allowed_account_ids,
  };
}

/**
 * Updates application configuration with runtime validation.
 */
export async function updateConfiguration(config: Partial<AppConfiguration>): Promise<void> {
  const validated = z.object({
    siteRegistryPageId: z.string().trim().regex(/^\d+$/).optional(),
    defaultFollowupProjectKey: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_]*$/).optional(),
    needsReviewIntakeProjectKey: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9_]*$/).or(z.literal('')).optional(),
    environment: z.enum(['production', 'staging', 'development']).optional(),
    reviewerPolicyMode: z.enum(['owner_only', 'configured_list']).optional(),
    allowedReviewerAccountIds: z.array(z.string().trim().min(1).max(128)).max(100).optional(),
    maxTraversalDepth: z.number().int().min(1).max(5).optional(),
  }).strict().safeParse(config);
  if (!validated.success) throw new ValidationError('Invalid configuration: ' + validated.error.issues.map(i => i.path.join('.') + ': ' + i.message).join('; '));
  config = validated.data;
  if (config.siteRegistryPageId !== undefined) {
    if (!isNonEmptyString(config.siteRegistryPageId)) {
      throw new ValidationError('siteRegistryPageId must be a valid non-empty Confluence page ID.');
    }
    await repository.setAppConfig(CONFIG_KEYS.SITE_REGISTRY_PAGE_ID, config.siteRegistryPageId.trim());
  }

  if (config.defaultFollowupProjectKey !== undefined) {
    await repository.setAppConfig(CONFIG_KEYS.DEFAULT_FOLLOWUP_PROJECT_KEY, config.defaultFollowupProjectKey.trim().toUpperCase());
  }

  if (config.needsReviewIntakeProjectKey !== undefined) {
    await repository.setAppConfig(CONFIG_KEYS.NEEDS_REVIEW_INTAKE_PROJECT_KEY, config.needsReviewIntakeProjectKey.trim().toUpperCase());
  }

  if (config.environment !== undefined) {
    if (!['production', 'staging', 'development'].includes(config.environment)) {
      throw new ValidationError('Invalid environment. Must be production, staging, or development.');
    }
    await repository.setAppConfig(CONFIG_KEYS.ENVIRONMENT, config.environment);
  }

  if (config.reviewerPolicyMode !== undefined) {
    const policy = {
      mode: config.reviewerPolicyMode,
      allowed_account_ids: config.allowedReviewerAccountIds || [],
    };
    await repository.setAppConfig(CONFIG_KEYS.REVIEWER_POLICY, JSON.stringify(policy));
  }
}

/** Opt-in only: an empty or malformed stored value disables event intake. */
export async function getNeedsReviewIntakeProjectKey(): Promise<string> {
  const value = await repository.getAppConfig(CONFIG_KEYS.NEEDS_REVIEW_INTAKE_PROJECT_KEY);
  return value && /^[A-Za-z][A-Za-z0-9_]*$/.test(value.trim()) ? value.trim().toUpperCase() : '';
}
