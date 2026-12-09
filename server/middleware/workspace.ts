import type { NextFunction, Request, Response } from 'express';

export const WORKSPACE_USER = {
  id: 'skillforge-shared-workspace',
  email: 'workspace@skillforge.local',
  fullName: 'Learner',
};

export interface WorkspaceRequest extends Request {
  user?: typeof WORKSPACE_USER;
}

export function attachWorkspaceUser(req: WorkspaceRequest, _res: Response, next: NextFunction): void {
  req.user = WORKSPACE_USER;
  next();
}
