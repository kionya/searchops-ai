export const dbPackage = "db" as const;

export const prismaSchemaPath = "packages/db/prisma/schema.prisma" as const;

export {
  createSearchOpsPrismaClient,
  createSearchOpsPrismaClientWithPgAdapter,
  type SearchOpsPrismaClient
} from "./client.js";
export type { Prisma } from "./generated/prisma/index.js";

export {
  CredentialDecryptionError,
  decryptProviderCredential,
  encryptProviderCredential,
  parseCredentialKeyring,
  type CredentialContext,
  type CredentialKeyring,
  type CredentialKeyringEnvironment,
  type EncryptedProviderCredential
} from "./credential-crypto.js";

export {
  createPrismaProviderCredentialStore,
  deriveCanonicalProviderAccountId,
  ProviderCredentialStoreError,
  type AccountLookupStoreInput,
  type ConnectorCredentialReadinessSnapshot,
  type CreateApiKeyAccountStoreInput,
  type DeleteAccountStoreInput,
  type DeleteSiteConnectorStoreInput,
  type ProviderAccountSecretRecord,
  type ProviderCredentialStore,
  type ProviderCredentialStoreErrorCode,
  type ProviderCredentialStorePrismaPort,
  type ProviderCredentialStorePrismaTransactionPort,
  type ReplaceCredentialStoreInput,
  type SiteConnectorLookupStoreInput,
  type UpsertGoogleAccountStoreInput,
  type UpsertSiteConnectorStoreInput,
  type UpdateProviderAccountMetadataStoreInput
} from "./provider-credential-store.js";

export {
  createPrismaProviderCredentialMaintenanceStore,
  migrateLegacyProviderCredentials,
  rotateProviderCredentialEncryption,
  type CredentialMaintenanceCliOptions,
  type CredentialMaintenanceOptions,
  type CredentialMaintenanceSummary,
  type LegacyCredentialInspection,
  type LegacyProviderCredentialMigrationOptions,
  type ProviderCredentialMaintenancePrismaPort,
  type ProviderCredentialMaintenancePrismaTransactionPort,
  type ProviderCredentialMaintenanceStore,
  type ProviderCredentialMaintenanceTransaction
} from "./provider-credential-migration.js";

export {
  AEO_EXCLUDED_KEYWORD_PURPOSE,
  buildUrlRecordUpsertArgs,
  createPrismaAeoReadinessPersistenceClient,
  createPrismaComplianceFlagPersistenceClient,
  createPrismaCrawlAnalysisPersistenceClient,
  createPrismaCrawlPersistenceClient,
  filterAeoReadinessKeywords,
  markCrawlRunFailed,
  persistAeoReadinessReports,
  persistComplianceFlags,
  persistCrawlAnalysisResult,
  persistCrawlJobResult,
  type AeoReadinessKeywordRecord,
  type AeoReadinessPersistenceClient,
  type ComplianceFlagPersistenceClient,
  type CrawlAnalysisPersistenceClient,
  type CrawlPersistenceClient,
  type CrawlRunUpdateArgs,
  type MarkCrawlRunFailedOutput,
  type PersistAeoReadinessReportsInput,
  type PersistAeoReadinessReportsOutput,
  type PersistComplianceFlagsInput,
  type PersistComplianceFlagsOutput,
  type PersistCrawlAnalysisInput,
  type PersistCrawlAnalysisOutput,
  type PersistCrawlJobResultOutput,
  type SchemaRecommendationUpsertArgs,
  type SeoIssueUpsertArgs,
  type SiteFindUniqueArgs,
  type UrlRecordFindUniqueArgs,
  type WorkOrderUpsertArgs,
  type UrlRecordUpsertArgs
} from "./crawl.js";

export {
  applyProviderFeedbackForConnectorSync,
  buildConnectorSyncResultUpsertArgs,
  classifyConnectorSyncRunStatus,
  createConnectorSyncRun,
  createPrismaConnectorSyncPersistenceClient,
  getDefaultGeoProviderAccountForSync,
  getProviderAccountForConnectorSync,
  getSiteConnectorForConnectorSync,
  getSiteForConnectorSync,
  listConnectorOAuthCredentialsForSync,
  markConnectorSyncRunFailed,
  persistConnectorSyncJobResult,
  updateConnectorOAuthCredentialForSync,
  updateProviderAccountCredentialForConnectorSync,
  verifyConnectorSyncRunOwnership,
  type ConnectorOAuthCredentialUpdateArgs,
  type ConnectorOAuthCredentialFindManyArgs,
  type ConnectorOAuthCredentialForSync,
  type ConnectorSyncPersistenceClient,
  type ConnectorSyncOwnershipPort,
  type ConnectorSyncProviderAccountCredentialUpdateInput,
  type ConnectorSyncProviderAccountLookupInput,
  type ConnectorSyncProviderCredentialPort,
  type ConnectorSyncProviderFeedbackInput,
  type ConnectorSyncResultUpsertArgs,
  type ConnectorSyncRunCreateArgs,
  type ConnectorSyncRunOwnershipInput,
  type ConnectorSyncRunUpdateArgs,
  type ConnectorSyncSiteConnectorLookupInput,
  type ConnectorSyncSiteLookupInput,
  type ConnectorSyncSiteRecord,
  type GeoProviderAccountLookupInput,
  type GeoProviderAccountProvider,
  type MarkConnectorSyncRunFailedOutput,
  type PersistConnectorSyncJobResultOutput,
  type ProviderAccountForConnectorSync,
  type ProviderAccountForGeoSync
} from "./connector-sync.js";

