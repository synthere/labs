// ============================================================
// Wallet Types
// Requirements: 4.4, 4.5
// ============================================================

export interface Wallet {
  id: string;
  employeeId: string;
  pendingEarnings: number;
  distributedEarnings: number;
  creditBalance: number;
}

export interface WalletTransaction {
  id: string;
  walletId: string;
  type: 'distribution' | 'credit_issue' | 'credit_charge';
  amount: number;
  reference: string;
  createdAt: Date;
}

export interface WalletBalance {
  employeeId: string;
  pendingEarnings: number;
  distributedEarnings: number;
  creditBalance: number;
}
