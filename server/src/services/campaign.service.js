import { Campaign } from '../models/Campaign.model.js';
import { User } from '../models/User.model.js';
import { Subscriber } from '../models/Subscriber.model.js';
import { Coupon } from '../models/Coupon.model.js';
import { CAMPAIGN_SEGMENT, CAMPAIGN_STATUS } from '../constants/index.js';
import { ROLES, USER_STATUS } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import {
  sendCampaignEmail,
  subscriberUnsubscribeToken,
  userUnsubscribeToken,
} from './email/email.service.js';

const DAY = 86400000;

const customerFilter = (segment) => {
  const base = { role: ROLES.CUSTOMER, status: USER_STATUS.ACTIVE, marketingOptIn: true };
  switch (segment) {
    case CAMPAIGN_SEGMENT.VIP:
      return { ...base, 'stats.totalSpent': { $gte: 300 } };
    case CAMPAIGN_SEGMENT.INACTIVE:
      return { ...base, 'stats.orderCount': { $gt: 0 }, 'stats.lastOrderAt': { $lt: new Date(Date.now() - 60 * DAY) } };
    case CAMPAIGN_SEGMENT.NEW:
      return { ...base, 'stats.orderCount': 0, createdAt: { $gte: new Date(Date.now() - 30 * DAY) } };
    default:
      return base;
  }
};

/**
 * Who would receive this campaign. Everyone is de-duplicated by email and
 * everyone who opted out is excluded, so a person never gets it twice.
 */
export const resolveAudience = async (segment) => {
  const recipients = new Map();

  if (segment !== CAMPAIGN_SEGMENT.SUBSCRIBERS) {
    const users = await User.find(customerFilter(segment)).select('name email').lean();
    for (const u of users) {
      recipients.set(u.email, { email: u.email, name: u.name, userId: u._id, token: userUnsubscribeToken(u._id) });
    }
  }

  const includeSubscribers = [CAMPAIGN_SEGMENT.ALL, CAMPAIGN_SEGMENT.SUBSCRIBERS].includes(segment);
  if (includeSubscribers) {
    const subs = await Subscriber.find({ status: 'subscribed' }).select('email unsubscribeToken').lean();
    // Customers who opted out in their account must not come back in through the newsletter list.
    const optedOut = new Set(
      (await User.find({ marketingOptIn: false, email: { $in: subs.map((s) => s.email) } }).select('email').lean()).map(
        (u) => u.email,
      ),
    );
    for (const s of subs) {
      if (optedOut.has(s.email) || recipients.has(s.email)) continue;
      recipients.set(s.email, { email: s.email, token: subscriberUnsubscribeToken(s.unsubscribeToken) });
    }
  }
  return [...recipients.values()];
};

export const previewAudience = async (segment) => (await resolveAudience(segment)).length;

export const listCampaigns = () =>
  Campaign.find().sort({ createdAt: -1 }).populate('createdBy', 'name').lean();

export const getCampaign = async (id) => {
  const c = await Campaign.findById(id).lean();
  if (!c) throw ApiError.notFound('Campaign not found');
  return c;
};

const assertCouponExists = async (code) => {
  if (!code) return;
  const exists = await Coupon.exists({ code: code.toUpperCase() });
  if (!exists) throw ApiError.badRequest(`Coupon ${code.toUpperCase()} does not exist. Create it first`);
};

export const createCampaign = async (data, userId) => {
  await assertCouponExists(data.couponCode);
  return Campaign.create({
    ...data,
    status: data.scheduledAt ? CAMPAIGN_STATUS.SCHEDULED : CAMPAIGN_STATUS.DRAFT,
    createdBy: userId,
  });
};

export const updateCampaign = async (id, data) => {
  const campaign = await Campaign.findById(id);
  if (!campaign) throw ApiError.notFound('Campaign not found');
  if ([CAMPAIGN_STATUS.SENT, CAMPAIGN_STATUS.SENDING].includes(campaign.status)) {
    throw ApiError.badRequest('A campaign that was sent cannot be edited. Duplicate it instead');
  }
  if (data.couponCode) await assertCouponExists(data.couponCode);
  campaign.set(data);
  if ('scheduledAt' in data) {
    campaign.status = data.scheduledAt ? CAMPAIGN_STATUS.SCHEDULED : CAMPAIGN_STATUS.DRAFT;
  }
  await campaign.save();
  return campaign;
};

export const deleteCampaign = async (id) => {
  const campaign = await Campaign.findById(id);
  if (!campaign) throw ApiError.notFound('Campaign not found');
  if (campaign.status === CAMPAIGN_STATUS.SENDING) throw ApiError.badRequest('This campaign is sending right now');
  await campaign.deleteOne();
};

