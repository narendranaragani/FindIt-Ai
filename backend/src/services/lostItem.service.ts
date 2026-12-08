import { VisionAgentService } from '../agents/vision/vision.service.js';
import type { AnalyzeVisionResponse } from '../agents/vision/vision.types.js';
import { MatchingService } from '../agents/matching/matching.service.js';
import type { MatchResponse } from '../agents/matching/matching.types.js';
import { LostItemModel } from '../models/lostItem.model.js';
import type { AuthenticatedUser } from '../types/auth.types.js';
import { AppError } from '../types/errors.js';
import type {
  CreateLostItemInput,
  ListLostItemsQuery,
  LostItemDocument,
  LostItemResponse,
  UpdateLostItemInput,
} from '../types/lostItem.types.js';
import type { PaginationMeta } from '../types/user.types.js';

export interface PaginatedLostItemsResponse {
  items: LostItemResponse[];
  pagination: PaginationMeta;
}

function toLostItemResponse(doc: LostItemDocument): LostItemResponse {
  return {
    id: doc.id,
    userId: doc.userId,
    title: doc.title,
    description: doc.description,
    category: doc.category,
    brand: doc.brand,
    color: doc.color,
    distinctiveFeatures: doc.distinctiveFeatures,
    lastSeenLocation: doc.lastSeenLocation,
    lastSeenDate: doc.lastSeenDate.toDate().toISOString(),
    imageUrls: doc.imageUrls,
    status: doc.status,
    createdAt: doc.createdAt.toDate().toISOString(),
    updatedAt: doc.updatedAt.toDate().toISOString(),
  };
}

function assertCanManageLostItem(item: LostItemDocument, actor: AuthenticatedUser): void {
  if (item.userId !== actor.uid && actor.role !== 'ADMIN') {
    throw new AppError(
      403,
      'You do not have permission to modify this lost item report',
      'FORBIDDEN'
    );
  }
}

/**
 * Business logic for lost item reporting, listing, ownership enforcement, and management.
 */
export class LostItemService {
  /**
   * Creates a new lost item report owned by the authenticated user.
   */
  static async createLostItem(
    userId: string,
    input: CreateLostItemInput
  ): Promise<{ item: LostItemResponse; matches: MatchResponse[]; visionAnalysis: AnalyzeVisionResponse | null }> {
    const { imagePath, ...reportInput } = input;
    const created = await LostItemModel.create(userId, reportInput);

    // Optional, best-effort image analysis. It is returned alongside the report and never
    // overwrites what the user submitted.
    const visionAnalysis = imagePath
      ? await VisionAgentService.analyzeSafely(imagePath, userId)
      : null;

    let matches: MatchResponse[] = [];
    try {
      matches = await MatchingService.findMatchesForLostItem(created);
    } catch (error) {
      console.error(
        '[LostItemService] Auto-matching failed gracefully:',
        error instanceof Error ? error.message : 'Unknown error'
      );
    }

    return { item: toLostItemResponse(created), matches, visionAnalysis };
  }

  /**
   * Lists lost item reports with pagination and optional filtering.
   */
  static async listLostItems(query: ListLostItemsQuery): Promise<PaginatedLostItemsResponse> {
    const result = await LostItemModel.findAll(query);
    return {
      items: result.items.map(toLostItemResponse),
      pagination: result.pagination,
    };
  }

  /**
   * Retrieves a single lost item report by ID, throwing 404 if not found.
   */
  static async getLostItemById(id: string): Promise<LostItemResponse> {
    const item = await LostItemModel.findById(id);
    if (!item) {
      throw new AppError(404, `Lost item not found with ID: ${id}`, 'LOST_ITEM_NOT_FOUND');
    }
    return toLostItemResponse(item);
  }

  /**
   * Updates an existing lost item report if the actor is the owner or an ADMIN.
   */
  static async updateLostItem(
    id: string,
    input: UpdateLostItemInput,
    actor: AuthenticatedUser
  ): Promise<LostItemResponse> {
    const existing = await LostItemModel.findById(id);
    if (!existing) {
      throw new AppError(404, `Lost item not found with ID: ${id}`, 'LOST_ITEM_NOT_FOUND');
    }

    assertCanManageLostItem(existing, actor);

    const updated = await LostItemModel.update(id, input);
    return toLostItemResponse(updated);
  }

  /**
   * Deletes an existing lost item report if the actor is the owner or an ADMIN.
   */
  static async deleteLostItem(id: string, actor: AuthenticatedUser): Promise<void> {
    const existing = await LostItemModel.findById(id);
    if (!existing) {
      throw new AppError(404, `Lost item not found with ID: ${id}`, 'LOST_ITEM_NOT_FOUND');
    }

    assertCanManageLostItem(existing, actor);
    await LostItemModel.delete(id);
  }
}
