import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { Project, ProjectCategory, ProjectStageKey } from '../types/office';
import {
  formatFirebaseAuthError,
  formatFirestoreSyncError,
  FormattedAuthError,
  sanitizeFirestoreDocId,
  sanitizeStoreSlug,
  sortByTimestampDesc,
} from './firebaseHelpers';

export { formatFirebaseAuthError, formatFirestoreSyncError, sanitizeStoreSlug };
export type { FormattedAuthError };

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
auth.useDeviceLanguage();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied on /test/connection still proves live connectivity
    return true;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export interface PersistedLynkTransaction {
  id: string;
  ownerId: string;
  referenceId: string;
  productTitle: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  amount: number;
  paymentMethod: string;
  source: 'lynk_webhook' | 'simulator';
  verifiedSignature: boolean;
  supportStatus: 'pending' | 'auto_replied' | 'resolved';
  autoReplyText: string;
  receivedAt: string;
}

export interface StoreIntegrationSettings {
  storeSlug: string;
  autoSupportReply: boolean;
  autoOptimize: boolean;
  whatsappTemplate: string;
}

export async function saveLynkTransactionToFirestore(
  userId: string,
  tx: Omit<PersistedLynkTransaction, 'ownerId'>
): Promise<void> {
  const txId = sanitizeFirestoreDocId(tx.referenceId || tx.id, 'tx');
  const path = `users/${userId}/transactions/${txId}`;
  const ref = doc(db, 'users', userId, 'transactions', txId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      return;
    }
    const cleanTitle = (tx.productTitle || '').trim().slice(0, 160);
    const cleanBuyer = (tx.buyerName || '').trim().slice(0, 120);
    await setDoc(ref, {
      ownerId: userId,
      referenceId: txId,
      productTitle: cleanTitle.length >= 2 ? cleanTitle : 'Produk Digital Lynk.id',
      buyerName: cleanBuyer.length >= 1 ? cleanBuyer : 'Pembeli Lynk.id',
      buyerEmail: (tx.buyerEmail || '').trim().slice(0, 160),
      buyerPhone: (tx.buyerPhone || '').trim().slice(0, 32),
      amount: Math.min(1_000_000_000, Math.max(0, Math.round(tx.amount))),
      paymentMethod: ((tx.paymentMethod || '').trim() || 'QRIS').slice(0, 40),
      source: tx.source === 'lynk_webhook' ? 'lynk_webhook' : 'simulator',
      verifiedSignature: Boolean(tx.verifiedSignature),
      supportStatus:
        tx.supportStatus === 'resolved' || tx.supportStatus === 'pending'
          ? tx.supportStatus
          : 'auto_replied',
      autoReplyText: (tx.autoReplyText || '').slice(0, 1000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markTransactionResolvedInFirestore(
  userId: string,
  txId: string,
  autoReplyText: string
): Promise<void> {
  const cleanId = sanitizeFirestoreDocId(txId, 'tx');
  const path = `users/${userId}/transactions/${cleanId}`;
  const ref = doc(db, 'users', userId, 'transactions', cleanId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return;
    }
    if (snap.data()?.supportStatus === 'resolved') {
      return;
    }
    await updateDoc(ref, {
      supportStatus: 'resolved',
      autoReplyText: (autoReplyText || '').slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserTransactions(
  userId: string,
  onData: (items: PersistedLynkTransaction[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${userId}/transactions`;
  // Query filters only on ownerId (no composite index required); newest-first sorting runs in JS.
  const q = query(
    collection(db, 'users', userId, 'transactions'),
    where('ownerId', '==', userId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => {
        const data = d.data();
        const createdMs =
          data.createdAt && typeof data.createdAt.toMillis === 'function'
            ? data.createdAt.toMillis()
            : Date.now();
        const createdIso =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date(createdMs).toISOString();
        return {
          createdMs,
          item: {
            id: d.id,
            ownerId: String(data.ownerId ?? userId),
            referenceId: String(data.referenceId ?? d.id),
            productTitle: String(data.productTitle ?? ''),
            buyerName: String(data.buyerName ?? ''),
            buyerEmail: String(data.buyerEmail ?? ''),
            buyerPhone: String(data.buyerPhone ?? ''),
            amount: Number(data.amount ?? 0),
            paymentMethod: String(data.paymentMethod ?? 'QRIS'),
            source: (data.source === 'lynk_webhook' ? 'lynk_webhook' : 'simulator') as
              | 'lynk_webhook'
              | 'simulator',
            verifiedSignature: Boolean(data.verifiedSignature),
            supportStatus: (data.supportStatus === 'resolved' || data.supportStatus === 'pending'
              ? data.supportStatus
              : 'auto_replied') as 'pending' | 'auto_replied' | 'resolved',
            autoReplyText: String(data.autoReplyText ?? ''),
            receivedAt: createdIso,
          },
        };
      });
      const sorted = sortByTimestampDesc(rows, (r) => r.createdMs).map((r) => r.item);
      onData(sorted);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (structuredErr) {
        if (onError) {
          onError(structuredErr instanceof Error ? structuredErr : new Error(String(structuredErr)));
        } else {
          throw structuredErr;
        }
      }
    }
  );
}

export async function saveProjectToFirestore(
  userId: string,
  project: Project
): Promise<void> {
  const projectId = sanitizeFirestoreDocId(project.id, 'proj');
  const path = `users/${userId}/projects/${projectId}`;
  const ref = doc(db, 'users', userId, 'projects', projectId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      return;
    }
    const cleanTitle = (project.title || '').trim().slice(0, 160);
    const cleanSlug = (project.lynkSlug || '').trim().slice(0, 160);
    await setDoc(ref, {
      ownerId: userId,
      title: cleanTitle.length >= 3 ? cleanTitle : 'Proyek Digital Lynk.id',
      lynkSlug: cleanSlug.length >= 3 ? cleanSlug : 'lynk.id/produk-digital',
      category: project.category,
      price: Math.min(1_000_000_000, Math.max(10000, Math.round(project.price))),
      targetSales: Math.min(1_000_000, Math.max(10, Math.round(project.targetSales))),
      currentSales: Math.min(1_000_000, Math.max(0, Math.round(project.currentSales))),
      currentStage: project.currentStage,
      priority: project.priority,
      curationProgress: Math.min(100, Math.max(0, Math.round(project.stages.curation))),
      marketingProgress: Math.min(100, Math.max(0, Math.round(project.stages.marketing))),
      transactionsProgress: Math.min(100, Math.max(0, Math.round(project.stages.transactions))),
      supportProgress: Math.min(100, Math.max(0, Math.round(project.stages.support))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserProjects(
  userId: string,
  onData: (projects: Project[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${userId}/projects`;
  // Query filters only on ownerId (no composite index required); newest-first sorting runs in JS.
  const q = query(
    collection(db, 'users', userId, 'projects'),
    where('ownerId', '==', userId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => {
        const data = d.data();
        const createdMs =
          data.createdAt && typeof data.createdAt.toMillis === 'function'
            ? data.createdAt.toMillis()
            : Date.now();
        const createdAt =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString().slice(0, 10)
            : new Date(createdMs).toISOString().slice(0, 10);
        return {
          createdMs,
          project: {
            id: d.id,
            title: String(data.title ?? ''),
            lynkSlug: String(data.lynkSlug ?? ''),
            category: (data.category as ProjectCategory) ?? 'E-Book',
            price: Number(data.price ?? 99000),
            targetSales: Number(data.targetSales ?? 100),
            currentSales: Number(data.currentSales ?? 0),
            currentStage: (data.currentStage as ProjectStageKey | 'completed') ?? 'curation',
            stages: {
              curation: Number(data.curationProgress ?? 0),
              marketing: Number(data.marketingProgress ?? 0),
              transactions: Number(data.transactionsProgress ?? 0),
              support: Number(data.supportProgress ?? 0),
            },
            priority: (data.priority === 'Tinggi' ? 'Tinggi' : 'Normal') as 'Tinggi' | 'Normal',
            createdAt,
          },
        };
      });
      const sorted = sortByTimestampDesc(rows, (r) => r.createdMs).map((r) => r.project);
      onData(sorted);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (structuredErr) {
        if (onError) {
          onError(structuredErr instanceof Error ? structuredErr : new Error(String(structuredErr)));
        } else {
          throw structuredErr;
        }
      }
    }
  );
}

export async function saveStoreIntegrationToFirestore(
  userId: string,
  settings: StoreIntegrationSettings
): Promise<void> {
  const path = `users/${userId}/settings/lynk`;
  const cleanSlug = sanitizeStoreSlug(settings.storeSlug);
  try {
    const ref = doc(db, 'users', userId, 'settings', 'lynk');
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        storeSlug: cleanSlug,
        autoSupportReply: Boolean(settings.autoSupportReply),
        autoOptimize: Boolean(settings.autoOptimize),
        whatsappTemplate: (settings.whatsappTemplate || '').slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        storeSlug: cleanSlug,
        autoSupportReply: Boolean(settings.autoSupportReply),
        autoOptimize: Boolean(settings.autoOptimize),
        whatsappTemplate: (settings.whatsappTemplate || '').slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getStoreIntegrationFromFirestore(
  userId: string
): Promise<StoreIntegrationSettings | null> {
  const path = `users/${userId}/settings/lynk`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'settings', 'lynk'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      storeSlug: sanitizeStoreSlug(String(data.storeSlug ?? 'kantorlynk')),
      autoSupportReply: Boolean(data.autoSupportReply ?? true),
      autoOptimize: Boolean(data.autoOptimize ?? true),
      whatsappTemplate: String(data.whatsappTemplate ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
