/**
 * Funding model interfaces and types for the crowdfunding platform
 */

export type PaymentStatus = 'pending' | 'completed' | 'failed';

export interface Funding {
  id: string;
  projectId: string;
  funderId: string;
  amount: number;
  paymentStatus: PaymentStatus;
  transactionId?: string | undefined;
  createdAt: Date;
}

export interface FundingDatabase {
  id: string;
  project_id: string;
  funder_id: string;
  amount: number;
  payment_status: PaymentStatus;
  transaction_id?: string | undefined;
  created_at: string;
}

export interface CreateFundingRequest {
  projectId: string;
  amount: number;
  paymentMethod?: string; // For mock payment system
}

export interface FundingWithProject extends Funding {
  project: {
    id: string;
    title: string;
    imageUrls: string[];
    status: string;
    goalAmount: number;
    currentFunding: number;
  };
}

export interface FundingWithFunder extends Funding {
  funder: {
    id: string;
    fullName?: string;
    avatarUrl?: string;
  };
}

export interface FundingStats {
  totalAmount: number;
  totalTransactions: number;
  successfulTransactions: number;
  failedTransactions: number;
  pendingTransactions: number;
  averageAmount: number;
}

export interface FunderContributionSummary {
  totalContributed: number;
  totalProjects: number;
  contributions: FundingWithProject[];
}

export interface ProjectFundingSummary {
  totalRaised: number;
  totalBackers: number;
  contributions: FundingWithFunder[];
  fundingHistory: {
    date: string;
    amount: number;
    cumulativeAmount: number;
  }[];
}

export interface FundingListQuery {
  page?: number;
  limit?: number;
  projectId?: string;
  funderId?: string;
  status?: PaymentStatus;
  minAmount?: number;
  maxAmount?: number;
  sortBy?: 'created_at' | 'amount';
  sortOrder?: 'asc' | 'desc';
}

export interface FundingListResponse {
  funding: Funding[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Utility functions for Funding model
 */
export class FundingModel {
  /**
   * Convert database funding to Funding interface
   */
  static fromDatabase(dbFunding: FundingDatabase): Funding {
    return {
      id: dbFunding.id,
      projectId: dbFunding.project_id,
      funderId: dbFunding.funder_id,
      amount: Number(dbFunding.amount),
      paymentStatus: dbFunding.payment_status,
      transactionId: dbFunding.transaction_id,
      createdAt: new Date(dbFunding.created_at),
    };
  }

  /**
   * Convert Funding interface to database format
   */
  static toDatabase(funding: Partial<Funding>): Partial<FundingDatabase> {
    const dbFunding: Partial<FundingDatabase> = {};

    if (funding.id) dbFunding.id = funding.id;
    if (funding.projectId) dbFunding.project_id = funding.projectId;
    if (funding.funderId) dbFunding.funder_id = funding.funderId;
    if (funding.amount !== undefined) dbFunding.amount = funding.amount;
    if (funding.paymentStatus) dbFunding.payment_status = funding.paymentStatus;
    if (funding.transactionId) dbFunding.transaction_id = funding.transactionId;

    return dbFunding;
  }

  /**
   * Validate payment status
   */
  static isValidPaymentStatus(status: string): status is PaymentStatus {
    return ['pending', 'completed', 'failed'].includes(status);
  }

  /**
   * Check if funding is completed
   */
  static isCompleted(funding: Funding): boolean {
    return funding.paymentStatus === 'completed';
  }

  /**
   * Check if funding is pending
   */
  static isPending(funding: Funding): boolean {
    return funding.paymentStatus === 'pending';
  }

  /**
   * Check if funding has failed
   */
  static hasFailed(funding: Funding): boolean {
    return funding.paymentStatus === 'failed';
  }

  /**
   * Validate create funding request
   */
  static validateCreateRequest(request: CreateFundingRequest): string[] {
    const errors: string[] = [];

    if (!request.projectId || request.projectId.trim().length === 0) {
      errors.push('Project ID is required');
    }

    if (!request.amount || request.amount <= 0) {
      errors.push('Amount must be greater than 0');
    } else if (request.amount < 1) {
      errors.push('Minimum funding amount is $1');
    } else if (request.amount > 100000) {
      errors.push('Maximum funding amount is $100,000');
    }

    // Validate amount has at most 2 decimal places
    if (request.amount && !Number.isInteger(request.amount * 100)) {
      errors.push('Amount can have at most 2 decimal places');
    }

    return errors;
  }

  /**
   * Calculate funding statistics for a list of funding records
   */
  static calculateStats(fundingList: Funding[]): FundingStats {
    const totalTransactions = fundingList.length;
    const successfulTransactions = fundingList.filter(f => f.paymentStatus === 'completed').length;
    const failedTransactions = fundingList.filter(f => f.paymentStatus === 'failed').length;
    const pendingTransactions = fundingList.filter(f => f.paymentStatus === 'pending').length;
    
    const completedFunding = fundingList.filter(f => f.paymentStatus === 'completed');
    const totalAmount = completedFunding.reduce((sum, f) => sum + f.amount, 0);
    const averageAmount = completedFunding.length > 0 ? totalAmount / completedFunding.length : 0;

    return {
      totalAmount,
      totalTransactions,
      successfulTransactions,
      failedTransactions,
      pendingTransactions,
      averageAmount,
    };
  }

  /**
   * Group funding by date for charts/analytics
   */
  static groupByDate(fundingList: Funding[]): { [date: string]: number } {
    const groupedFunding: { [date: string]: number } = {};

    fundingList
      .filter(f => f.paymentStatus === 'completed')
      .forEach(funding => {
        const date = funding.createdAt.toISOString().split('T')[0];
        if (date) {
          groupedFunding[date] = (groupedFunding[date] || 0) + funding.amount;
        }
      });

    return groupedFunding;
  }

  /**
   * Calculate cumulative funding over time
   */
  static calculateCumulativeFunding(fundingList: Funding[]): { date: string; amount: number; cumulativeAmount: number }[] {
    const completedFunding = fundingList
      .filter(f => f.paymentStatus === 'completed')
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    let cumulativeAmount = 0;
    return completedFunding.map(funding => {
      cumulativeAmount += funding.amount;
      return {
        date: funding.createdAt.toISOString(),
        amount: funding.amount,
        cumulativeAmount,
      };
    });
  }
}