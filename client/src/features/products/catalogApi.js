import { del, get, getErrorMessage, post, put } from '@/lib/api';

export const PRODUCT_STATUS = Object.freeze({
  DRAFT: 'draft',
  ACTIVE: 'active',
  ARCHIVED: 'archived',
});

export const PRODUCT_STATUS_LIST = Object.freeze([
  PRODUCT_STATUS.DRAFT,
  PRODUCT_STATUS.ACTIVE,
  PRODUCT_STATUS.ARCHIVED,
]);

export const PRODUCT_STATUS_TABS = Object.freeze([
  { value: '', label: 'All' },
  { value: PRODUCT_STATUS.ACTIVE, label: 'Active' },
  { value: PRODUCT_STATUS.DRAFT, label: 'Draft' },
  { value: PRODUCT_STATUS.ARCHIVED, label: 'Archived' },
]);

export const PRODUCT_STATUS_BADGES = Object.freeze({
  [PRODUCT_STATUS.ACTIVE]: { label: 'Active', tone: 'success' },
  [PRODUCT_STATUS.DRAFT]: { label: 'Draft', tone: 'caramel' },
  [PRODUCT_STATUS.ARCHIVED]: { label: 'Archived', tone: 'neutral' },
});

export const resolveProductStatus = (product) => {
  if (product?.status && PRODUCT_STATUS_LIST.includes(product.status)) {
    return product.status;
  }
  return product?.isActive === false ? PRODUCT_STATUS.ARCHIVED : PRODUCT_STATUS.ACTIVE;
};

export const getProductStatusBadge = (product) => {
  const status = resolveProductStatus(product);
  return { status, ...PRODUCT_STATUS_BADGES[status] };
};

export const canDeleteProduct = (product) => {
  const status = resolveProductStatus(product);
  return status === PRODUCT_STATUS.DRAFT || status === PRODUCT_STATUS.ARCHIVED;
};

export const normalizeProductPayloadStatus = (statusInput) => {
  const status = PRODUCT_STATUS_LIST.includes(statusInput) ? statusInput : PRODUCT_STATUS.ACTIVE;
  return {
    status,
    isActive: status === PRODUCT_STATUS.ACTIVE,
  };
};

export const formatDeleteProductError = (error) => {
  const httpStatus = error?.response?.status ?? error?.status ?? null;
  const serverMessage = error?.response?.data?.message;
  if (httpStatus === 409) {
    return {
      isConflict: true,
      status: 409,
      message:
        serverMessage ||
        'This product cannot be deleted right now. Archive active products first or keep order-referenced products archived.',
    };
  }
  return {
    isConflict: false,
    status: httpStatus,
    message: getErrorMessage(error),
  };
};

export const CATALOG_QUERY_KEYS = Object.freeze([
  'admin-products',
  'admin-product',
  'shopProducts',
  'saleProducts',
  'categories',
  'wishlist',
  'wishlistProducts',
  'products',
  'inventory',
  'product',
  'admin-dashboard',
  'facets',
]);

export const invalidateCatalogQueries = (queryClient) => {
  if (!queryClient) return;
  for (const key of CATALOG_QUERY_KEYS) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
};

export const listStaffProducts = ({
  status,
  lowStock,
  q,
  page,
  limit = 12,
  category,
  trending,
  featured,
} = {}) =>
  get('/staff/products', {
    params: {
      status: status || undefined,
      lowStock: lowStock || undefined,
      q: q || undefined,
      category: category || undefined,
      trending: trending || undefined,
      featured: featured || undefined,
      page,
      limit,
    },
  });

export const getStaffProduct = (id) => get(`/staff/products/${id}`);

export const createStaffProduct = (payload) => post('/staff/products', payload);

export const updateStaffProduct = (id, payload) => put(`/staff/products/${id}`, payload);

export const archiveStaffProduct = (id) => post(`/staff/products/${id}/archive`);

export const restoreStaffProduct = (id) => post(`/staff/products/${id}/restore`);

export const deleteStaffProduct = (id) => del(`/staff/products/${id}`);

export const listStaffCategories = () => get('/staff/categories');