export {
  createRichdocContractBridge,
  parseRichdocContractConfigFromEnv,
  richdocUuidFromId,
  toRichdocIssueSeverity,
  toRichdocRunStatus,
  toRichdocWorkOrderStatus,
  type CreateRichdocContractBridgeOptions,
  type RichdocContractBridge,
  type RichdocContractConfig
} from "./richdoc.js";

export {
  createPrismaSchemaRecommendationRecheckPersistenceClient,
  persistSchemaRecommendationRecheck,
  type PersistSchemaRecommendationRecheckInput,
  type PersistSchemaRecommendationRecheckOutput,
  type SchemaRecommendationRecheckFindUniqueArgs,
  type SchemaRecommendationRecheckPersistenceClient,
  type SchemaRecommendationRecheckRecord,
  type SchemaRecommendationRecheckUpdateArgs,
  type SchemaRecommendationRecheckUpdateRecord,
  type SchemaRecommendationRecheckWorkOrderRecord,
  type SchemaRecommendationWorkOrderUpdateArgs
} from "./schema-recommendation.js";

export {
  createPrismaSchemaRichResultValidationPersistenceClient,
  mergeValidationIntoEvidence,
  persistSchemaRichResultValidationJobResult,
  type PersistSchemaRichResultValidationOutput,
  type SchemaRichResultValidationPersistenceClient
} from "./schema-rich-result-validation.js";

export {
  applyWorkOrderRecheck,
  createPrismaWorkOrderRecheckPersistenceClient,
  type ApplyWorkOrderRecheckInput,
  type ApplyWorkOrderRecheckOutput,
  type WorkOrderRecheckOutcome,
  type WorkOrderRecheckPersistenceClient
} from "./work-order-recheck.js";
export {
  closeIssuesForGoneUrls,
  createPrismaIssueReconcileClient,
  issueKey,
  recheckUncrawledIssues,
  reconcileSiteIssues,
  type IssueReconcileClient,
  type ReconcileIssueRow
} from "./issue-reconcile.js";
export {
  createPrismaLegacyUrlClient,
  createPrismaSourceWorkOrderClient,
  loadLegacyUrlCandidates,
  normalizeSiteUrl,
  upsertSourceWorkOrder,
  type LegacyUrlClient,
  type SourceWorkOrderClient,
  type SourceWorkOrderDraft
} from "./legacy-urls.js";
export {
  addIgnoredIssueKey,
  createPrismaTodayBoardClient,
  loadTodayBoard,
  searchChanges,
  type GscRow,
  type TodayBoard,
  type TodayBoardCandidate,
  type TodayBoardClient
} from "./today-board.js";
export { summarizeDataFreshness, type FreshnessItem, type FreshnessTone } from "./data-freshness-summary.js";

export {
  buildGeoVisibilityReportCreateArgs,
  createPrismaGeoVisibilityPersistenceClient,
  persistGeoAnswerMonitorJobResult,
  verifyGeoVisibilitySiteOwnership,
  type GeoVisibilityOwnershipInput,
  type GeoVisibilityOwnershipPort,
  type GeoVisibilityPersistenceClient,
  type GeoVisibilityReportCreateArgs,
  type PersistGeoAnswerMonitorJobResultOutput
} from "./geo-visibility.js";

export {
  findUserMembershipByEmail,
  listOrganizationSites,
  loadSiteConnectorSyncHistory,
  loadSiteDashboardSnapshot,
  loadSiteDataFreshness,
  loadSiteGeoVisibility,
  registerOrganizationSite,
  updateOrganizationWorkOrderStatus,
  type LoadSiteDashboardSnapshotInput,
  type RegisterOrganizationSiteInput,
  type SiteConnectorSyncHistory,
  type SiteDashboardSnapshot,
  type SiteDataFreshness,
  type SiteGeoVisibility,
  type UpdateOrganizationWorkOrderStatusInput,
  type UserMembership
} from "./site-dashboard.js";

export const phaseOneSeedIds = {
  organizationId: "org_demo",
  userId: "user_demo_owner",
  siteId: "site_demo_gowoonmom",
  crawlRunId: "crawl_demo_initial"
} as const;
