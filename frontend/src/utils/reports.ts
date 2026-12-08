import type { FoundItem, FoundStatus, LostItem, LostStatus, Report } from '../types/api';

export const CATEGORIES = [
  'Bags',
  'Phones',
  'Laptops & Tablets',
  'Wallets & Cards',
  'Keys',
  'Documents & IDs',
  'Clothing',
  'Jewellery & Watches',
  'Headphones & Audio',
  'Books & Stationery',
  'Water bottles',
  'Umbrellas',
  'Glasses',
  'Other',
];

export const COLORS = ['Black', 'White', 'Grey', 'Silver', 'Blue', 'Navy', 'Red', 'Green', 'Yellow', 'Orange', 'Pink', 'Purple', 'Brown', 'Beige', 'Gold', 'Multicolour'];

export const lostToReport = (i: LostItem): Report => ({
  kind: 'lost',
  id: i.id,
  userId: i.userId,
  title: i.title,
  description: i.description,
  category: i.category,
  brand: i.brand,
  color: i.color,
  distinctiveFeatures: i.distinctiveFeatures,
  location: i.lastSeenLocation,
  date: i.lastSeenDate,
  imageUrls: i.imageUrls,
  status: i.status,
  createdAt: i.createdAt,
  updatedAt: i.updatedAt,
});

export const foundToReport = (i: FoundItem): Report => ({
  kind: 'found',
  id: i.id,
  userId: i.userId,
  title: i.title,
  description: i.description,
  category: i.category,
  brand: i.brand,
  color: i.color,
  distinctiveFeatures: i.distinctiveFeatures,
  location: i.foundLocation,
  date: i.foundDate,
  imageUrls: i.imageUrls,
  status: i.status,
  createdAt: i.createdAt,
  updatedAt: i.updatedAt,
});

export type StatusGroup = 'active' | 'matched' | 'recovered' | 'closed';

export function statusGroup(report: Pick<Report, 'kind' | 'status'>): StatusGroup {
  if (report.kind === 'lost') {
    const s = report.status as LostStatus;
    return s === 'OPEN' ? 'active' : s === 'MATCHED' ? 'matched' : s === 'RECOVERED' ? 'recovered' : 'closed';
  }
  const s = report.status as FoundStatus;
  return s === 'AVAILABLE' ? 'active' : s === 'CLAIMED' ? 'matched' : s === 'RETURNED' ? 'recovered' : 'closed';
}

/** Backend status value for a status group, per report kind. */
export function statusForGroup(kind: 'lost' | 'found', group: StatusGroup): string {
  const map = {
    lost: { active: 'OPEN', matched: 'MATCHED', recovered: 'RECOVERED', closed: 'CLOSED' },
    found: { active: 'AVAILABLE', matched: 'CLAIMED', recovered: 'RETURNED', closed: 'CLOSED' },
  } as const;
  return map[kind][group];
}

export const statusLabel = (report: Pick<Report, 'kind' | 'status'>): string => {
  const labels: Record<string, string> = {
    OPEN: 'Searching',
    MATCHED: 'Matched',
    RECOVERED: 'Recovered',
    CLOSED: 'Closed',
    AVAILABLE: 'Awaiting owner',
    CLAIMED: 'Claimed',
    RETURNED: 'Returned',
  };
  return labels[report.status] ?? report.status;
};
