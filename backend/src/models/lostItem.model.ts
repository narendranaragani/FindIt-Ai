import {
  FieldValue,
  GrpcStatus,
  Timestamp,
  type DocumentData,
  type DocumentSnapshot,
  type UpdateData,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';
import { AppError } from '../types/errors.js';
import type {
  CreateLostItemInput,
  ListLostItemsQuery,
  LostItemDocument,
  LostItemStatus,
  PaginatedLostItemsResult,
  UpdateLostItemInput,
} from '../types/lostItem.types.js';

const LOST_ITEMS_COLLECTION = 'lost_items';

function isFirestoreNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const code = (error as { code: unknown }).code;
  return code === GrpcStatus.NOT_FOUND || code === 'not-found';
}

function toLostItemDocument(snapshot: DocumentSnapshot<DocumentData>): LostItemDocument {
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new AppError(404, `Lost item not found with ID: ${snapshot.id}`, 'LOST_ITEM_NOT_FOUND');
  }

  return {
    id: snapshot.id,
    userId: data.userId as string,
    title: data.title as string,
    description: data.description as string,
    category: data.category as string,
    brand: (data.brand as string | null | undefined) ?? null,
    color: data.color as string,
    distinctiveFeatures: (data.distinctiveFeatures as string | null | undefined) ?? null,
    lastSeenLocation: data.lastSeenLocation as string,
    lastSeenDate: data.lastSeenDate as Timestamp,
    imageUrls: Array.isArray(data.imageUrls) ? (data.imageUrls as string[]) : [],
    status: data.status as LostItemStatus,
    createdAt: data.createdAt as Timestamp,
    updatedAt: data.updatedAt as Timestamp,
  };
}

/**
 * Firestore data access model for the `lost_items` collection.
 */
export class LostItemModel {
  private static collection() {
    return db.collection(LOST_ITEMS_COLLECTION);
  }

  /**
   * Creates a lost item document with an auto-generated Firestore ID and default `OPEN` status.
   */
  static async create(userId: string, input: CreateLostItemInput): Promise<LostItemDocument> {
    const docRef = this.collection().doc();
    const record: WithFieldValue<LostItemDocument> = {
      id: docRef.id,
      userId,
      title: input.title,
      description: input.description,
      category: input.category,
      brand: input.brand,
      color: input.color,
      distinctiveFeatures: input.distinctiveFeatures,
      lastSeenLocation: input.lastSeenLocation,
      lastSeenDate: Timestamp.fromDate(input.lastSeenDate),
      imageUrls: [],
      status: 'OPEN',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    await docRef.create(record);
    const createdSnapshot = await docRef.get();
    return toLostItemDocument(createdSnapshot);
  }

  /**
   * Finds a lost item by its Firestore document ID, returning null if absent.
   */
  static async findById(id: string): Promise<LostItemDocument | null> {
    const snapshot = await this.collection().doc(id).get();
    if (!snapshot.exists) {
      return null;
    }
    return toLostItemDocument(snapshot);
  }

  /**
   * Lists lost items with pagination and optional category, status, and userId filtering.
   */
  static async findAll(query: ListLostItemsQuery): Promise<PaginatedLostItemsResult> {
    const { page, limit, category, status, userId } = query;
    const offset = (page - 1) * limit;

    if (!category && !status && !userId) {
      const orderedQuery = this.collection().orderBy('createdAt', 'desc');
      const [countSnapshot, docsSnapshot] = await Promise.all([
        orderedQuery.count().get(),
        orderedQuery.offset(offset).limit(limit).get(),
      ]);

      const total = countSnapshot.data().count;
      const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

      return {
        items: docsSnapshot.docs.map((doc) => toLostItemDocument(doc)),
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1 && total > 0,
        },
      };
    }

    // Use a single equality filter so Firestore does not require composite indexes.
    const firestoreQuery = userId
      ? this.collection().where('userId', '==', userId)
      : status
        ? this.collection().where('status', '==', status)
        : this.collection().where('category', '==', category as string);

    const snapshot = await firestoreQuery.get();
    let items = snapshot.docs.map((doc) => toLostItemDocument(doc));

    if (userId && status) {
      items = items.filter((item) => item.status === status);
    }
    if (category && (userId || status)) {
      items = items.filter((item) => item.category === category);
    }

    items.sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());

    const total = items.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      items: items.slice(offset, offset + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && total > 0,
      },
    };
  }

  /**
   * Updates editable lost item fields and refreshes `updatedAt`.
   */
  static async update(id: string, input: UpdateLostItemInput): Promise<LostItemDocument> {
    const updates: UpdateData<LostItemDocument> = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (input.title !== undefined) updates.title = input.title;
    if (input.description !== undefined) updates.description = input.description;
    if (input.category !== undefined) updates.category = input.category;
    if (input.brand !== undefined) updates.brand = input.brand;
    if (input.color !== undefined) updates.color = input.color;
    if (input.distinctiveFeatures !== undefined) {
      updates.distinctiveFeatures = input.distinctiveFeatures;
    }
    if (input.lastSeenLocation !== undefined) updates.lastSeenLocation = input.lastSeenLocation;
    if (input.lastSeenDate !== undefined) {
      updates.lastSeenDate = Timestamp.fromDate(input.lastSeenDate);
    }

    const docRef = this.collection().doc(id);
    try {
      await docRef.update(updates);
    } catch (error) {
      if (isFirestoreNotFound(error)) {
        throw new AppError(404, `Lost item not found with ID: ${id}`, 'LOST_ITEM_NOT_FOUND');
      }
      throw error;
    }

    const updatedSnapshot = await docRef.get();
    return toLostItemDocument(updatedSnapshot);
  }

  /**
   * Deletes a lost item document by ID, throwing 404 if it does not exist.
   */
  static async delete(id: string): Promise<void> {
    const docRef = this.collection().doc(id);
    try {
      await docRef.delete({ exists: true });
    } catch (error) {
      if (isFirestoreNotFound(error)) {
        throw new AppError(404, `Lost item not found with ID: ${id}`, 'LOST_ITEM_NOT_FOUND');
      }
      throw error;
    }
  }
}
