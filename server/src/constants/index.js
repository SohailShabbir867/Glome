export const PRODUCT_STATUS = Object.freeze({
  DRAFT: 'draft',
  ACTIVE: 'active',
  ARCHIVED: 'archived',
});

export const PRODUCT_STATUS_LIST = Object.freeze(Object.values(PRODUCT_STATUS));

export const PAYMENT_METHOD = Object.freeze({
  COD: 'cod',
  CARD: 'card',
  BANK_TRANSFER: 'bank_transfer',
});

export const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded',
});

export const EXCHANGE_STATUS = Object.freeze({
  REQUESTED: 'requested',
  APPROVED: 'approved',
  REJECTED: 'rejected',
  RECEIVED: 'received',
  COMPLETED: 'completed',
});

export const MESSAGE_STATUS = Object.freeze({
  OPEN: 'open',
  REPLIED: 'replied',
  CLOSED: 'closed',
});

export const CAMPAIGN_STATUS = Object.freeze({
  DRAFT: 'draft',
  SCHEDULED: 'scheduled',
  SENDING: 'sending',
  SENT: 'sent',
  FAILED: 'failed',
});

export const CAMPAIGN_SEGMENT = Object.freeze({
  ALL: 'all', // every customer and subscriber who opted in
  CUSTOMERS: 'customers',
  SUBSCRIBERS: 'subscribers',
  VIP: 'vip', // top spenders
  INACTIVE: 'inactive', // no order in 60+ days
  NEW: 'new', // joined in the last 30 days, no order yet
});
