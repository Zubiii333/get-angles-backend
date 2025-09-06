/**
 * Mock Payment Service for university project requirements
 * This service simulates payment processing without real payment integration
 */

import { environmentConfig } from '../config/environment';

export interface PaymentRequest {
  amount: number;
  paymentMethod?: string;
  currency?: string;
}

export interface PaymentResponse {
  success: boolean;
  transactionId?: string;
  error?: string;
  processingTime?: number;
}

export interface PaymentMethod {
  id: string;
  type: 'credit_card' | 'debit_card' | 'paypal' | 'bank_transfer';
  name: string;
  processingTime: number; // in milliseconds
  successRate: number; // 0-1, for simulation
}

/**
 * Mock payment methods for testing different scenarios
 */
const MOCK_PAYMENT_METHODS: PaymentMethod[] = [
  {
    id: 'visa',
    type: 'credit_card',
    name: 'Visa Credit Card',
    processingTime: 1000,
    successRate: 0.95,
  },
  {
    id: 'mastercard',
    type: 'credit_card',
    name: 'Mastercard',
    processingTime: 1200,
    successRate: 0.93,
  },
  {
    id: 'paypal',
    type: 'paypal',
    name: 'PayPal',
    processingTime: 800,
    successRate: 0.97,
  },
  {
    id: 'bank_transfer',
    type: 'bank_transfer',
    name: 'Bank Transfer',
    processingTime: 2000,
    successRate: 0.99,
  },
];

/**
 * Mock Payment Service class
 */
export class MockPaymentService {
  private static instance: MockPaymentService;

  private constructor() {}

  /**
   * Get singleton instance
   */
  static getInstance(): MockPaymentService {
    if (!MockPaymentService.instance) {
      MockPaymentService.instance = new MockPaymentService();
    }
    return MockPaymentService.instance;
  }

  /**
   * Process a payment (mock implementation)
   */
  async processPayment(request: PaymentRequest): Promise<PaymentResponse> {
    const { amount, paymentMethod = 'visa' } = request;

    // Validate payment request
    const validationError = this.validatePaymentRequest(request);
    if (validationError) {
      return {
        success: false,
        error: validationError,
        processingTime: 0,
      };
    }

    // Get payment method configuration
    const method = MOCK_PAYMENT_METHODS.find(m => m.id === paymentMethod) || MOCK_PAYMENT_METHODS[0]!;

    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, method.processingTime));

    // Simulate success/failure based on method success rate and amount
    const shouldSucceed = this.shouldPaymentSucceed(amount, method);

    if (shouldSucceed) {
      return {
        success: true,
        transactionId: this.generateTransactionId(),
        processingTime: method.processingTime,
      };
    } else {
      return {
        success: false,
        error: this.getRandomFailureReason(),
        processingTime: method.processingTime,
      };
    }
  }

  /**
   * Validate payment request
   */
  private validatePaymentRequest(request: PaymentRequest): string | null {
    if (!request.amount || request.amount <= 0) {
      return 'Payment amount must be greater than 0';
    }

    if (request.amount > 100000) {
      return 'Payment amount exceeds maximum limit of $100,000';
    }

    // Validate amount has at most 2 decimal places
    if (!Number.isInteger(request.amount * 100)) {
      return 'Payment amount can have at most 2 decimal places';
    }

    if (request.paymentMethod) {
      const validMethods = MOCK_PAYMENT_METHODS.map(m => m.id);
      if (!validMethods.includes(request.paymentMethod)) {
        return `Invalid payment method. Valid methods: ${validMethods.join(', ')}`;
      }
    }

    return null;
  }

  /**
   * Determine if payment should succeed based on amount and method
   */
  private shouldPaymentSucceed(amount: number, method: PaymentMethod): boolean {
    // Use environment configuration for base success rate
    let successRate = environmentConfig.mockPaymentSuccessRate;

    // For development, make payments more reliable
    if (environmentConfig.nodeEnv === 'development') {
      successRate = Math.max(successRate, 0.98); // At least 98% success rate in development
    }

    // Special test cases for development
    if (amount === 999.99) {
      return false; // Always fail for testing
    }
    if (amount === 1.00) {
      return true; // Always succeed for testing
    }

    // Reduce success rate only slightly for very large amounts
    if (amount > 50000) {
      successRate *= 0.95; // Only 5% reduction for very large amounts
    }

    return Math.random() < successRate;
  }

  /**
   * Generate a mock transaction ID
   */
  private generateTransactionId(): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `mock_txn_${timestamp}_${random}`;
  }

  /**
   * Get a random failure reason for testing
   */
  private getRandomFailureReason(): string {
    // In development, provide more helpful error messages
    if (environmentConfig.nodeEnv === 'development') {
      const devReasons = [
        'Payment temporarily unavailable - please try again',
        'Transaction processing error - please retry',
        'Payment service busy - please wait and retry',
      ];
      return devReasons[Math.floor(Math.random() * devReasons.length)]!;
    }

    const reasons = [
      'Insufficient funds',
      'Card declined by issuer',
      'Invalid card details',
      'Payment method temporarily unavailable',
      'Transaction limit exceeded',
      'Security check failed',
      'Network timeout',
    ];

    return reasons[Math.floor(Math.random() * reasons.length)]!;
  }

  /**
   * Get available payment methods
   */
  getPaymentMethods(): PaymentMethod[] {
    return [...MOCK_PAYMENT_METHODS];
  }

  /**
   * Simulate refund processing (for future use)
   */
  async processRefund(_transactionId: string, _amount: number): Promise<PaymentResponse> {
    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 1500));

    // Mock refunds always succeed for simplicity
    return {
      success: true,
      transactionId: `refund_${this.generateTransactionId()}`,
      processingTime: 1500,
    };
  }

  /**
   * Get transaction status (for future use)
   */
  async getTransactionStatus(_transactionId: string): Promise<{
    status: 'pending' | 'completed' | 'failed' | 'refunded';
    amount?: number;
    timestamp?: Date;
  }> {
    // Mock implementation - in real system would query payment provider
    await new Promise(resolve => setTimeout(resolve, 200));

    return {
      status: 'completed',
      amount: 0, // Would be actual amount
      timestamp: new Date(),
    };
  }
}

/**
 * Export singleton instance
 */
export const paymentService = MockPaymentService.getInstance();