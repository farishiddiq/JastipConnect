/**
 * Trust score (kept from the demo, src/lib/trust.ts on the `main` branch): a simple, explainable 0 to 100 from facts the app
 * records. It helps buyers spot risky accounts; it is not a guarantee (terms, section 2). Pure: the server counts
 * the numbers (src/backend/profile/service.ts `trustFacts`), screens and tests call this.
 */
export type TrustFacts = {
  phoneVerified: boolean;
  /** Average stars from buyers (null when none) and how many. */
  ratingAvg: number | null;
  ratingCount: number;
  /** Delivered orders on the provider's trips. */
  completedOrders: number;
  /** Trips whose ticket the admin approved. */
  verifiedTrips: number;
  memberSince: Date | string;
  /** Listings the admin removed (a report that was acted on). */
  removedListings: number;
  /** Reports against the person or their listings still waiting for review. */
  openReports: number;
};

export type TrustFactor = { label: string; points: number; max: number };
export type TrustLevel = 'Baru' | 'Cukup' | 'Baik' | 'Sangat baik';
export type TrustScore = { score: number; level: TrustLevel; factors: TrustFactor[]; warning: string | null };

export function computeTrust(f: TrustFacts, now = Date.now()): TrustScore {
  // Ratings count fully from 5 ratings; one 5-star rating alone is not enough.
  const ratingPts = f.ratingCount && f.ratingAvg != null ? Math.round((f.ratingAvg / 5) * 35 * Math.min(1, f.ratingCount / 5)) : 0;
  const months = Math.max(0, (now - new Date(f.memberSince).getTime()) / (30 * 86_400_000));
  const factors: TrustFactor[] = [
    { label: 'Nomor WhatsApp terverifikasi', points: f.phoneVerified ? 20 : 0, max: 20 },
    { label: `Rating ${f.ratingAvg != null && f.ratingCount ? f.ratingAvg.toFixed(1) : '-'} dari ${f.ratingCount} penilaian`, points: ratingPts, max: 35 },
    { label: `${f.completedOrders} order selesai`, points: Math.min(20, f.completedOrders * 4), max: 20 },
    { label: `${f.verifiedTrips} trip dengan tiket terverifikasi`, points: Math.min(15, f.verifiedTrips * 5), max: 15 },
    { label: `Bergabung ${Math.floor(months)} bulan`, points: Math.min(10, Math.floor(months)), max: 10 },
  ];
  const penalty = f.removedListings * 20 + Math.min(4, f.openReports) * 5;
  if (penalty) factors.push({ label: `${f.removedListings} listing dihapus admin, ${f.openReports} laporan ditinjau`, points: -penalty, max: 0 });
  const score = Math.max(0, Math.min(100, factors.reduce((s, x) => s + x.points, 0)));
  const level: TrustLevel = score >= 75 ? 'Sangat baik' : score >= 50 ? 'Baik' : score >= 25 ? 'Cukup' : 'Baru';
  const warning = f.removedListings
    ? 'Admin pernah menghapus listing akun ini.'
    : f.openReports
      ? 'Ada laporan tentang akun ini yang sedang ditinjau.'
      : null;
  return { score, level, factors, warning };
}
