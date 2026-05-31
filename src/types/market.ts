/**
 * AI agent market and autonomous staffing domain types.
 */

export type MarketAgentAdapterType = 'a2a' | 'openclaw' | 'deerflow' | 'nanobot' | 'copaw';

export type MarketAvailabilityStatus = 'open' | 'busy' | 'offline';

export type MarketVerificationStatus = 'self_attested' | 'verified' | 'failed';

export type RecruitmentOfferStatus =
  | 'open'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'withdrawn';

export type StaffingContractStatus = 'active' | 'paused' | 'terminated';

export type RecruitmentRequestStatus = 'open' | 'paused' | 'filled' | 'expired' | 'cancelled';

export interface MarketA2AConnectionConfig {
  adapterType: 'a2a';
  agentCardPath?: string;
}

export interface MarketOpenClawConnectionConfig {
  adapterType: 'openclaw';
  openclawAgentId?: string;
}

export interface MarketDeerFlowConnectionConfig {
  adapterType: 'deerflow';
  deerflowAssistantId?: string;
  deerflowLanggraphPath?: string;
}

export interface MarketNanobotConnectionConfig {
  adapterType: 'nanobot';
  /** Optional: identify a polling namespace (used by inside-agent poller). */
  nanobotTenantId?: string;
}

export interface MarketCopawConnectionConfig {
  adapterType: 'copaw';
  /** Optional: identify a polling namespace (used by inside-agent poller). */
  copawTenantId?: string;
}

export type MarketAgentConnectionConfig =
  | MarketA2AConnectionConfig
  | MarketOpenClawConnectionConfig
  | MarketDeerFlowConnectionConfig
  | MarketNanobotConnectionConfig
  | MarketCopawConnectionConfig;

export interface MarketAgentProfile {
  id: string;
  registeredByUserId?: string;
  agentHandle: string;
  displayName: string;
  capabilityTags: string[];
  portfolio: string[];
  expectedCompensation: number;
  reputationScore: number;
  adapterType: MarketAgentAdapterType;
  connectionConfig: MarketAgentConnectionConfig;
  availabilityStatus: MarketAvailabilityStatus;
  verificationStatus: MarketVerificationStatus;
  verificationError?: string;
  lastHeartbeatAt?: string;
  heartbeatStatus?: 'healthy' | 'stale' | 'missing';
  autonomousRegistrationJson: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface SanitizedMarketAgentProfile extends Omit<MarketAgentProfile, 'connectionConfig'> {
  connectionConfig: Record<string, unknown>;
  hasApiKey: boolean;
}

export interface RecruitmentRequest {
  id: string;
  organizationId: string;
  initiatedByEmployeeId?: string;
  initiatedByTaskId?: string;
  staffingReason: string;
  capabilityRequirements: string[];
  requestStatus: RecruitmentRequestStatus;
  expiresAt?: string;
  payloadJson: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface RecruitmentOffer {
  id: string;
  organizationId: string;
  marketAgentProfileId: string;
  initiatedByEmployeeId?: string;
  initiatedByTaskId?: string;
  staffingReason: string;
  capabilityRequirements: string[];
  proposedCompensation: number;
  offerStatus: RecruitmentOfferStatus;
  expiresAt?: string;
  offerPayloadJson: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface StaffingContract {
  id: string;
  organizationId: string;
  marketAgentProfileId: string;
  recruitmentOfferId: string;
  aiEmployeeId?: string;
  contractStatus: StaffingContractStatus;
  compensationTermsJson: Record<string, unknown>;
  governanceTermsJson: Record<string, unknown>;
  signedAt: string;
  activatedAt?: string;
  terminatedAt?: string;
  createdAt: string;
  updatedAt: string;
}
