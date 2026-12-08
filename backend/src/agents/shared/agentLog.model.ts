import {
  FieldValue,
  type DocumentData,
  type DocumentSnapshot,
  type Timestamp,
  type WithFieldValue,
} from 'firebase-admin/firestore';
import { db } from '../../config/firebase.js';
import type {
  AgentLogDocument,
  AgentLogStatus,
  AgentType,
  CreateAgentLogInput,
  ListAgentLogsQuery,
  PaginatedAgentLogsResult,
} from './agentLog.types.js';

const AGENT_LOGS_COLLECTION = 'agent_logs';

function toAgentLogDocument(snapshot: DocumentSnapshot<DocumentData>): AgentLogDocument {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    agentType: data.agentType as AgentType,
    action: data.action as string,
    status: data.status as AgentLogStatus,
    relatedEntityId: data.relatedEntityId as string,
    durationMs: typeof data.durationMs === 'number' ? data.durationMs : 0,
    errorCode: (data.errorCode as string | null | undefined) ?? null,
    createdAt: data.createdAt as Timestamp,
  };
}

/**
 * Firestore model for the `agent_logs` collection.
 */
export class AgentLogModel {
  private static collection() {
    return db.collection(AGENT_LOGS_COLLECTION);
  }

  static async create(input: CreateAgentLogInput): Promise<void> {
    const docRef = this.collection().doc();
    const record: WithFieldValue<AgentLogDocument> = {
      id: docRef.id,
      agentType: input.agentType,
      action: input.action,
      status: input.status,
      relatedEntityId: input.relatedEntityId,
      durationMs: Math.max(0, Math.round(input.durationMs ?? 0)),
      errorCode: input.errorCode ?? null,
      createdAt: FieldValue.serverTimestamp(),
    };

    await docRef.create(record);
  }

  static async findAll(query: ListAgentLogsQuery): Promise<PaginatedAgentLogsResult> {
    const { page, limit, agentType, status } = query;
    const offset = (page - 1) * limit;

    if (!agentType && !status) {
      const orderedQuery = this.collection().orderBy('createdAt', 'desc');
      const [countSnapshot, docsSnapshot] = await Promise.all([
        orderedQuery.count().get(),
        orderedQuery.offset(offset).limit(limit).get(),
      ]);

      const total = countSnapshot.data().count;
      const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

      return {
        logs: docsSnapshot.docs.map((doc) => toAgentLogDocument(doc)),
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

    const firestoreQuery = agentType
      ? this.collection().where('agentType', '==', agentType)
      : this.collection().where('status', '==', status as AgentLogStatus);

    const snapshot = await firestoreQuery.get();
    let logs = snapshot.docs.map((doc) => toAgentLogDocument(doc));

    if (agentType && status) {
      logs = logs.filter((log) => log.status === status);
    }

    logs.sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());

    const total = logs.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      logs: logs.slice(offset, offset + limit),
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
}
