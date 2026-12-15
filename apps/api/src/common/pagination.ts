export interface PaginationQuery {
  page?: string | number;
  limit?: string | number;
  sortBy?: string;
  sortOrder?: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface ParsedPagination {
  isPaginated: boolean;
  page: number;
  limit: number;
  skip: number;
  take: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  orderBy: Record<string, 'asc' | 'desc'>;
}

export interface ParsePaginationOptions {
  allowedSortFields: readonly string[];
  defaultSortBy: string;
  defaultSortOrder?: 'asc' | 'desc';
  defaultLimit?: number;
  maxLimit?: number;
}

/**
 * Parses and validates `page`, `limit`, `sortBy`, and `sortOrder` query parameters.
 * - `sortBy` is strictly validated against `allowedSortFields` to prevent invalid Prisma queries.
 * - `isPaginated` is true whenever `page` or `limit` is explicitly provided by the caller.
 */
export function parsePagination(
  query: PaginationQuery = {},
  options: ParsePaginationOptions,
): ParsedPagination {
  const defaultLimit = options.defaultLimit ?? 20;
  const maxLimit = options.maxLimit ?? 100;
  const defaultSortOrder = options.defaultSortOrder ?? 'desc';

  const isPaginated =
    (query.page !== undefined && query.page !== '') ||
    (query.limit !== undefined && query.limit !== '');

  const rawPage = Number(query.page);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const rawLimit = Number(query.limit);
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : defaultLimit;

  const requestedSortBy = typeof query.sortBy === 'string' ? query.sortBy.trim() : '';
  const sortBy = options.allowedSortFields.includes(requestedSortBy)
    ? requestedSortBy
    : options.defaultSortBy;

  const rawOrder = typeof query.sortOrder === 'string' ? query.sortOrder.trim().toLowerCase() : '';
  const sortOrder: 'asc' | 'desc' =
    rawOrder === 'asc' || rawOrder === 'desc' ? rawOrder : defaultSortOrder;

  return {
    isPaginated,
    page,
    limit,
    skip: (page - 1) * limit,
    take: limit,
    sortBy,
    sortOrder,
    orderBy: { [sortBy]: sortOrder },
  };
}

/**
 * Wraps list results in `{ data, pagination }` when `page` or `limit` was requested,
 * or returns the sorted array directly for backward compatibility when unpaginated.
 */
export function formatPaginatedResult<T>(
  data: T[],
  total: number,
  parsed: ParsedPagination,
): T[] | PaginatedResponse<T> {
  if (!parsed.isPaginated) {
    return data;
  }

  const totalPages = Math.max(1, Math.ceil(total / parsed.limit));
  return {
    data,
    pagination: {
      total,
      page: parsed.page,
      limit: parsed.limit,
      totalPages,
      hasNext: parsed.page < totalPages,
      hasPrev: parsed.page > 1,
      sortBy: parsed.sortBy,
      sortOrder: parsed.sortOrder,
    },
  };
}
