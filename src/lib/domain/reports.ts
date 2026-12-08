/** Report reasons (backlog 4.6). Shared by the report dialog and the server, which accepts only these. */
export const REPORT_REASONS = [
  'Penipuan atau mencurigakan',
  'Barang terlarang atau berbahaya',
  'Informasi menyesatkan',
  'Tidak membayar atau tidak mengirim',
  'Perilaku tidak sopan',
  'Spam',
  'Lainnya',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportTarget = 'trip' | 'user' | 'order';

export const REPORT_TARGET_LABEL: Record<ReportTarget, string> = { trip: 'listing', user: 'pengguna', order: 'order' };
