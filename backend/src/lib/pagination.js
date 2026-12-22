const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Validates and parses `?page=` and `?limit=` query parameters.
 * - Defaults: page=1, limit=20
 * - Rejects non-integer, zero, negative, or malformed numbers with { error }
 * - Caps limit safely at MAX_LIMIT (100)
 */
function parsePaginationParams(
  query = {},
  { defaultLimit = DEFAULT_LIMIT, maxLimit = MAX_LIMIT } = {}
) {
  let page = DEFAULT_PAGE;
  if (query.page !== undefined && String(query.page).trim() !== "") {
    const rawPage = String(query.page).trim();
    if (!/^\d+$/.test(rawPage)) {
      return { error: "Invalid 'page' parameter. Expected a positive integer." };
    }
    page = parseInt(rawPage, 10);
    if (!Number.isInteger(page) || page < 1) {
      return { error: "Invalid 'page' parameter. Must be >= 1." };
    }
  }

  let limit = defaultLimit;
  let requestedLimit = defaultLimit;
  if (query.limit !== undefined && String(query.limit).trim() !== "") {
    const rawLimit = String(query.limit).trim();
    if (!/^\d+$/.test(rawLimit)) {
      return { error: "Invalid 'limit' parameter. Expected a positive integer." };
    }
    requestedLimit = parseInt(rawLimit, 10);
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1) {
      return { error: "Invalid 'limit' parameter. Must be >= 1." };
    }
    limit = Math.min(requestedLimit, maxLimit);
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
    take: limit,
    wasCapped: requestedLimit > maxLimit,
  };
}

function buildPaginationMeta({ page, limit, total }) {
  const safeTotal = Math.max(0, Number(total) || 0);
  const totalPages = safeTotal > 0 ? Math.ceil(safeTotal / limit) : 0;
  return {
    page,
    limit,
    total: safeTotal,
    totalPages,
    hasNextPage: page * limit < safeTotal,
    hasPrevPage: page > 1,
  };
}

module.exports = {
  DEFAULT_PAGE,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  parsePaginationParams,
  buildPaginationMeta,
};
