/**
 * Database utility functions for common operations
 */

import { supabase, supabaseAdmin } from '../config/supabase';
import { PostgrestError } from '@supabase/supabase-js';

/**
 * Generic database response interface
 */
export interface DatabaseResponse<T> {
  data: T | null;
  error: PostgrestError | null;
  count?: number | null;
}

/**
 * Pagination parameters
 */
export interface PaginationParams {
  page: number;
  limit: number;
}

/**
 * Pagination metadata
 */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Query builder helper class
 */
export class QueryBuilder {
  private tableName: string;
  private selectFields: string = '*';
  private whereConditions: string[] = [];
  private orderByClause: string = '';
  private limitClause: number | null = null;
  private offsetClause: number | null = null;

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  /**
   * Set select fields
   */
  select(fields: string): QueryBuilder {
    this.selectFields = fields;
    return this;
  }

  /**
   * Add where condition
   */
  where(condition: string): QueryBuilder {
    this.whereConditions.push(condition);
    return this;
  }

  /**
   * Add order by clause
   */
  orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): QueryBuilder {
    this.orderByClause = `${field}.${direction}`;
    return this;
  }

  /**
   * Set limit
   */
  limit(limit: number): QueryBuilder {
    this.limitClause = limit;
    return this;
  }

  /**
   * Set offset
   */
  offset(offset: number): QueryBuilder {
    this.offsetClause = offset;
    return this;
  }

  /**
   * Build and execute query
   */
  async execute<T>(): Promise<DatabaseResponse<T[]>> {
    let query = supabase.from(this.tableName).select(this.selectFields);

    // Apply where conditions
    this.whereConditions.forEach(condition => {
      const parts = condition.split(' ');
      const field = parts[0];
      const operator = parts[1];
      const value = parts[2];
      if (field && operator && value) {
        query = query.filter(field, operator, value);
      }
    });

    // Apply order by
    if (this.orderByClause) {
      const parts = this.orderByClause.split('.');
      const field = parts[0];
      const direction = parts[1];
      if (field && direction) {
        query = query.order(field, { ascending: direction === 'asc' });
      }
    }

    // Apply pagination
    if (this.limitClause !== null) {
      query = query.limit(this.limitClause);
    }
    if (this.offsetClause !== null) {
      query = query.range(this.offsetClause, this.offsetClause + (this.limitClause || 10) - 1);
    }

    const result = await query;
    return {
      data: result.data as T[],
      error: result.error,
    };
  }
}

/**
 * Database utility functions
 */
export class DatabaseUtils {
  /**
   * Create a new query builder
   */
  static query(tableName: string): QueryBuilder {
    return new QueryBuilder(tableName);
  }

  /**
   * Execute a raw SQL query (admin only)
   */
  static async executeRawSQL(sql: string): Promise<DatabaseResponse<any>> {
    try {
      const result = await supabaseAdmin.rpc('exec_sql', { sql });
      return {
        data: result.data,
        error: result.error,
      };
    } catch (error) {
      return {
        data: null,
        error: error as PostgrestError,
      };
    }
  }

  /**
   * Get a single record by ID
   */
  static async findById<T>(
    tableName: string,
    id: string,
    selectFields: string = '*'
  ): Promise<DatabaseResponse<T>> {
    const result = await supabase
      .from(tableName)
      .select(selectFields)
      .eq('id', id)
      .single();

    return {
      data: result.data as T,
      error: result.error,
    };
  }

