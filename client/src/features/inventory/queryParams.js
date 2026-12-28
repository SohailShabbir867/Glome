export const inventoryQueryParams = ({ q, lowOnly, page }) => ({
  q: q || undefined,
  lowOnly: lowOnly || undefined,
  page,
  limit: 20,
});
