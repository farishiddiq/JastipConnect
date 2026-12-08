import { createServerFn } from '@tanstack/react-start';
import { reportInput } from './service';

/** Sends a report (backlog 4.6). Answers with the exact thanks text to show. */
export const createReportFn = createServerFn({ method: 'POST' })
  .validator(reportInput)
  .handler(async ({ data }) => {
    const { userAction } = await import('../action');
    const { createReport } = await import('./service');
    return userAction({ rate: 'report' }, (ctx) => createReport(ctx, data));
  });