export const duplicateCampaign = async (id, userId) => {
  const src = await Campaign.findById(id).lean();
  if (!src) throw ApiError.notFound('Campaign not found');
  const { name, subject, preheader, headline, body, ctaLabel, ctaUrl, couponCode, segment } = src;
  return Campaign.create({
    name: `${name} (copy)`,
    subject,
    preheader,
    headline,
    body,
    ctaLabel,
    ctaUrl,
    couponCode,
    segment,
    status: CAMPAIGN_STATUS.DRAFT,
    createdBy: userId,
  });
};

export const sendTest = async (id, to) => {
  const campaign = await getCampaign(id);
  const res = await sendCampaignEmail({
    campaign: { ...campaign, subject: `[Test] ${campaign.subject}` },
    to,
    token: 's.test',
  });
  return res;
};

// Sends in small batches so a big list neither overloads the mail server nor blocks the event loop.
const BATCH = 10;

/**
 * Claims the campaign (so two servers cannot send it twice), then sends it.
 * Recovers and resumes if a previous run was interrupted or failed halfway through,
 * ensuring no recipient receives the email twice.
 */
export const dispatchCampaign = async (id) => {
  let campaign = await Campaign.findOneAndUpdate(
    { _id: id, status: { $in: [CAMPAIGN_STATUS.DRAFT, CAMPAIGN_STATUS.SCHEDULED, CAMPAIGN_STATUS.FAILED] } },
    { status: CAMPAIGN_STATUS.SENDING },
    { returnDocument: 'after' },
  );

  // If already in SENDING status (e.g. recovery on server boot), retrieve it
  if (!campaign) {
    campaign = await Campaign.findOne({ _id: id, status: CAMPAIGN_STATUS.SENDING });
  }
  if (!campaign) throw ApiError.conflict('This campaign was already sent or is sending');

  const fullAudience = await resolveAudience(campaign.segment);
  if (fullAudience.length === 0) {
    campaign.status = CAMPAIGN_STATUS.FAILED;
    await campaign.save();
    throw ApiError.badRequest('No one is in this audience yet');
  }

  const alreadySent = new Set(campaign.sentEmails || []);
  const remainingAudience = fullAudience.filter((r) => !alreadySent.has(r.email));

  campaign.stats = {
    recipients: fullAudience.length,
    sent: alreadySent.size,
    failed: campaign.stats?.failed || 0,
  };
  await campaign.save();

  if (remainingAudience.length === 0) {
    campaign.status = CAMPAIGN_STATUS.SENT;
    campaign.sentAt = campaign.sentAt || new Date();
    await campaign.save();
    return campaign;
  }

  runSend(campaign, remainingAudience).catch((err) => logger.error('Campaign send crashed', err));
  return campaign;
};

const runSend = async (campaign, audience) => {
  let sent = campaign.stats?.sent || 0;
  let failed = campaign.stats?.failed || 0;
  for (let i = 0; i < audience.length; i += BATCH) {
    const batch = audience.slice(i, i + BATCH);
    const results = await Promise.all(
      batch.map((r) => sendCampaignEmail({ campaign, to: r.email, token: r.token, userId: r.userId })),
    );
    const newlySent = [];
    results.forEach((r, idx) => {
      if (r.ok) {
        sent += 1;
        newlySent.push(batch[idx].email);
      } else {
        failed += 1;
      }
    });

    await Campaign.updateOne(
      { _id: campaign._id },
      {
        $set: { 'stats.sent': sent, 'stats.failed': failed },
        $addToSet: { sentEmails: { $each: newlySent } },
      },
    );
  }

  await Campaign.updateOne(
    { _id: campaign._id },
    { status: sent === 0 && failed > 0 ? CAMPAIGN_STATUS.FAILED : CAMPAIGN_STATUS.SENT, sentAt: new Date() },
  );
};

// Resumes any campaigns interrupted in 'sending' status on server boot
export const resumeSendingCampaigns = async () => {
  const stuck = await Campaign.find({ status: CAMPAIGN_STATUS.SENDING }).select('_id');
  for (const c of stuck) {
    logger.info(`Resuming interrupted campaign sending for ${c._id}`);
    dispatchCampaign(c._id).catch((err) => logger.error(`Failed to resume campaign ${c._id}: ${err.message}`));
  }
};

// Called every minute by the scheduler.
export const dispatchDueCampaigns = async () => {
  const due = await Campaign.find({ status: CAMPAIGN_STATUS.SCHEDULED, scheduledAt: { $lte: new Date() } })
    .select('_id')
    .lean();
  let count = 0;
  for (const c of due) {
    try {
      await dispatchCampaign(c._id);
      count += 1;
    } catch (err) {
      logger.warn(`Scheduled campaign ${c._id} not sent: ${err.message}`);
    }
  }
  return count;
};
