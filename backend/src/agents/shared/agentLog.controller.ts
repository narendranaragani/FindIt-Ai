import type { NextFunction, Request, Response } from 'express';
import { AgentLogService } from './agentLog.service.js';
import { validateListAgentLogsQuery } from './agentLog.validator.js';

export class AgentLogController {
  /**
   * GET /api/v1/agents/logs (Admin only)
   */
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = validateListAgentLogsQuery(req.query);
      const result = await AgentLogService.listLogs(query);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
