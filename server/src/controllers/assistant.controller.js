import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { chatWithAssistant } from '../services/assistant.service.js';
import { getRagStatus, syncKnowledgeBase } from '../services/rag.service.js';

export const chat = asyncHandler(async (req, res) => {
  const { message, history, currentPath } = req.validated.body;
  const result = await chatWithAssistant({
    message,
    history,
    currentPath,
    user: req.user || null,
  });
  return sendSuccess(res, { data: result });
});

export const status = asyncHandler(async (req, res) => {
  const info = await getRagStatus();
  return sendSuccess(res, { data: info });
});

export const reindex = asyncHandler(async (req, res) => {
  const force = req.query.force === 'true' || req.body?.force === true;
  const summary = await syncKnowledgeBase({ force });
  return sendSuccess(res, { message: 'Knowledge base synchronized', data: summary });
});
