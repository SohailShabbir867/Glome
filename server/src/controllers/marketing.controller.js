import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { ApiError } from '../utils/ApiError.js';
import * as campaigns from '../services/campaign.service.js';
import { audit } from '../services/audit.service.js';
import { AutomationRun } from '../models/AutomationRun.model.js';
import { getSettings } from '../services/settings.service.js';
import { JOBS, runJob } from '../jobs/automations.js';
import { CAMPAIGN_SEGMENT } from '../constants/index.js';
import { email } from '../validators/common.js';

const segment = z.enum(Object.values(CAMPAIGN_SEGMENT));

const campaignShape = z.object({
  name: z.string().trim().min(2).max(120),
  subject: z.string().trim().min(2).max(160),
  preheader: z.string().trim().max(160).optional(),
  headline: z.string().trim().max(160).optional(),
  body: z.string().trim().min(10, 'Write at least a sentence').max(10000),
  ctaLabel: z.string().trim().max(40).optional(),
  ctaUrl: z
    .string()
    .trim()
    .url()
    .refine((u) => /^https?:\/\//i.test(u), { message: 'Only http and https links are allowed' })
    .optional()
    .or(z.literal('')),
  couponCode: z.string().trim().max(30).optional().or(z.literal('')),
  segment,
  scheduledAt: z.coerce.date().nullable().optional(),
});

export const campaignBody = campaignShape.refine((v) => !v.scheduledAt || v.scheduledAt > new Date(), {
  message: 'Pick a time in the future',
  path: ['scheduledAt'],
});
export const campaignUpdateBody = campaignShape.partial();
export const testBody = z.object({ to: email });
export const audienceQuery = z.object({ segment });

// Empty strings from the form mean "not set".
const clean = (body) =>
  Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v === '' ? undefined : v]));

export const list = asyncHandler(async (req, res) => sendSuccess(res, { data: await campaigns.listCampaigns() }));

export const get = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await campaigns.getCampaign(req.params.id) }),
);

export const create = asyncHandler(async (req, res) => {
  const c = await campaigns.createCampaign(clean(req.validated.body), req.user._id);
  await audit(req, { action: 'campaign.create', entity: 'Campaign', entityId: c._id, summary: c.name });
  return sendSuccess(res, { statusCode: 201, message: 'Campaign saved', data: c });
});

export const update = asyncHandler(async (req, res) => {
  const c = await campaigns.updateCampaign(req.params.id, clean(req.validated.body));
  return sendSuccess(res, { message: 'Campaign saved', data: c });
});

export const remove = asyncHandler(async (req, res) => {
  await campaigns.deleteCampaign(req.params.id);
  await audit(req, { action: 'campaign.delete', entity: 'Campaign', entityId: req.params.id });
  return sendSuccess(res, { message: 'Campaign deleted' });
});

export const duplicate = asyncHandler(async (req, res) => {
  const c = await campaigns.duplicateCampaign(req.params.id, req.user._id);
  return sendSuccess(res, { statusCode: 201, message: 'Campaign duplicated', data: c });
});

export const audience = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: { count: await campaigns.previewAudience(req.validated.query.segment) } }),
);

export const sendTest = asyncHandler(async (req, res) => {
  await campaigns.sendTest(req.params.id, req.validated.body.to);
  return sendSuccess(res, { message: `Test email sent to ${req.validated.body.to}` });
});

export const send = asyncHandler(async (req, res) => {
  const c = await campaigns.dispatchCampaign(req.params.id);
  await audit(req, {
    action: 'campaign.send',
    entity: 'Campaign',
    entityId: c._id,
    summary: `${c.name} to ${c.stats.recipients} recipients`,
  });
  return sendSuccess(res, { statusCode: 202, message: `Sending to ${c.stats.recipients} people`, data: c });
});

// ---- Automations ----------------------------------------------------------------------------
export const listAutomations = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const lastRuns = await AutomationRun.aggregate([
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$job', last: { $first: '$$ROOT' } } },
  ]);
  const byJob = new Map(lastRuns.map((r) => [r._id, r.last]));
  const history = await AutomationRun.find().sort({ createdAt: -1 }).limit(15).lean();

  const data = Object.entries(JOBS).map(([key, job]) => ({
    key,
    label: job.label,
    description: job.description,
    schedule: job.cron,
    enabled: job.setting ? Boolean(settings.automation[job.setting]) : true,
    toggleable: Boolean(job.setting),
    lastRun: byJob.get(key) || null,
  }));
  return sendSuccess(res, { data: { jobs: data, history } });
});

export const runAutomation = asyncHandler(async (req, res) => {
  if (!JOBS[req.params.job]) throw ApiError.notFound('Unknown automation');
  const run = await runJob(req.params.job);
  await audit(req, { action: 'automation.run', entity: 'Automation', entityId: req.params.job, summary: run.status });
  return sendSuccess(res, { message: `Ran: ${run.status}, ${run.processed} processed`, data: run });
});
