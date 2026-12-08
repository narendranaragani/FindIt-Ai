import { FieldValue } from 'firebase-admin/firestore';
import { db } from '../config/firebase.js';

const COLLECTION_NAME = 'connection_tests';

async function testFirestoreConnection(): Promise<void> {
  const collectionRef = db.collection(COLLECTION_NAME);

  const docRef = await collectionRef.add({
    message: 'FindIt AI Firestore connection successful',
    createdAt: FieldValue.serverTimestamp(),
  });

  const snapshot = await docRef.get();

  if (!snapshot.exists) {
    throw new Error(`Created document "${docRef.id}" could not be read back from "${COLLECTION_NAME}".`);
  }

  console.log('Firestore connection test succeeded.');
  console.log('Document ID:', snapshot.id);
  console.log('Document Data:', snapshot.data());
}

try {
  await testFirestoreConnection();
} catch (error) {
  console.error('Firestore connection test failed:', error);
  process.exitCode = 1;
} finally {
  await db.terminate().catch(() => undefined);
}
