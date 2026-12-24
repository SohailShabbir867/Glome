import { z } from 'zod';

const historyItem = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(1500),
});

export const assistantChatBody = z.object({
  message: z.string().trim().min(1, 'Please enter a message').max(1000, 'Message is too long'),
  history: z.array(historyItem).max(12).optional().default([]),
  currentPath: z.string().trim().max(200).optional().default('/'),
});
