import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { db } from '../config/firebase.js';
import { UserModel } from '../models/user.model.js';
import { AppError } from '../types/errors.js';
import type { UpdateUserProfileInput } from '../types/user.types.js';

const USERS_COLLECTION = 'users';

async function runUserModelTests(): Promise<void> {
  const testUid = `test-user-${randomUUID()}`;
  let documentCreated = false;

  console.log(`Starting UserModel test with temporary UID: ${testUid}`);

  try {
    // 1 & 2. Create user and verify default role (USER) and status (ACTIVE)
    const createdUser = await UserModel.create(testUid, {
      fullName: 'FindIt Test User',
      email: 'FindIt.Test.User@Example.COM',
    });
    documentCreated = true;

    assert.equal(createdUser.uid, testUid);
    assert.equal(createdUser.fullName, 'FindIt Test User');
    assert.equal(createdUser.email, 'findit.test.user@example.com');
    assert.equal(createdUser.role, 'USER');
    assert.equal(createdUser.status, 'ACTIVE');
    assert.equal(createdUser.profileImageUrl, null);
    console.log('1-2. PASS: User created with default role=USER and status=ACTIVE.');

    // 3. Retrieve user using findById()
    const fetchedUser = await UserModel.findById(testUid);
    assert.ok(fetchedUser, 'Expected findById() to return the created user');
    assert.equal(fetchedUser.uid, testUid);
    assert.equal(fetchedUser.role, 'USER');
    assert.equal(fetchedUser.status, 'ACTIVE');
    console.log('3. PASS: User retrieved via findById().');

    // 4. Update fullName using updateProfile()
    const updatedUser = await UserModel.updateProfile(testUid, {
      fullName: 'FindIt Updated User',
    });
    assert.equal(updatedUser.fullName, 'FindIt Updated User');
    assert.equal(updatedUser.role, 'USER');
    assert.equal(updatedUser.status, 'ACTIVE');
    console.log('4. PASS: fullName updated via updateProfile().');

    // 5. Verify restricted field updates (e.g. role: ADMIN) are rejected
    await assert.rejects(
      async () =>
        UserModel.updateProfile(testUid, {
          fullName: 'Escalation Attempt',
          role: 'ADMIN',
        } as UpdateUserProfileInput),
      (error: unknown) => {
        assert.ok(error instanceof AppError, 'Expected AppError when updating restricted fields');
        assert.equal(error.statusCode, 400);
        assert.equal(error.code, 'RESTRICTED_FIELD_UPDATE');
        return true;
      }
    );
    const afterRejectedUpdate = await UserModel.findById(testUid);
    assert.ok(afterRejectedUpdate);
    assert.equal(afterRejectedUpdate.role, 'USER');
    assert.equal(afterRejectedUpdate.fullName, 'FindIt Updated User');
    console.log('5. PASS: Restricted field update (role: ADMIN) rejected.');

    // 6 & 7. Disable user using updateStatus() and verify status is DISABLED
    const disabledUser = await UserModel.updateStatus(testUid, 'DISABLED');
    assert.equal(disabledUser.status, 'DISABLED');
    const fetchedDisabledUser = await UserModel.findById(testUid);
    assert.ok(fetchedDisabledUser);
    assert.equal(fetchedDisabledUser.status, 'DISABLED');
    console.log('6-7. PASS: User disabled via updateStatus() and verified as DISABLED.');

    // 8. Delete the temporary Firestore test document
    await db.collection(USERS_COLLECTION).doc(testUid).delete();
    documentCreated = false;
    const afterDelete = await UserModel.findById(testUid);
    assert.equal(afterDelete, null);
    console.log('8. PASS: Temporary test document deleted and verified removed.');

    console.log('All UserModel tests passed.');
  } finally {
    if (documentCreated) {
      console.log(`Cleaning up temporary test document: ${testUid}`);
      await db.collection(USERS_COLLECTION).doc(testUid).delete().catch((cleanupError) => {
        console.error('Failed to clean up temporary test document:', cleanupError);
      });
    }
    await db.terminate().catch(() => undefined);
  }
}

try {
  await runUserModelTests();
} catch (error) {
  console.error('UserModel test failed:', error);
  process.exitCode = 1;
}
