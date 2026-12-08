import { request } from './client';
import type { VisionAnalysis } from '../types/api';

export const visionApi = {
  analyze: (imagePath: string, purpose: 'lost' | 'found') =>
    request<VisionAnalysis>({ method: 'POST', url: '/agents/vision/analyze', data: { imagePath, purpose } }),
};
