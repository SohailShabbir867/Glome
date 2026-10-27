import { AuditLog } from '../models/AuditLog.model.js';
import { logger } from '../utils/logger.js';

// Records a sensitive staff action. Never throws.
export const audit = async (req, { action, entity, entityId, summary }) => {
  try {
    await AuditLog.create({
      actor: req.user?._id,
      actorName: req.user?.name,
      action,
      entity,
      entityId: entityId?.toString(),
      summary,
      ip: req.ip,
    });
  } catch (err) {
    logger.error({ err, action, entity, entityId }, `[AUDIT ERROR] Could not persist audit log: ${err.message}`);
  }
};
