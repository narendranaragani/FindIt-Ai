import { VisionAgentService } from '../agents/vision/vision.service.js';
import type { AnalyzeVisionResponse } from '../agents/vision/vision.types.js';
import { MatchingService } from '../agents/matching/matching.service.js';
import type { MatchResponse } from '../agents/matching/matching.types.js';
import { FoundItemModel } from '../models/foundItem.model.js';
import type { AuthenticatedUser } from '../types/auth.types.js';
import { AppError } from '../types/errors.js';
import type {
  CreateFoundItemInput,
  FoundItemDocument,
  FoundItemResponse,
  ListFoundItemsQuery,
  UpdateFoundItemInput,
} from '../types/foundItem.types.js';
import type { PaginationMeta } from '../types/user.types.js';

export interface PaginatedFoundItemsResponse {
  items: FoundItemResponse[];
  pagination: PaginationMeta;
}

function toFoundItemResponse(doc: FoundItemDocument): FoundItemResponse {
  return {
    id: doc.id,
    userId: doc.userId,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    brand: doc.brand,
    color: doc.color,
    distinctiveFeatures: doc.distinctiveFeatures,
    foundLocation: doc.foundLocation,
    foundDate: doc.foundDate.toDate().toISOString(),
    imageUrls: doc.imageUrls,
    status: doc.status,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

function assertCanManageFoundItem(item: FoundItemDocument, actor: AuthenticatedUser): void {
  if (item.userId !== actor.uid && actor.role !== 'ADMIN') {
    throw new AppError(
      403,
      'You do not have permission to modify this found item report',
      'FORBIDDEN'
    );
  }
}

/**
 * Business logic for found item reporting, listing, ownership enforcement, and management.
 */
export class FoundItemService {
  /**
   * Creates a new found item report owned by the authenticated user.
   */
  static async createFoundItem(
    userId: string,
    input: CreateFoundItemInput
  ): Promise<{ item: FoundItemResponse; matches: MatchResponse[]; visionAnalysis: AnalyzeVisionResponse | null }> {
    const { imagePath, ...reportInput } = input;
    const created = await FoundItemModel.create(userId, reportInput);

    // Optional, best-effort image analysis. It is returned alongside the report and never
    // overwrites what the user submitted.
    const visionAnalysis = imagePath
      ? await VisionAgentService.analyzeSafely(imagePath, userId)
      : null;

    let matches: MatchResponse[] = [];
    try {
      matches = await MatchingService.findMatchesForFoundItem(created);
    } catch (error) {
      console.error(
        '[FoundItemService] Auto-matching failed gracefully:',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }

    return { item: toFoundItemResponse(created), matches, visionAnalysis };
  }

  /**
   * Lists found item reports with pagination and optional filtering.
   */
  static async listFoundItems(query: ListFoundItemsQuery): Promise<PaginatedFoundItemsResponse> {
    const result = await FoundItemModel.findAll(query);
    return {
      items: result.items.map(toFoundItemResponse),
      pagination: result.pagination,
    };
  }

  /**
   * Retrieves a single found item report by ID, throwing 404 if not found.
   */
  static async getFoundItemById(id: string): Promise<FoundItemResponse> {
    const item = await FoundItemModel.findById(id);
    if (!item) {
      throw new AppError(404, `Found item not found with ID: ${id}`, 'FOUND_ITEM_NOT_FOUND');
    }
    return toFoundItemResponse(item);
  }

  /**
   * Updates an existing found item report if the actor is the owner or an ADMIN.
   */
  static async updateFoundItem(
    id: string,
    input: UpdateFoundItemInput,
    actor: AuthenticatedUser
  ): Promise<FoundItemResponse> {
    const existing = await FoundItemModel.findById(id);
    if (!existing) {
      throw new AppError(404, `Found item not found with ID: ${id}`, 'FOUND_ITEM_NOT_FOUND');
    }

    assertCanManageFoundItem(existing, actor);

    const updated = await FoundItemModel.update(id, input);
    return toFoundItemResponse(updated);
  }

  /**
   * Deletes an existing found item report if the actor is the owner or an ADMIN.
   */
  static async deleteFoundItem(id: string, actor: AuthenticatedUser): Promise<void> {
    const existing = await FoundItemModel.findById(id);
    if (!existing) {
      throw new AppError(404, `Found item not found with ID: ${id}`, 'FOUND_ITEM_NOT_FOUND');
    }

    assertCanManageFoundItem(existing, actor);
    await FoundItemModel.delete(id);
  }
}
