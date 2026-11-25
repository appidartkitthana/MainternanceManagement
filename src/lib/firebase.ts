import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  collection,
  getDocs,
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  doc,
  writeBatch,
  query,
  limit,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  INITIAL_USERS,
  MACHINE_CATEGORIES,
  DEPARTMENTS,
  INITIAL_SPARE_CATEGORIES,
  INITIAL_MACHINES,
  INITIAL_SPARE_PARTS,
  INITIAL_REPAIR_REQUESTS,
  INITIAL_WORK_ORDERS,
  INITIAL_PREVENTIVE_MAINTENANCE,
  INITIAL_MAINTENANCE_SCHEDULE,
  INITIAL_SPARE_TRANSACTIONS,
  INITIAL_NOTIFICATIONS,
  INITIAL_AUDIT_LOGS
} from '../data/mockData';

// Initialize Firebase App, Auth, and Firestore using firebase-applet-config.json
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const FIREBASE_CONFIG_INFO = {
  projectId: firebaseConfig.projectId,
  databaseId: firebaseConfig.firestoreDatabaseId,
  authDomain: firebaseConfig.authDomain,
  storageBucket: firebaseConfig.storageBucket
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Startup connection validation using getDocFromServer
 */
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

// Run startup connection check immediately
testConnection();

/**
 * Detailed connection test for UI status & diagnostics
 */
export async function testFirebaseConnection(): Promise<{
  connected: boolean;
  latencyMs: number;
  collectionsFound: string[];
  projectId: string;
  databaseId: string;
  error?: string;
}> {
  const start = Date.now();
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    const collectionsToCheck = [
      'users',
      'categories',
      'departments',
      'machines',
      'parts',
      'repair_requests',
      'work_orders',
      'pm_plans',
      'pm_schedules',
      'spare_transactions',
      'notifications',
      'notification_logs',
      'audit_logs',
      'app_settings',
    ];

    const checks = await Promise.all(
      collectionsToCheck.map(async (colName) => {
        try {
          const snap = await getDocs(query(collection(db, colName), limit(1)));
          return snap.empty ? null : colName;
        } catch {
          return null;
        }
      })
    );

    const collectionsFound = checks.filter((c): c is string => Boolean(c));
    return {
      connected: true,
      latencyMs: Date.now() - start,
      collectionsFound,
      projectId: firebaseConfig.projectId,
      databaseId: firebaseConfig.firestoreDatabaseId,
    };
  } catch (err: any) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      collectionsFound: [],
      projectId: firebaseConfig.projectId,
      databaseId: firebaseConfig.firestoreDatabaseId,
      error: err?.message || 'Firebase connection failed',
    };
  }
}

/**
 * Firestore Helper to recursively sanitize objects and eliminate `undefined` fields,
 * which Firestore setDoc rejects with "Unsupported field value: undefined".
 */
export function cleanFirestoreData<T>(data: T): T {
  if (data === null || data === undefined) {
    return null as any;
  }
  if (Array.isArray(data)) {
    return data.map((item) => cleanFirestoreData(item)) as any;
  }
  if (typeof data === 'object' && !(data instanceof Date)) {
    const cleaned: Record<string, any> = {};
    for (const [key, val] of Object.entries(data)) {
      if (val !== undefined) {
        cleaned[key] = cleanFirestoreData(val);
      }
    }
    return cleaned as any;
  }
  return data;
}

/**
 * Seeding helper to populate Firebase Firestore with default industrial data on first launch
 */
