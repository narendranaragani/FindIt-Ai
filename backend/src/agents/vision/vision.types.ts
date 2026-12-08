export type VisionRequestPurpose = 'lost' | 'found' | 'lost-item' | 'found-item';

export interface AnalyzeVisionRequest {
  imagePath?: string;
  storagePath?: string;
  purpose?: VisionRequestPurpose;
}

export interface VisionAnalysisResult {
  itemName: string;
  category: string;
  brand: string | null;
  primaryColor: string;
  secondaryColors: string[];
  visibleText: string[];
  distinctiveFeatures: string[];
  physicalCharacteristics: string[];
  aiDescription: string;
  isClear: boolean;
  confidence: number;
  uncertaintyNotes: string[];
}

export interface AnalyzeVisionResponse extends VisionAnalysisResult {
  storagePath: string;
  model: string;
}
