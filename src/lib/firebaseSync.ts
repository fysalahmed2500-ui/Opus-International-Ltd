import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  DEFAULT_COMPETITORS,
  DEFAULT_PLAYBOOK,
  DEFAULT_PROFILE,
  DEFAULT_VEHICLES,
  INITIAL_WORKSPACE_STATE,
} from '../data/defaults';
import { SalesPlans, ShowroomInquiry, UserProfile, Vehicle, WorkspaceState } from '../types';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import { compressImageToBlob, compressImageToDataUrl, idbPutMedia, sanitizeId } from './utils';

export type FolderName =
  | 'customers'
  | 'quotations'
  | 'proofs'
  | 'vehicles'
  | 'competitors'
  | 'registrations'
  | 'ledger'
  | 'testDrives'
  | 'expenses'
  | 'brokers'
  | 'services'
  | 'activities'
  | 'playbook'
  | 'stationery'
  | 'checkins'
  | 'deliveries';

function stripUndefinedDeep(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item));
  }
  if (val !== null && typeof val === 'object') {
    const proto = Object.getPrototypeOf(val);
    if (proto === Object.prototype || proto === null) {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (v !== undefined) {
          out[k] = stripUndefinedDeep(v);
        }
      }
      return out;
    }
  }
  return val;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return stripUndefinedDeep(obj) as Record<string, unknown>;
}

function clampStr(val: unknown, max: number): string {
  return String(val ?? '').slice(0, max);
}