export async function seedDatabaseIfEmpty(): Promise<void> {
  try {
    const seedCollection = async <T extends { id: string }>(collectionName: string, items: T[]) => {
      const colRef = collection(db, collectionName);
      const snap = await getDocs(query(colRef, limit(1)));
      if (snap.empty && items.length > 0) {
        const batch = writeBatch(db);
        items.forEach((item) => {
          const ref = doc(colRef, item.id);
          batch.set(ref, cleanFirestoreData(item));
        });
        await batch.commit();
      }
    };

    await Promise.all([
      seedCollection('users', INITIAL_USERS),
      seedCollection('categories', MACHINE_CATEGORIES),
      seedCollection('departments', DEPARTMENTS),
      seedCollection('machines', INITIAL_MACHINES),
      seedCollection('parts', INITIAL_SPARE_PARTS),
      seedCollection('repair_requests', INITIAL_REPAIR_REQUESTS),
      seedCollection('work_orders', INITIAL_WORK_ORDERS),
      seedCollection('pm_plans', INITIAL_PREVENTIVE_MAINTENANCE),
      seedCollection('pm_schedules', INITIAL_MAINTENANCE_SCHEDULE),
      seedCollection('spare_transactions', INITIAL_SPARE_TRANSACTIONS),
      seedCollection('audit_logs', INITIAL_AUDIT_LOGS),
      seedCollection('notifications', INITIAL_NOTIFICATIONS),
    ]);

    // Seed default spare_categories setting document if empty
    const spareCatRef = doc(db, 'app_settings', 'spare_categories');
    const spareCatSnap = await getDoc(spareCatRef);
    if (!spareCatSnap.exists()) {
      await setDoc(spareCatRef, {
        id: 'spare_categories',
        items: INITIAL_SPARE_CATEGORIES,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedDatabaseIfEmpty');
  }
}

/**
 * Push / Upsert full dataset into Firestore (for manual sync / seed trigger)
 */
export async function syncAllToFirestore(payload: {
  users?: any[];
  categories?: any[];
  departments?: any[];
  machines?: any[];
  repairRequests?: any[];
  workOrders?: any[];
  spareParts?: any[];
  pmPlans?: any[];
  pmSchedules?: any[];
  transactions?: any[];
  spareCategories?: string[];
}): Promise<{ success: boolean; syncedCounts: Record<string, number>; errors: string[] }> {
  const syncedCounts: Record<string, number> = {};
  const errors: string[] = [];

  const upsertList = async (colName: string, items?: any[]) => {
    if (!items || items.length === 0) return;
    try {
      const batch = writeBatch(db);
      items.forEach((item) => {
        if (item?.id) {
          batch.set(doc(db, colName, item.id), cleanFirestoreData(item), { merge: true });
        }
      });
      await batch.commit();
      syncedCounts[colName] = items.length;
    } catch (err: any) {
      errors.push(`${colName}: ${err?.message || 'Sync error'}`);
    }
  };

  await Promise.all([
    upsertList('users', payload.users),
    upsertList('categories', payload.categories),
    upsertList('departments', payload.departments),
    upsertList('machines', payload.machines),
    upsertList('repair_requests', payload.repairRequests),
    upsertList('work_orders', payload.workOrders),
    upsertList('parts', payload.spareParts),
    upsertList('pm_plans', payload.pmPlans),
    upsertList('pm_schedules', payload.pmSchedules),
    upsertList('spare_transactions', payload.transactions),
  ]);

  if (payload.spareCategories && payload.spareCategories.length > 0) {
    try {
      await setDoc(doc(db, 'app_settings', 'spare_categories'), {
        id: 'spare_categories',
        items: payload.spareCategories,
      });
      syncedCounts['app_settings/spare_categories'] = payload.spareCategories.length;
    } catch (err: any) {
      errors.push(`spare_categories: ${err?.message || 'Sync error'}`);
    }
  }

  return {
    success: errors.length === 0,
    syncedCounts,
    errors,
  };
}

/**
 * Firestore Helper to load a full collection
 */
export async function loadCollection<T>(collectionName: string): Promise<T[]> {
  try {
    const colRef = collection(db, collectionName);
    const snap = await getDocs(colRef);
    const items: T[] = [];
    snap.forEach((d) => {
      items.push(d.data() as T);
    });
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, collectionName);
  }
}

/**
 * Real-time onSnapshot listener for a Firestore collection
 */
export function subscribeCollection<T>(
  collectionName: string,
  onData: (items: T[]) => void
): Unsubscribe {
  const colRef = collection(db, collectionName);
  return onSnapshot(
    colRef,
    (snapshot) => {
      const items: T[] = [];
      snapshot.forEach((d) => {
        items.push(d.data() as T);
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, collectionName);
    }
  );
}

/**
 * Real-time onSnapshot listener for a single Firestore document
 */
export function subscribeDocument<T>(
  collectionName: string,
  docId: string,
  onData: (item: T | null) => void
): Unsubscribe {
  const path = `${collectionName}/${docId}`;
  const docRef = doc(db, collectionName, docId);
  return onSnapshot(
    docRef,
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as T) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

/**
 * Firestore Helper to save an individual document
 */
export async function saveDocument<T extends { id: string }>(
  collectionName: string,
  item: T
): Promise<void> {
  const path = `${collectionName}/${item.id}`;
  try {
    const docRef = doc(db, collectionName, item.id);
    const sanitized = cleanFirestoreData(item);
    await setDoc(docRef, sanitized);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Firestore Helper to save a settings document inside app_settings
 */
export async function saveAppSetting<T extends Record<string, any>>(
  settingId: string,
  data: T
): Promise<void> {
  const path = `app_settings/${settingId}`;
  try {
    const docRef = doc(db, 'app_settings', settingId);
    const sanitized = cleanFirestoreData({ ...data, id: settingId });
    await setDoc(docRef, sanitized);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Firestore Helper to load a settings document from app_settings
 */
export async function loadAppSetting<T>(settingId: string): Promise<T | null> {
  const path = `app_settings/${settingId}`;
  try {
    const docRef = doc(db, 'app_settings', settingId);
    const snap = await getDoc(docRef);
    return snap.exists() ? (snap.data() as T) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

/**
 * Firestore Helper to delete an individual document
 */
export async function deleteDocument(collectionName: string, id: string): Promise<void> {
  const path = `${collectionName}/${id}`;
  try {
    const docRef = doc(db, collectionName, id);
    await deleteDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
