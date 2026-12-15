import { parsePagination, formatPaginatedResult } from './pagination';

describe('Pagination & Sorting Utility', () => {
  const options = {
    allowedSortFields: ['createdAt', 'firstName', 'monthlyNetPaise'] as const,
    defaultSortBy: 'createdAt',
    defaultSortOrder: 'desc' as const,
  };

  it('defaults to unpaginated mode with safe default sorting when page/limit are omitted', () => {
    const parsed = parsePagination({}, options);
    expect(parsed.isPaginated).toBe(false);
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(20);
    expect(parsed.orderBy).toEqual({ createdAt: 'desc' });

    const out = formatPaginatedResult([{ id: 1 }], 1, parsed);
    expect(Array.isArray(out)).toBe(true);
  });

  it('returns { data, pagination } envelope when page or limit is provided', () => {
    const parsed = parsePagination(
      { page: '2', limit: '10', sortBy: 'firstName', sortOrder: 'asc' },
      options,
    );
    expect(parsed.isPaginated).toBe(true);
    expect(parsed.skip).toBe(10);
    expect(parsed.take).toBe(10);
    expect(parsed.orderBy).toEqual({ firstName: 'asc' });

    const out = formatPaginatedResult([{ id: 11 }], 25, parsed) as any;
    expect(out.data).toEqual([{ id: 11 }]);
    expect(out.pagination).toEqual({
      total: 25,
      page: 2,
      limit: 10,
      totalPages: 3,
      hasNext: true,
      hasPrev: true,
      sortBy: 'firstName',
      sortOrder: 'asc',
    });
  });

  it('rejects unknown sortBy fields and clamps limit to maxLimit', () => {
    const parsed = parsePagination(
      { page: '-3', limit: '500', sortBy: 'passwordHash', sortOrder: 'sideways' },
      options,
    );
    expect(parsed.page).toBe(1);
    expect(parsed.limit).toBe(100);
    expect(parsed.sortBy).toBe('createdAt');
    expect(parsed.sortOrder).toBe('desc');
  });
});
