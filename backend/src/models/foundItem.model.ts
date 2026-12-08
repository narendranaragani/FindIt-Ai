import {
  FieldValue,
  GrpcStatus,
  Timestamp,
  type DocumentData,
  type DocumentSnapshot,
  type UpdateData,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';
import { db } from '../config/firebase.js';
import { AppError } from '../types/errors.js';
import type {
  CreateFoundItemInput,
  FoundItemDocument,
  FoundItemPrivateDetail,
  FoundItemPrivateDetailInput,
  FoundItemStatus,
  ListFoundItemsQuery,
  PaginatedFoundItemsResult,
  UpdateFoundItemInput,
} from '../types/foundItem.types.js';

const FOUND_ITEMS_COLLECTION = 'found_items';

function isFirestoreNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return false;
  }
  const code = (error as { code: unknown }).code;
  return code === GrpcStatus.NOT_FOUND || code === 'not-found';
}

function buildPrivateDetails(inputs: FoundItemPrivateDetailInput[] | undefined): FoundItemPrivateDetail[] {
  return (inputs ?? []).map((detail) => ({
    id: `pd_${randomUUID().slice(0, 8)}`,
    question: detail.question,
    answer: detail.answer,
  }));
}

export function toFoundItemDocument(snapshot: DocumentSnapshot<DocumentData>): FoundItemDocument {
  const data = snapshot.data();
  if (!snapshot.exists || !data) {
    throw new AppError(404, `Found item not found with ID: ${snapshot.id}`, 'FOUND_ITEM_NOT_FOUND');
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
    foundLocation: data.foundLocation as string,
    foundDate: data.foundDate as Timestamp,
    imageUrls: Array.isArray(data.imageUrls) ? (data.imageUrls as string[]) : [],
    privateDetails: Array.isArray(data.privateDetails)
      ? (data.privateDetails as FoundItemPrivateDetail[])
      : [],
    status: data.status as FoundItemStatus,
    createdAt: data.createdAt as Timestamp,
    updatedAt: data.updatedAt as Timestamp,
  };
}

/**
 * Firestore data access model for the `found_items` collection.
 */
export class FoundItemModel {
  private static collection() {
    return db.collection(FOUND_ITEMS_COLLECTION);
  }

  /**
   * Creates a found item document with an auto-generated Firestore ID and default `AVAILABLE` status.
   */
  static async create(userId: string, input: CreateFoundItemInput): Promise<FoundItemDocument> {
    const docRef = this.collection().doc();
    const record: WithFieldValue<FoundItemDocument> = {
      id: docRef.id,
      userId,
      title: input.title,
      description: input.description,
      category: input.category,
      brand: input.brand,
      color: input.color,
      distinctiveFeatures: input.distinctiveFeatures,
      foundLocation: input.foundLocation,
      foundDate: Timestamp.fromDate(input.foundDate),
      imageUrls: [],
      privateDetails: buildPrivateDetails(input.privateDetails),
      status: 'AVAILABLE',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    await docRef.create(record);
    const createdSnapshot = await docRef.get();
    return toFoundItemDocument(createdSnapshot);
  }

  /**
   * Finds a found item by its Firestore document ID, returning null if absent.
   */
  static async findById(id: string): Promise<FoundItemDocument | null> {
    const snapshot = await this.collection().doc(id).get();
    if (!snapshot.exists) {
      return null;
    }
    return toFoundItemDocument(snapshot);
  }

  /**
   * Lists found items with pagination and optional category, status, and userId filtering.
   */
  static async findAll(query: ListFoundItemsQuery): Promise<PaginatedFoundItemsResult> {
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
        items: docsSnapshot.docs.map((doc) => toFoundItemDocument(doc)),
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
    let items = snapshot.docs.map((doc) => toFoundItemDocument(doc));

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
   * Updates editable found item fields and refreshes `updatedAt`.
   */
  static async update(id: string, input: UpdateFoundItemInput): Promise<FoundItemDocument> {
    const updates: UpdateData<FoundItemDocument> = {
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
    if (input.privateDetails !== undefined) {
      updates.privateDetails = buildPrivateDetails(input.privateDetails);
    }
    if (input.foundLocation !== undefined) updates.foundLocation = input.foundLocation;
    if (input.foundDate !== undefined) {
      updates.foundDate = Timestamp.fromDate(input.foundDate);
    }

    const docRef = this.collection().doc(id);
    try {
      await docRef.update(updates);
    } catch (error) {
      if (isFirestoreNotFound(error)) {
        throw new AppError(404, `Found item not found with ID: ${id}`, 'FOUND_ITEM_NOT_FOUND');
      }
      throw error;
    }

    const updatedSnapshot = await docRef.get();
    return toFoundItemDocument(updatedSnapshot);
  }

  /**
   * Deletes a found item document by ID, throwing 404 if it does not exist.
   */
  static async delete(id: string): Promise<void> {
    const docRef = this.collection().doc(id);
    try {
      await docRef.delete({ exists: true });
    } catch (error) {
      if (isFirestoreNotFound(error)) {
        throw new AppError(404, `Found item not found with ID: ${id}`, 'FOUND_ITEM_NOT_FOUND');
      }
      throw error;
    }
  }
}