  /**
   * Get multiple records with pagination
   */
  static async findMany<T>(
    tableName: string,
    options: {
      select?: string;
      where?: Record<string, any>;
      orderBy?: { field: string; direction: 'asc' | 'desc' };
      pagination?: PaginationParams;
    } = {}
  ): Promise<DatabaseResponse<T[]> & { pagination?: PaginationMeta | undefined }> {
    const {
      select = '*',
      where = {},
      orderBy,
      pagination,
    } = options;

    let query = supabase.from(tableName).select(select, { count: 'exact' });

    // Apply where conditions
    Object.entries(where).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        query = query.eq(key, value);
      }
    });

    // Apply ordering
    if (orderBy) {
      query = query.order(orderBy.field, { ascending: orderBy.direction === 'asc' });
    }

    // Apply pagination
    if (pagination) {
      const { page, limit } = pagination;
      const offset = (page - 1) * limit;
      query = query.range(offset, offset + limit - 1);
    }

    const result = await query;

    let paginationMeta: PaginationMeta | undefined;
    if (pagination && result.count !== null) {
      const { page, limit } = pagination;
      const total = result.count;
      const totalPages = Math.ceil(total / limit);

      paginationMeta = {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      };
    }

    return {
      data: result.data as T[],
      error: result.error,
      count: result.count,
      pagination: paginationMeta,
    };
  }

  /**
   * Create a new record
   */
  static async create<T>(
    tableName: string,
    data: Partial<T>,
    selectFields: string = '*'
  ): Promise<DatabaseResponse<T>> {
    const result = await supabase
      .from(tableName)
      .insert(data)
      .select(selectFields)
      .single();

    return {
      data: result.data as T,
      error: result.error,
    };
  }

  /**
   * Update a record by ID
   */
  static async updateById<T>(
    tableName: string,
    id: string,
    data: Partial<T>,
    selectFields: string = '*'
  ): Promise<DatabaseResponse<T>> {
    const result = await supabase
      .from(tableName)
      .update(data)
      .eq('id', id)
      .select(selectFields)
      .single();

    return {
      data: result.data as T,
      error: result.error,
    };
  }

  /**
   * Delete a record by ID
   */
  static async deleteById(tableName: string, id: string): Promise<DatabaseResponse<null>> {
    const result = await supabase
      .from(tableName)
      .delete()
      .eq('id', id);

    return {
      data: null,
      error: result.error,
    };
  }

  /**
   * Count records in a table
   */
  static async count(
    tableName: string,
    where: Record<string, any> = {}
  ): Promise<DatabaseResponse<number>> {
    let query = supabase.from(tableName).select('*', { count: 'exact', head: true });

    // Apply where conditions
    Object.entries(where).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        query = query.eq(key, value);
      }
    });

    const result = await query;

    return {
      data: result.count || 0,
      error: result.error,
    };
  }

  /**
   * Check if a record exists
   */
  static async exists(
    tableName: string,
    where: Record<string, any>
  ): Promise<DatabaseResponse<boolean>> {
    const countResult = await this.count(tableName, where);
    
    if (countResult.error) {
      return {
        data: false,
        error: countResult.error,
      };
    }

    return {
      data: (countResult.data || 0) > 0,
      error: null,
    };
  }

  /**
   * Execute a transaction (using Supabase RPC)
   */
  static async transaction<T>(
    operations: Array<{
      table: string;
      operation: 'insert' | 'update' | 'delete';
      data?: any;
      where?: Record<string, any>;
    }>
  ): Promise<DatabaseResponse<T>> {
    try {
      // For now, we'll execute operations sequentially
      // In a real implementation, you might want to use Supabase RPC functions
      // or database transactions for better atomicity
      
      const results: any[] = [];
      
      for (const op of operations) {
        let result;
        
        switch (op.operation) {
          case 'insert':
            result = await this.create(op.table, op.data);
            break;
          case 'update':
            if (op.where && Object.keys(op.where).length > 0) {
              const entries = Object.entries(op.where);
              if (entries.length > 0) {
                const [key, value] = entries[0]!;
                if (key === 'id') {
                  result = await this.updateById(op.table, value as string, op.data);
                } else {
                  throw new Error('Update operations in transactions currently only support ID-based updates');
                }
              } else {
                throw new Error('Update operations require where conditions');
              }
            } else {
              throw new Error('Update operations require where conditions');
            }
            break;
          case 'delete':
            if (op.where && op.where['id']) {
              result = await this.deleteById(op.table, op.where['id']);
            } else {
              throw new Error('Delete operations in transactions currently only support ID-based deletes');
            }
            break;
          default:
            throw new Error(`Unsupported operation: ${op.operation}`);
        }
        
        if (result.error) {
          throw new Error(`Transaction failed at operation ${op.operation} on ${op.table}: ${result.error.message}`);
        }
        
        results.push(result.data);
      }
      
      return {
        data: results as T,
        error: null,
      };
    } catch (error) {
      return {
        data: null,
        error: {
          name: 'TransactionError',
          message: error instanceof Error ? error.message : 'Transaction failed',
          details: error,
          hint: 'Transaction failed',
          code: 'TRANSACTION_ERROR',
        } as PostgrestError,
      };
    }
  }

  /**
   * Search records with text search
   */
  static async search<T>(
    tableName: string,
    searchFields: string[],
    searchTerm: string,
    options: {
      select?: string;
      where?: Record<string, any>;
      orderBy?: { field: string; direction: 'asc' | 'desc' };
      pagination?: PaginationParams;
    } = {}
  ): Promise<DatabaseResponse<T[]> & { pagination?: PaginationMeta | undefined }> {
    const {
      select = '*',
      where = {},
      orderBy,
      pagination,
    } = options;

    let query = supabase.from(tableName).select(select, { count: 'exact' });

    // Apply where conditions
    Object.entries(where).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        query = query.eq(key, value);
      }
    });

    // Apply text search across multiple fields
    if (searchTerm && searchFields.length > 0) {
      const searchConditions = searchFields.map(field => 
        `${field}.ilike.%${searchTerm}%`
      ).join(',');
      query = query.or(searchConditions);
    }

    // Apply ordering
    if (orderBy) {
      query = query.order(orderBy.field, { ascending: orderBy.direction === 'asc' });
    }

    // Apply pagination
    if (pagination) {
      const { page, limit } = pagination;
      const offset = (page - 1) * limit;
      query = query.range(offset, offset + limit - 1);
    }

    const result = await query;

    let paginationMeta: PaginationMeta | undefined;
    if (pagination && result.count !== null) {
      const { page, limit } = pagination;
      const total = result.count;
      const totalPages = Math.ceil(total / limit);

      paginationMeta = {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      };
    }

    return {
      data: result.data as T[],
      error: result.error,
      count: result.count,
      pagination: paginationMeta,
    };
  }
}