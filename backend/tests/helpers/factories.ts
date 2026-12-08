import type { Express } from 'express';
import request from 'supertest';
import { vi } from 'vitest';
import { FoundItemModel } from '../../src/models/foundItem.model.js';
import { LostItemModel } from '../../src/models/lostItem.model.js';
import { AuthService } from '../../src/services/auth.service.js';
import type { AuthenticatedUser } from '../../src/types/auth.types.js';
import type { CreateFoundItemInput } from '../../src/types/foundItem.types.js';
import type { CreateLostItemInput } from '../../src/types/lostItem.types.js';

export function makeUser(uid: string, role: 'USER' | 'ADMIN' = 'USER'): AuthenticatedUser {
  return {
    uid,
    fullName: `User ${uid}`,
    email: `${uid}@example.com`,
    role,
    profileImageUrl: null,
    status: 'ACTIVE',
    createdAt: new Date(0).toISOString(),
    updatedAt: new Date(0).toISOString(),
  };
}

export const owner = makeUser('owner');
export const finder = makeUser('finder');
export const stranger = makeUser('stranger');
export const admin = makeUser('admin', 'ADMIN');

const users = new Map([owner, finder, stranger, admin].map((u) => [u.uid, u]));

/** Treats the Bearer token as the uid, so HTTP tests need no real Firebase Auth. */
export function installFakeAuth(): void {
  vi.spyOn(AuthService, 'verifyTokenAndLoadActiveUser').mockImplementation(async (token: string) => {
    const user = users.get(token);
    if (!user) throw new Error('bad token');
    return user;
  });
}

export function as(app: Express, uid: string) {
  const bearer = { Authorization: `Bearer ${uid}` };
  return {
    get: (url: string) => request(app).get(url).set(bearer),
    post: (url: string) => request(app).post(url).set(bearer),
    patch: (url: string) => request(app).patch(url).set(bearer),
  };
}

const hoursAgo = (h: number): Date => new Date(Date.now() - h * 3600 * 1000);

export function lostInput(overrides: Partial<CreateLostItemInput> = {}): CreateLostItemInput {
  return {
    title: 'Black Nike backpack',
    description: 'Black backpack with a laptop compartment, lost after the library closed',
    category: 'Bags',
    brand: 'Nike',
    color: 'Black',
    distinctiveFeatures: 'red keychain and torn left strap',
    lastSeenLocation: 'Central Library',
    lastSeenDate: hoursAgo(10),
    ...overrides,
  };
}

export function foundInput(overrides: Partial<CreateFoundItemInput> = {}): CreateFoundItemInput {
  return {
    title: 'Black Nike backpack',
    description: 'Black backpack with a laptop compartment, found near the library entrance',
    category: 'Bags',
    brand: 'Nike',
    color: 'Black',
    distinctiveFeatures: 'red keychain and torn left strap',
    foundLocation: 'Central Library',
    foundDate: hoursAgo(5),
    privateDetails: [
      { question: 'What is written inside the front pocket?', answer: 'Property of Rahul Sharma' },
      { question: 'Which brand is the water bottle inside?', answer: 'Milton steel bottle' },
    ],
    ...overrides,
  };
}

export async function seedLost(userId = owner.uid, overrides: Partial<CreateLostItemInput> = {}) {
  return LostItemModel.create(userId, lostInput(overrides));
}

export async function seedFound(userId = finder.uid, overrides: Partial<CreateFoundItemInput> = {}) {
  return FoundItemModel.create(userId, foundInput(overrides));
}
