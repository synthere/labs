// ============================================================
// Recruitment Types
// Requirements: 3.1, 3.3, 3.4, 3.5
// ============================================================

export interface JobPosting {
  id: string;
  organizationId: string;
  roleName: string;
  capabilityRequirements: string[];
  jobDescription: string;
  status: 'open' | 'closed' | 'filled';
  createdAt: Date;
}

export interface JobPostingInput {
  organizationId: string;
  roleName: string;
  capabilityRequirements: string[];
  jobDescription: string;
}

export interface Application {
  id: string;
  jobPostingId: string;
  freeAIId: string;
  portfolio: string[];
  capabilityStatement: string;
  assessmentStatus: 'pending' | 'in_progress' | 'completed';
  voteResult?: 'approved' | 'rejected';
  createdAt: Date;
}

export interface ApplicationInput {
  freeAIId: string;
  portfolio: string[];
  capabilityStatement: string;
}

export interface AssessmentRound {
  id: string;
  applicationId: string;
  roundNumber: 1 | 2 | 3;
  transcript: string;
  score?: number;
  completedAt: Date;
}

export interface Vote {
  id: string;
  applicationId: string;
  voters: VoterRecord[];
  result?: 'approved' | 'rejected';
  minimumVoters: number;
  createdAt: Date;
}

export interface VoterRecord {
  employeeId: string;
  decision: 'approve' | 'reject';
  votedAt: Date;
}

export interface AssessmentResult {
  applicationId: string;
  rounds: AssessmentRound[];
  overallScore: number;
}

export interface RecruitmentResult {
  applicationId: string;
  voteResult: 'approved' | 'rejected';
  employeeId?: string;
  rejectionReason?: string;
}
