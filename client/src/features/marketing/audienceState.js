/** Returns whether the campaign audience count is resolved and positive. */
export const canSendCampaign = (countOrState) => {
  if (countOrState && typeof countOrState === 'object') {
    return !countOrState.isPending && !countOrState.isError && Number.isFinite(countOrState.data) && countOrState.data > 0;
  }
  return Number.isFinite(countOrState) && countOrState > 0;
};

/** Formats campaign audience status without masking query errors as zero recipients. */
export const audienceCountMessage = ({ isPending, isError, data } = {}) => {
  if (isPending) return 'Counting…';
  if (isError || !Number.isFinite(data)) return 'Audience count unavailable';
  return `${new Intl.NumberFormat('en-US').format(data)} people will receive this`;
};
