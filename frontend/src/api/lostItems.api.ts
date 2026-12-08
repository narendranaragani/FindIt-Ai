import { request } from './client';
import type { CreateReportResult, LostItem, LostItemInput, PaginatedBy, ReportFilters } from '../types/api';

export const lostItemsApi = {
  list: (params: ReportFilters) => request<PaginatedBy<'items', LostItem>>({ method: 'GET', url: '/lost-items', params }),
  get: (id: string) =>
    request<{ item: LostItem }>({ method: 'GET', url: `/lost-items/${encodeURIComponent(id)}` }).then((d) => d.item),
  create: (input: LostItemInput) =>
    request<CreateReportResult<LostItem>>({ method: 'POST', url: '/lost-items', data: input }),
  update: (id: string, input: Partial<Omit<LostItemInput, 'imagePath'>>) =>
    request<{ item: LostItem }>({ method: 'PATCH', url: `/lost-items/${encodeURIComponent(id)}`, data: input }).then(
      (d) => d.item
    ),
  remove: (id: string) => request<unknown>({ method: 'DELETE', url: `/lost-items/${encodeURIComponent(id)}` }),
};
