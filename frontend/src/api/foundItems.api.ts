import { request } from './client';
import type { CreateReportResult, FoundItem, FoundItemInput, PaginatedBy, ReportFilters } from '../types/api';

export const foundItemsApi = {
  list: (params: ReportFilters) => request<PaginatedBy<'items', FoundItem>>({ method: 'GET', url: '/found-items', params }),
  get: (id: string) =>
    request<{ item: FoundItem }>({ method: 'GET', url: `/found-items/${encodeURIComponent(id)}` }).then((d) => d.item),
  create: (input: FoundItemInput) =>
    request<CreateReportResult<FoundItem>>({ method: 'POST', url: '/found-items', data: input }),
  update: (id: string, input: Partial<Omit<FoundItemInput, 'imagePath'>>) =>
    request<{ item: FoundItem }>({ method: 'PATCH', url: `/found-items/${encodeURIComponent(id)}`, data: input }).then(
      (d) => d.item
    ),
  remove: (id: string) => request<unknown>({ method: 'DELETE', url: `/found-items/${encodeURIComponent(id)}` }),
};
