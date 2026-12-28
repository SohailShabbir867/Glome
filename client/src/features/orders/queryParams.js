export const staffOrdersQueryParams = ({ status, q, page, mine }) => ({
  status: status || undefined,
  q: q || undefined,
  page,
  limit: 15,
  mine: mine || undefined,
});