export async function ensureUserWorkspace(
  user: User,
  localFallback?: WorkspaceState
): Promise<{
  profile: UserProfile;
  plans: SalesPlans;
  dark: boolean;
  lang: 'bn' | 'en';
  pin: string;
}> {
  const userRef = doc(db, 'users', user.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  if (!snap.exists()) {
    const initialProfile: UserProfile = {
      ...(localFallback?.profile || DEFAULT_PROFILE),
      name: localFallback?.profile?.name || user.displayName || DEFAULT_PROFILE.name,
      email: user.email || localFallback?.profile?.email || DEFAULT_PROFILE.email,
    };
    const payload = {
      uid: user.uid,
      email: clampStr(user.email || initialProfile.email, 200),
      displayName: clampStr(user.displayName || initialProfile.name, 120),
      profile: stripUndefined(initialProfile as unknown as Record<string, unknown>) as unknown as UserProfile,
      plans: stripUndefined((localFallback?.plans || INITIAL_WORKSPACE_STATE.plans) as unknown as Record<string, unknown>) as unknown as SalesPlans,
      dark: Boolean(localFallback?.dark),
      lang: (localFallback?.lang === 'en' ? 'en' : 'bn') as 'bn' | 'en',
      pin: clampStr(localFallback?.pin || '', 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
    }

    // One-time seed of default vehicles & playbook into user's Firebase folders if empty
    try {
      const vehSnap = await getDocs(
        query(collection(db, 'users', user.uid, 'vehicles'), where('ownerId', '==', user.uid), limit(1))
      );
      if (vehSnap.empty) {
        const batch = writeBatch(db);
        const seedVehs = localFallback?.vehicles?.length ? localFallback.vehicles : DEFAULT_VEHICLES;
        for (const v of seedVehs.slice(0, 10)) {
          const id = sanitizeId(v.id);
          batch.set(doc(db, 'users', user.uid, 'vehicles', id), {
            ...stripUndefined(v as unknown as Record<string, unknown>),
            id,
            ownerId: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        const seedPb = localFallback?.playbook?.length ? localFallback.playbook : DEFAULT_PLAYBOOK;
        for (const pb of seedPb.slice(0, 10)) {
          const id = sanitizeId(pb.id);
          batch.set(doc(db, 'users', user.uid, 'playbook', id), {
            id,
            ownerId: user.uid,
            q: clampStr(pb.q, 300),
            a: clampStr(pb.a, 1500),
            updatedAt: serverTimestamp(),
          });
        }
        const seedComps = localFallback?.competitors?.length
          ? localFallback.competitors
          : DEFAULT_COMPETITORS;
        for (const comp of seedComps.slice(0, 10)) {
          const id = sanitizeId(comp.id);
          batch.set(doc(db, 'users', user.uid, 'competitors', id), {
            ...stripUndefined(comp as unknown as Record<string, unknown>),
            id,
            ownerId: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/vehicles`);
    }

    return {
      profile: payload.profile,
      plans: payload.plans,
      dark: payload.dark,
      lang: payload.lang,
      pin: payload.pin,
    };
  }

  const data = snap.data() as {
    profile?: UserProfile;
    plans?: SalesPlans;
    dark?: boolean;
    lang?: 'bn' | 'en';
    pin?: string;
  };
  return {
    profile: { ...DEFAULT_PROFILE, ...(data.profile || {}) },
    plans: { ...INITIAL_WORKSPACE_STATE.plans, ...(data.plans || {}) },
    dark: Boolean(data.dark),
    lang: data.lang === 'en' ? 'en' : 'bn',
    pin: data.pin || '',
  };
}

export async function updateWorkspaceDoc(
  uid: string,
  updates: Partial<{
    email: string;
    displayName: string;
    profile: UserProfile;
    plans: SalesPlans;
    dark: boolean;
    lang: 'bn' | 'en';
    pin: string;
  }>
) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...stripUndefined(updates as unknown as Record<string, unknown>),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeFolder<T extends { id: string }>(
  uid: string,
  folder: FolderName,
  onData: (items: T[]) => void
): () => void {
  const path = `users/${uid}/${folder}`;
  const q = query(collection(db, 'users', uid, folder), where('ownerId', '==', uid), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

function sanitizeMediaArray(rawList: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(rawList)) return [];
  let approxBytes = 0;
  return (rawList as Array<Record<string, unknown>>)
    .slice(0, 15)
    .map((item) => {
      const copy = stripUndefined(item);
      const url = typeof copy.url === 'string' ? copy.url : '';
      if (url.startsWith('data:')) {
        if (approxBytes + url.length > 650_000) {
          copy.url = '';
        } else {
          approxBytes += url.length;
        }
      }
      return copy;
    });
}

function sanitizeCloudPayload(folder: FolderName, raw: Record<string, unknown>): Record<string, unknown> {
  const cleaned = stripUndefined(raw);
  if (folder === 'proofs') {
    if (cleaned.name !== undefined) cleaned.name = clampStr(cleaned.name, 160);
    if (cleaned.phone !== undefined) cleaned.phone = clampStr(cleaned.phone, 40);
    if (cleaned.comp !== undefined) cleaned.comp = clampStr(cleaned.comp, 100);
    if (cleaned.veh !== undefined) cleaned.veh = clampStr(cleaned.veh, 160);
    if (cleaned.activityCategory !== undefined) cleaned.activityCategory = clampStr(cleaned.activityCategory, 100);
    if (cleaned.dt !== undefined) cleaned.dt = clampStr(cleaned.dt, 40);
    if (cleaned.date !== undefined) cleaned.date = clampStr(cleaned.date, 20);
    if (cleaned.loc !== undefined) cleaned.loc = clampStr(cleaned.loc, 500);
    if (cleaned.shortLoc !== undefined) cleaned.shortLoc = clampStr(cleaned.shortLoc, 200);
    if (cleaned.mapUrl !== undefined) cleaned.mapUrl = clampStr(cleaned.mapUrl, 600);
    if (cleaned.notes !== undefined) cleaned.notes = clampStr(cleaned.notes, 2000);
    if (cleaned.lat !== undefined && (typeof cleaned.lat !== 'number' || !Number.isFinite(cleaned.lat))) {
      delete cleaned.lat;
    }
    if (cleaned.lng !== undefined && (typeof cleaned.lng !== 'number' || !Number.isFinite(cleaned.lng))) {
      delete cleaned.lng;
    }
    if (Array.isArray(cleaned.mediaItems)) {
      cleaned.mediaItems = sanitizeMediaArray(cleaned.mediaItems);
    }
  } else if (folder === 'stationery') {
    if (cleaned.refNo !== undefined) cleaned.refNo = clampStr(cleaned.refNo, 60);
    if (cleaned.date !== undefined) cleaned.date = clampStr(cleaned.date, 30);
    if (cleaned.recipient !== undefined) cleaned.recipient = clampStr(cleaned.recipient, 160);
    if (cleaned.department !== undefined) cleaned.department = clampStr(cleaned.department, 160);
    if (cleaned.advanceDate !== undefined) cleaned.advanceDate = clampStr(cleaned.advanceDate, 30);
    if (cleaned.advanceMethod !== undefined) cleaned.advanceMethod = clampStr(cleaned.advanceMethod, 40);
    if (cleaned.receiptNo !== undefined) cleaned.receiptNo = clampStr(cleaned.receiptNo, 80);
    if (cleaned.notes !== undefined) cleaned.notes = clampStr(cleaned.notes, 1500);
    if (cleaned.discountAmount !== undefined) {
      cleaned.discountAmount =
        typeof cleaned.discountAmount === 'number' && Number.isFinite(cleaned.discountAmount)
          ? Math.max(0, cleaned.discountAmount)
          : 0;
    }
    if (Array.isArray(cleaned.cashMemos)) {
      cleaned.cashMemos = cleaned.cashMemos
        .slice(0, 20)
        .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
        .map((m) => ({
          memoNo: clampStr(m.memoNo, 60),
          date: clampStr(m.date, 30),
          amount: typeof m.amount === 'number' && Number.isFinite(m.amount) ? Math.max(0, m.amount) : 0,
          ...(m.shopName !== undefined && String(m.shopName).trim()
            ? { shopName: clampStr(m.shopName, 120) }
            : {}),
        }));
    }
    if (Array.isArray(cleaned.receiptMedia)) {
      cleaned.receiptMedia = sanitizeMediaArray(cleaned.receiptMedia);
    }
  } else if (folder === 'checkins') {
    if (cleaned.area !== undefined) cleaned.area = clampStr(cleaned.area, 250);
    if (cleaned.notes !== undefined) cleaned.notes = clampStr(cleaned.notes, 600);
    if (cleaned.lat !== undefined && (typeof cleaned.lat !== 'number' || !Number.isFinite(cleaned.lat))) {
      delete cleaned.lat;
    }
    if (cleaned.lng !== undefined && (typeof cleaned.lng !== 'number' || !Number.isFinite(cleaned.lng))) {
      delete cleaned.lng;
    }
  } else if (folder === 'deliveries') {
    if (cleaned.challanNo !== undefined) cleaned.challanNo = clampStr(cleaned.challanNo, 60);
    if (cleaned.custName !== undefined) cleaned.custName = clampStr(cleaned.custName, 160);
    if (cleaned.custPhone !== undefined) cleaned.custPhone = clampStr(cleaned.custPhone, 40);
    if (cleaned.custAddr !== undefined) cleaned.custAddr = clampStr(cleaned.custAddr, 300);
    if (cleaned.notes !== undefined) cleaned.notes = clampStr(cleaned.notes, 1000);
  }
  return cleaned;
}

export async function saveFolderItem(
  uid: string,
  folder: FolderName,
  rawId: string,
  data: Record<string, unknown>,
  isNew: boolean
): Promise<string> {
  const id = sanitizeId(rawId);
  const path = `users/${uid}/${folder}/${id}`;
  const docRef = doc(db, 'users', uid, folder, id);
  const payload = sanitizeCloudPayload(folder, data);

  try {
    if (folder === 'quotations') {
      await setDoc(docRef, {
        ...payload,
        id,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
      return id;
    }

    if (isNew) {
      await setDoc(docRef, {
        ...payload,
        id,
        ownerId: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      const patch = { ...payload };
      delete patch.id;
      delete patch.ownerId;
      try {
        await updateDoc(docRef, {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (updErr: unknown) {
        const code = (updErr as { code?: string })?.code || '';
        const msg = updErr instanceof Error ? updErr.message : String(updErr);
        if (code === 'not-found' || msg.includes('No document to update')) {
          await setDoc(docRef, {
            ...payload,
            id,
            ownerId: uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          throw updErr;
        }
      }
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteFolderItem(uid: string, folder: FolderName, rawId: string): Promise<void> {
  const id = sanitizeId(rawId);
  const path = `users/${uid}/${folder}/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, folder, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export interface UploadedMediaResult {
  id: string;
  type: 'image' | 'video' | 'audio';
  name: string;
  url: string;
  storagePath?: string;
  mimeType: string;
  localId?: string;
  cloudStored: boolean;
}

export async function uploadMediaFile(
  uid: string | null,
  folder: 'proofs' | 'vehicles' | 'stationery',
  recordId: string,
  file: File | Blob,
  fileName: string,
  type: 'image' | 'video' | 'audio'
): Promise<UploadedMediaResult> {
  const mediaId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_') || `${mediaId}.${type === 'image' ? 'jpg' : type === 'video' ? 'mp4' : 'webm'}`;
  const mimeType = file.type || (type === 'image' ? 'image/jpeg' : type === 'video' ? 'video/mp4' : 'audio/webm');

  let uploadBlob: Blob = file;
  if (type === 'image' && file instanceof File) {
    uploadBlob = await compressImageToBlob(file, 1200, 0.82);
  }

  // Always cache locally in IndexedDB as instant playback fallback
  await idbPutMedia(mediaId, uploadBlob);

  if (uid) {
    try {
      const storagePath = `users/${uid}/${folder}/${sanitizeId(recordId)}/${mediaId}_${safeName}`;
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, uploadBlob, { contentType: mimeType });
      const downloadUrl = await getDownloadURL(storageRef);
      return {
        id: mediaId,
        type,
        name: fileName,
        url: downloadUrl,
        storagePath,
        mimeType,
        localId: mediaId,
        cloudStored: true,
      };
    } catch {
      // If Firebase Storage bucket rules are not yet enabled in the project,
      // gracefully compress images into compact DataURL or keep audio/video in IndexedDB
    }
  }

  let fallbackUrl = '';
  if (type === 'image' && file instanceof File) {
    fallbackUrl = await compressImageToDataUrl(file, 640, 0.72);
  } else if (type === 'audio' && uploadBlob.size <= 350_000) {
    fallbackUrl = await new Promise<string>((res) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result || ''));
      r.onerror = () => res('');
      r.readAsDataURL(uploadBlob);
    });
  }

  return {
    id: mediaId,
    type,
    name: fileName,
    url: fallbackUrl,
    mimeType,
    localId: mediaId,
    cloudStored: false,
  };
}

export async function syncPublicShowroom(
  uid: string,
  profile: UserProfile,
  vehicles: Vehicle[]
): Promise<void> {
  const path = `publicShowrooms/${uid}`;
  try {
    const visibleVehicles = vehicles.filter((v) => v.showInShowroom !== false).slice(0, 20);
    const publicVehicles = visibleVehicles.map((v) => {
      const safeGallery = Array.isArray(v.galleryImgs)
        ? v.galleryImgs.filter((g) => typeof g === 'string' && g.length > 0 && g.length <= 160000).slice(0, 3)
        : [];
      return stripUndefined({
        id: v.id,
        name: v.name,
        model: v.model,
        cat: v.cat,
        cashPrice: v.cashPrice,
        askPrice: v.askPrice,
        instPrice: v.instPrice,
        disc: v.disc,
        img: typeof v.img === 'string' && v.img.length <= 280000 ? v.img : '',
        galleryImgs: safeGallery,
        url: v.url || '',
        specs: clampStr(v.specs, 1200),
        engine: clampStr(v.engine, 250),
        power: clampStr(v.power, 160),
        trans: clampStr(v.trans, 160),
        ac: clampStr(v.ac, 120),
        tyre: clampStr(v.tyre, 120),
        tank: clampStr(v.tank, 80),
        wb: clampStr(v.wb, 80),
        gc: clampStr(v.gc, 80),
        dim: clampStr(v.dim, 160),
        brake: clampStr(v.brake, 160),
        seat: clampStr(v.seat, 100),
        warranty: clampStr(v.warranty, 400),
        service: clampStr(v.service, 500),
      });
    });

    await setDoc(doc(db, 'publicShowrooms', uid), {
      ownerId: uid,
      company: clampStr(profile.company, 180),
      brandMode: profile.brandMode || 'DUAL',
      officerName: clampStr(profile.name, 120),
      officerRole: clampStr(profile.role, 120),
      phone: clampStr(profile.phone, 40),
      email: clampStr(profile.email, 160),
      address: clampStr(profile.address, 250),
      workshop: clampStr(profile.workshop, 250),
      showroomHeadline: clampStr(profile.showroomHeadline, 200),
      showroomSubtitle: clampStr(profile.showroomSubtitle, 400),
      vehicles: publicVehicles,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchPublicShowroom(ownerUid: string): Promise<{
  profile?: Partial<UserProfile>;
  vehicles?: Vehicle[];
} | null> {
  const safeUid = sanitizeId(ownerUid);
  const path = `publicShowrooms/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'publicShowrooms', safeUid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    return {
      profile: {
        company: String(d.company || ''),
        brandMode: (d.brandMode as UserProfile['brandMode']) || 'DUAL',
        name: String(d.officerName || ''),
        role: String(d.officerRole || ''),
        phone: String(d.phone || ''),
        email: String(d.email || ''),
        address: String(d.address || ''),
        workshop: String(d.workshop || ''),
        showroomHeadline: String(d.showroomHeadline || ''),
        showroomSubtitle: String(d.showroomSubtitle || ''),
      },
      vehicles: Array.isArray(d.vehicles) ? (d.vehicles as Vehicle[]) : [],
    };
  } catch {
    return null;
  }
}

export async function submitPublicShowroomInquiry(
  ownerUid: string,
  inquiry: ShowroomInquiry
): Promise<void> {
  const safeUid = sanitizeId(ownerUid);
  const id = sanitizeId(inquiry.id);
  const path = `publicShowrooms/${safeUid}/inquiries/${id}`;
  try {
    await setDoc(doc(db, 'publicShowrooms', safeUid, 'inquiries', id), {
      id,
      ownerId: safeUid,
      custName: clampStr(inquiry.custName, 160),
      custPhone: clampStr(inquiry.custPhone, 40),
      businessType: clampStr(inquiry.businessType, 120),
      vehId: clampStr(inquiry.vehId, 128),
      vehTitle: clampStr(inquiry.vehTitle, 180),
      intent: inquiry.intent,
      notes: clampStr(inquiry.notes, 800),
      createdAtStr: clampStr(inquiry.createdAtStr, 40),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribePublicShowroomInquiries(
  uid: string,
  onData: (items: ShowroomInquiry[]) => void
): () => void {
  const q = query(collection(db, 'publicShowrooms', uid, 'inquiries'), where('ownerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as ShowroomInquiry), id: d.id }));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `publicShowrooms/${uid}/inquiries`);
    }
  );
}

export async function deletePublicShowroomInquiry(uid: string, id: string): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'publicShowrooms', uid, 'inquiries', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `publicShowrooms/${uid}/inquiries/${safeId}`);
  }
}
