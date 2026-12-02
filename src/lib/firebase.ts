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
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { Project, ProjectCategory, ProjectStageKey } from '../types/office';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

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

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 80);
  return cleaned.length >= 3 ? cleaned : `id-${Date.now()}`;
}

export async function saveLynkTransactionToFirestore(
  userId: string,
  tx: Omit<PersistedLynkTransaction, 'ownerId'>
): Promise<void> {
  const txId = sanitizeDocId(tx.referenceId || tx.id);
  const path = `users/${userId}/transactions/${txId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'transactions', txId), {
      ownerId: userId,
      referenceId: txId,
      productTitle: tx.productTitle.slice(0, 160),
      buyerName: tx.buyerName.slice(0, 120) || 'Pembeli Lynk.id',
      buyerEmail: tx.buyerEmail.slice(0, 160),
      buyerPhone: tx.buyerPhone.slice(0, 32),
      amount: Math.min(1_000_000_000, Math.max(0, Math.round(tx.amount))),
      paymentMethod: (tx.paymentMethod || 'QRIS').slice(0, 40),
      source: tx.source === 'lynk_webhook' ? 'lynk_webhook' : 'simulator',
      verifiedSignature: Boolean(tx.verifiedSignature),
      supportStatus: tx.supportStatus,
      autoReplyText: tx.autoReplyText.slice(0, 1000),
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
  const cleanId = sanitizeDocId(txId);
  const path = `users/${userId}/transactions/${cleanId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'transactions', cleanId), {
      supportStatus: 'resolved',
      autoReplyText: autoReplyText.slice(0, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserTransactions(
  userId: string,
  onData: (items: PersistedLynkTransaction[]) => void
): () => void {
  const path = `users/${userId}/transactions`;
  const q = query(
    collection(db, 'users', userId, 'transactions'),
    where('ownerId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows: PersistedLynkTransaction[] = snapshot.docs.map((d) => {
        const data = d.data();
        const createdIso =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? userId),
          referenceId: String(data.referenceId ?? d.id),
          productTitle: String(data.productTitle ?? ''),
          buyerName: String(data.buyerName ?? ''),
          buyerEmail: String(data.buyerEmail ?? ''),
          buyerPhone: String(data.buyerPhone ?? ''),
          amount: Number(data.amount ?? 0),
          paymentMethod: String(data.paymentMethod ?? 'QRIS'),
          source: data.source === 'lynk_webhook' ? 'lynk_webhook' : 'simulator',
          verifiedSignature: Boolean(data.verifiedSignature),
          supportStatus:
            data.supportStatus === 'resolved' || data.supportStatus === 'pending'
              ? data.supportStatus
              : 'auto_replied',
          autoReplyText: String(data.autoReplyText ?? ''),
          receivedAt: createdIso,
        };
      });
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveProjectToFirestore(
  userId: string,
  project: Project
): Promise<void> {
  const projectId = sanitizeDocId(project.id);
  const path = `users/${userId}/projects/${projectId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'projects', projectId), {
      ownerId: userId,
      title: project.title.slice(0, 160),
      lynkSlug: project.lynkSlug.slice(0, 160),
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
  onData: (projects: Project[]) => void
): () => void {
  const path = `users/${userId}/projects`;
  const q = query(
    collection(db, 'users', userId, 'projects'),
    where('ownerId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Project[] = snapshot.docs.map((d) => {
        const data = d.data();
        const createdAt =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString().slice(0, 10)
            : '2026-12-01';
        return {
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
          priority: data.priority === 'Tinggi' ? 'Tinggi' : 'Normal',
          createdAt,
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveStoreIntegrationToFirestore(
  userId: string,
  settings: StoreIntegrationSettings
): Promise<void> {
  const path = `users/${userId}/settings/lynk`;
  const cleanSlug = settings.storeSlug.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64) || 'kantorlynk';
  try {
    const ref = doc(db, 'users', userId, 'settings', 'lynk');
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        storeSlug: cleanSlug,
        autoSupportReply: Boolean(settings.autoSupportReply),
        autoOptimize: Boolean(settings.autoOptimize),
        whatsappTemplate: settings.whatsappTemplate.slice(0, 500),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: userId,
        storeSlug: cleanSlug,
        autoSupportReply: Boolean(settings.autoSupportReply),
        autoOptimize: Boolean(settings.autoOptimize),
        whatsappTemplate: settings.whatsappTemplate.slice(0, 500),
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
      storeSlug: String(data.storeSlug ?? 'kantorlynk'),
      autoSupportReply: Boolean(data.autoSupportReply ?? true),
      autoOptimize: Boolean(data.autoOptimize ?? true),
      whatsappTemplate: String(data.whatsappTemplate ?? ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
