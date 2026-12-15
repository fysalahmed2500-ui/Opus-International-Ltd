import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  Kanban,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Package,
  Presentation,
  Printer,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Sun,
  Target,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { CompetitorPptModal } from './components/CompetitorPptModal';
import { DashboardTab } from './components/DashboardTab';
import { CustomersTab, SmartGreetingTab } from './components/GreetingsAndCustomers';
import { MediaPreviewCard } from './components/MediaCaptureVault';
import { MobileVisitCollector } from './components/MobileVisitCollector';
import { OnlineAiShowroom } from './components/OnlineAiShowroom';
import {
  ActivitiesTab,
  OperationsTab,
  PlaybookPlansTab,
  ReportsTab,
  SettingsTab,
} from './components/OpsPlaybookReportsSettings';
import { PipelineBrtaMapTab } from './components/PipelineBrtaMapTab';
import { ProofsTab, VehiclesTab } from './components/ProofsAndVehicles';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';
import { QrCodeCanvas } from './components/QrCodeCanvas';
import { QuickActionDock } from './components/QuickActionDock';
import { QuotationTab, SalesPolicyTab } from './components/QuotationAndPolicy';
import { SalesIntelligenceTab } from './components/SalesIntelligenceTab';
import { ShowroomAdminHub } from './components/ShowroomAdminHub';
import { StationeryTab } from './components/StationeryTab';
import { INITIAL_WORKSPACE_STATE } from './data/defaults';
import {
  auth,
  clearSheetsAccessToken,
  getSheetsAccessToken,
  signInWithGoogleWorkspace,
  signOutWorkspace,
  testConnection,
} from './lib/firebase';
import {
  deleteFolderItem,
  deletePublicShowroomInquiry,
  ensureUserWorkspace,
  FolderName,
  saveFolderItem,
  subscribeFolder,
  subscribePublicShowroomInquiries,
  syncPublicShowroom,
  updateWorkspaceDoc,
} from './lib/firebaseSync';
import { createBackupSpreadsheet, syncAllToSpreadsheet, syncAllViaAppsScript } from './lib/googleSheets';
import { getBrandNames, tr } from './lib/i18n';
import { bdt, downloadElementAsPdf, downloadWordDoc, findVehicleCashValue, waDigits } from './lib/utils';
import {
  ActivityEntry,
  BrokerEntry,
  CompetitorEntry,
  Customer,
  DeliveryChallan,
  ExpenseEntry,
  FieldCheckin,
  Lang,
  LedgerEntry,
  PlaybookEntry,
  PolicyRow,
  Quotation,
  RegistrationEntry,
  SalesPlans,
  ServiceEntry,
  ShowroomInquiry,
  StationeryEntry,
  StationeryPresetItem,
  TabKey,
  TestDrive,
  UserProfile,
  Vehicle,
  VisitProof,
  WorkspaceState,
} from './types';

const LOCAL_KEY = 'opus_sales_v95_local';
const PENDING_SYNC_KEY = 'opus_pending_sync_v1';

type PendingSyncMap = Partial<Record<FolderName, string[]>>;

function loadPendingSync(): PendingSyncMap {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    return raw ? (JSON.parse(raw) as PendingSyncMap) : {};
  } catch {
    return {};
  }
}

function savePendingSync(map: PendingSyncMap): void {
  try {
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function saveLocalWorkspaceSafe(next: WorkspaceState): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  } catch {
    // Strip large inline data: blobs if localStorage quota is full; IndexedDB still keeps media blobs
    try {
      const compact: WorkspaceState = {
        ...next,
        proofs: (next.proofs || []).map((p) => ({
          ...p,
          mediaItems: (p.mediaItems || []).map((m) =>
            m.url?.startsWith('data:') ? { ...m, url: '' } : m
          ),
        })),
        vehicles: (next.vehicles || []).map((v) => ({
          ...v,
          img: v.img?.startsWith('data:') ? '' : v.img,
          brochImg: v.brochImg?.startsWith('data:') ? '' : v.brochImg,
        })),
      };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(compact));
    } catch {
      // ignore if browser storage is completely blocked
    }
  }
}

function playConfirmChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.11);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
    setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 300);
  } catch {
    // ignore audio restrictions
  }
}

function loadLocalWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return INITIAL_WORKSPACE_STATE;
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    return {
      ...INITIAL_WORKSPACE_STATE,
      ...parsed,
      profile: { ...INITIAL_WORKSPACE_STATE.profile, ...(parsed.profile || {}) },
      plans: { ...INITIAL_WORKSPACE_STATE.plans, ...(parsed.plans || {}) },
      vehicles: parsed.vehicles?.length ? parsed.vehicles : INITIAL_WORKSPACE_STATE.vehicles,
      playbook: parsed.playbook?.length ? parsed.playbook : INITIAL_WORKSPACE_STATE.playbook,
      competitors: parsed.competitors?.length ? parsed.competitors : INITIAL_WORKSPACE_STATE.competitors,
      registrations: parsed.registrations || [],
      stationery: parsed.stationery || [],
      checkins: parsed.checkins || [],
      deliveries: parsed.deliveries || [],
    };
  } catch {
    return INITIAL_WORKSPACE_STATE;
  }
}

function countPendingSyncMap(map: PendingSyncMap): number {
  return Object.values(map).reduce((sum, ids) => sum + (Array.isArray(ids) ? ids.length : 0), 0);
}

function pickKeys(obj: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

function cleanFolderPayload(folder: FolderName, raw: Record<string, unknown>): Record<string, unknown> {
  switch (folder) {
    case 'customers':
      return pickKeys(raw, [
        'name', 'phone', 'email', 'desig', 'org', 'comp', 'loc', 'veh',
        'bud', 'status', 'dealStage', 'referredBy', 'lostReason', 'noWa', 'fdate', 'docs', 'notes', 'sentMark', 'timeline',
      ]);
    case 'quotations':
      return pickKeys(raw, [
        'refNo', 'date', 'validUntil', 'qty', 'custDesig', 'custName', 'custOrg',
        'custPhone', 'custEmail', 'custAddr', 'vehId', 'vehTitle', 'mode',
        'price', 'disc', 'dpPct', 'months', 'rate', 'extra', 'vts', 'dpAmt', 'emiAmt', 'finalTotal',
      ]);
    case 'proofs':
      return pickKeys(raw, [
        'visitType', 'activityCategory', 'name', 'phone', 'comp', 'veh', 'dt', 'date', 'loc', 'shortLoc',
        'mapUrl', 'lat', 'lng', 'hasCoords', 'notes', 'mediaItems',
      ]);
    case 'vehicles':
      return pickKeys(raw, [
        'name', 'model', 'cat', 'cashPrice', 'askPrice', 'instPrice', 'disc', 'comm',
        'img', 'brochImg', 'url', 'specs', 'engine', 'power', 'trans', 'ac', 'tyre',
        'tank', 'wb', 'gc', 'dim', 'brake', 'seat', 'warranty', 'service',
        'showInShowroom', 'galleryImgs', 'brochureTable',
      ]);
    case 'ledger':
      return pickKeys(raw, ['cust', 'mod', 'total', 'paid', 'due']);
    case 'testDrives':
      return pickKeys(raw, ['cust', 'phone', 'mod', 'dt', 'status']);
    case 'expenses':
      return pickKeys(raw, ['date', 'amt', 'note']);
    case 'brokers':
      return pickKeys(raw, ['name', 'phone', 'area', 'cust', 'amt', 'status']);
    case 'services':
      return pickKeys(raw, ['cust', 'phone', 'model', 'date', 'done']);
    case 'activities':
      return pickKeys(raw, ['type', 'date', 'title', 'sum']);
    case 'playbook':
      return pickKeys(raw, ['q', 'a']);
    case 'competitors':
      return pickKeys(raw, [
        'ourVehId', 'ourVehName', 'compBrand', 'compModel', 'compPrice', 'compEngine',
        'compPayload', 'compFuel', 'compWarranty', 'compEmi', 'compWeaknesses',
        'ourAdvantage', 'bossSummaryPoint',
      ]);
    case 'registrations':
      return pickKeys(raw, [
        'cust', 'phone', 'model', 'chassis', 'regNo', 'stage',
        'fitnessDue', 'insuranceDue', 'permitDue', 'notes',
      ]);
    case 'stationery':
      return pickKeys(raw, [
        'refNo', 'date', 'recipient', 'department', 'items', 'quotedTotal',
        'advanceAmount', 'advanceDate', 'advanceMethod', 'actualTotal', 'discountAmount',
        'receiptNo', 'cashMemos', 'receiptMedia', 'managerName', 'status', 'notes',
      ]);
    case 'checkins':
      return pickKeys(raw, [
        'date', 'checkType', 'time', 'area', 'lat', 'lng', 'hasCoords', 'notes',
      ]);
    case 'deliveries':
      return pickKeys(raw, [
        'challanNo', 'date', 'custName', 'custPhone', 'custAddr',
        'vehTitle', 'chassisNo', 'engineNo', 'color', 'regNo', 'checklist', 'notes',
      ]);
  }
}

type AppSoloMode = 'crm' | 'visit' | 'showroom' | 'showroom-admin' | 'stationery';

function detectInitialSoloMode(): { mode: AppSoloMode; owner: string | null } {
  if (typeof window === 'undefined') return { mode: 'crm', owner: null };
  const params = new URLSearchParams(window.location.search);
  const qMode = (params.get('mode') || '').toLowerCase();
  const owner = params.get('owner');
  const hash = window.location.hash.toLowerCase();

  let mode: AppSoloMode = 'crm';
  if (qMode === 'showroom' || hash === '#showroom') mode = 'showroom';
  else if (qMode === 'showroom-admin' || hash === '#showroom-admin') mode = 'showroom-admin';
  else if (qMode === 'stationery' || hash === '#stationery') mode = 'stationery';
  else if (qMode === 'visit' || hash === '#visit') mode = 'visit';

  return { mode, owner };
}

export default function App() {
  const initialLaunch = useMemo(() => detectInitialSoloMode(), []);
  const initialSoloModeRef = useRef<AppSoloMode>(initialLaunch.mode);

  const [state, setState] = useState<WorkspaceState>(() => loadLocalWorkspace());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [fbUser, setFbUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudConnecting, setCloudConnecting] = useState(false);
  const [hasSheetsToken, setHasSheetsToken] = useState<boolean>(() => Boolean(getSheetsAccessToken()));
  const [sheetsBusy, setSheetsBusy] = useState(false);
  const [sheetConfirmOpen, setSheetConfirmOpen] = useState(false);
  const [visitMode, setVisitMode] = useState<boolean>(() => initialLaunch.mode === 'visit');
  const [launchedViaShowroomUrl] = useState<boolean>(() => initialLaunch.mode === 'showroom');
  const [launchedViaStationeryUrl] = useState<boolean>(() => initialLaunch.mode === 'stationery');
  const [launchedViaShowroomAdminUrl, setLaunchedViaShowroomAdminUrl] = useState<boolean>(
    () => initialLaunch.mode === 'showroom-admin'
  );
  const [showroomMode, setShowroomMode] = useState<boolean>(() => initialLaunch.mode === 'showroom');
  const [showroomOwnerUid] = useState<string | null>(() => initialLaunch.owner);

  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    if (initialLaunch.mode === 'stationery') return 'stationery';
    if (initialLaunch.mode === 'showroom-admin') return 'showroomAdmin';
    return 'dashboard';
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [pinLocked, setPinLocked] = useState<boolean>(() => {
    if (
      initialLaunch.mode === 'showroom' ||
      initialLaunch.mode === 'stationery' ||
      initialLaunch.mode === 'visit'
    ) {
      return false;
    }
    return Boolean(loadLocalWorkspace().pin?.length === 4);
  });
  const [pinEntry, setPinEntry] = useState('');

  // Cross-tab workflow prefill states
  const [preselectedVehId, setPreselectedVehId] = useState<string | undefined>(undefined);
  const [preselectedPolicy, setPreselectedPolicy] = useState<{ key: PolicyRow['key']; mode: string } | null>(null);
  const [preselectedCustomer, setPreselectedCustomer] = useState<Customer | null>(null);
  const [greetingInitialMsg, setGreetingInitialMsg] = useState<string | undefined>(undefined);
  const [proofOpenTrigger, setProofOpenTrigger] = useState(0);

  // Global modals
  const [execOpen, setExecOpen] = useState(false);
  const [eodMode, setEodMode] = useState(false);
  const [madamOpen, setMadamOpen] = useState(false);
  const [vcardOpen, setVcardOpen] = useState(false);
  const [pptOpen, setPptOpen] = useState(false);
  const [pptInitialSlide, setPptInitialSlide] = useState(0);
  const [pptCompId, setPptCompId] = useState<string | undefined>(undefined);
  const [greetModalTarget, setGreetModalTarget] = useState<{
    name: string;
    phone: string;
    email?: string;
    veh?: string;
  } | null>(null);
  const [greetModalText, setGreetModalText] = useState('');

  const pendingSyncRef = useRef<PendingSyncMap>(loadPendingSync());
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => countPendingSyncMap(loadPendingSync()));
  const processedInquiryIdsRef = useRef<Set<string>>(new Set());
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (/সেভ|saved|সিঙ্ক|synced|আপডেট|কপি/i.test(msg)) {
      playConfirmChime();
    }
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(''), 4500);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Apply Dark Mode class cleanly
  useEffect(() => {
    const root = document.documentElement;
    if (state.dark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [state.dark]);

  // Keep browser tab title isolated cleanly per standalone mode
  useEffect(() => {
    if (launchedViaShowroomUrl || showroomMode) {
      document.title = 'OPUS & FAW Changan — Official Online Showroom';
    } else if (launchedViaStationeryUrl) {
      document.title = 'OPUS Stationery & Miss Phoebe Hub';
    } else if (launchedViaShowroomAdminUrl) {
      document.title = 'OPUS AI Showroom — Admin Control';
    } else if (visitMode) {
      document.title = 'OPUS Market Visit Collector';
    } else {
      document.title = 'Opus SalesPro V10.0 — FAW & Changan Bangladesh';
    }
  }, [launchedViaShowroomUrl, showroomMode, launchedViaStationeryUrl, launchedViaShowroomAdminUrl, visitMode]);

  // Persist local snapshot safely whenever state updates
  useEffect(() => {
    saveLocalWorkspaceSafe(state);
  }, [state]);

  // Test Firebase Firestore connection on boot
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth & Real-time Folder Sync
  useEffect(() => {
    let unsubs: Array<() => void> = [];
    const cleanupSubs = () => {
      unsubs.forEach((fn) => fn());
      unsubs = [];
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      cleanupSubs();
      setFbUser(user);
      setAuthReady(true);

      if (!user) {
        clearSheetsAccessToken();
        setHasSheetsToken(false);
        return;
      }
      if (!user.emailVerified) {
        showToast(tr(stateRef.current.lang, 'দয়া করে ভেরিফায়েড Gmail অ্যাকাউন্ট ব্যবহার করুন।', 'Please use a verified Gmail account.'));
        return;
      }

      setCloudConnecting(true);
      try {
        const ws = await ensureUserWorkspace(user, stateRef.current);
        setState((prev) => ({
          ...prev,
          profile: ws.profile,
          plans: ws.plans,
          dark: ws.dark,
          lang: ws.lang,
          pin: ws.pin,
        }));
        if (
          ws.pin &&
          ws.pin.length === 4 &&
          (initialSoloModeRef.current === 'crm' || initialSoloModeRef.current === 'showroom-admin')
        ) {
          setPinLocked(true);
        }

        const uid = user.uid;
        const mergePending = <T extends { id: string }>(folder: FolderName, remote: T[], local: T[]): T[] => {
          const pendingIds = new Set(pendingSyncRef.current[folder] || []);
          if (pendingIds.size === 0) return remote;
          const remoteIds = new Set(remote.map((r) => r.id));
          const unsynced = local.filter((l) => pendingIds.has(l.id) && !remoteIds.has(l.id));
          return [...unsynced, ...remote];
        };

        unsubs.push(
          subscribeFolder<Customer>(uid, 'customers', (items) =>
            setState((prev) => ({ ...prev, customers: mergePending('customers', items, prev.customers) }))
          ),
          subscribeFolder<Quotation>(uid, 'quotations', (items) =>
            setState((prev) => ({ ...prev, quotations: mergePending('quotations', items, prev.quotations) }))
          ),
          subscribeFolder<VisitProof>(uid, 'proofs', (items) =>
            setState((prev) => ({ ...prev, proofs: mergePending('proofs', items, prev.proofs) }))
          ),
          subscribeFolder<Vehicle>(uid, 'vehicles', (items) =>
            setState((prev) => ({
              ...prev,
              vehicles: items.length ? mergePending('vehicles', items, prev.vehicles) : prev.vehicles,
            }))
          ),
          subscribeFolder<LedgerEntry>(uid, 'ledger', (items) =>
            setState((prev) => ({ ...prev, ledger: mergePending('ledger', items, prev.ledger) }))
          ),
          subscribeFolder<TestDrive>(uid, 'testDrives', (items) =>
            setState((prev) => ({ ...prev, testDrives: mergePending('testDrives', items, prev.testDrives) }))
          ),
          subscribeFolder<ExpenseEntry>(uid, 'expenses', (items) =>
            setState((prev) => ({ ...prev, expenses: mergePending('expenses', items, prev.expenses) }))
          ),
          subscribeFolder<BrokerEntry>(uid, 'brokers', (items) =>
            setState((prev) => ({ ...prev, brokers: mergePending('brokers', items, prev.brokers) }))
          ),
          subscribeFolder<ServiceEntry>(uid, 'services', (items) =>
            setState((prev) => ({ ...prev, services: mergePending('services', items, prev.services) }))
          ),
          subscribeFolder<ActivityEntry>(uid, 'activities', (items) =>
            setState((prev) => ({ ...prev, activities: mergePending('activities', items, prev.activities) }))
          ),
          subscribeFolder<PlaybookEntry>(uid, 'playbook', (items) =>
            setState((prev) => ({
              ...prev,
              playbook: items.length ? mergePending('playbook', items, prev.playbook) : prev.playbook,
            }))
          ),
          subscribeFolder<CompetitorEntry>(uid, 'competitors', (items) =>
            setState((prev) => ({
              ...prev,
              competitors: items.length ? mergePending('competitors', items, prev.competitors) : prev.competitors,
            }))
          ),
          subscribeFolder<RegistrationEntry>(uid, 'registrations', (items) =>
            setState((prev) => ({ ...prev, registrations: mergePending('registrations', items, prev.registrations) }))
          ),
          subscribeFolder<StationeryEntry>(uid, 'stationery', (items) =>
            setState((prev) => ({ ...prev, stationery: mergePending('stationery', items, prev.stationery) }))
          ),
          subscribeFolder<FieldCheckin>(uid, 'checkins', (items) =>
            setState((prev) => ({ ...prev, checkins: mergePending('checkins', items, prev.checkins) }))
          ),
          subscribeFolder<DeliveryChallan>(uid, 'deliveries', (items) =>
            setState((prev) => ({ ...prev, deliveries: mergePending('deliveries', items, prev.deliveries) }))
          ),
          subscribePublicShowroomInquiries(uid, async (inqs) => {
            for (const inq of inqs) {
              if (processedInquiryIdsRef.current.has(inq.id)) continue;
              processedInquiryIdsRef.current.add(inq.id);
              try {
                const existingCust = stateRef.current.customers.find(
                  (c) => c.phone && inq.custPhone && c.phone.replace(/\D/g, '') === inq.custPhone.replace(/\D/g, '')
                );
                if (!existingCust) {
                  const newCust: Customer = {
                    id: `c_sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                    name: inq.custName,
                    phone: inq.custPhone,
                    email: '',
                    comp: inq.businessType || 'AI Showroom Visitor',
                    loc: '',
                    veh: inq.vehTitle || '',
                    bud: '',
                    status: 'Hot',
                    dealStage: inq.intent === 'Quotation' ? 'Quotation' : 'Test Drive',
                    fdate: new Date().toISOString().slice(0, 10),
                    docs: [false, false, false, false, false, false],
                    notes: `[AI Online Showroom: ${inq.intent}] ${inq.notes || ''}`.trim(),
                    timeline: [
                      {
                        t: inq.createdAtStr || new Date().toISOString().slice(0, 16).replace('T', ' '),
                        msg: `AI Showroom inquiry (${inq.intent}) for ${inq.vehTitle}`,
                      },
                    ],
                  };
                  await saveFolderItem(uid, 'customers', newCust.id, cleanFolderPayload('customers', newCust as unknown as Record<string, unknown>), true);
                }
                if (inq.intent === 'Test Drive') {
                  const td: TestDrive = {
                    id: `td_sh_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                    cust: inq.custName,
                    phone: inq.custPhone,
                    mod: inq.vehTitle,
                    dt: new Date().toISOString().slice(0, 16),
                    status: 'Scheduled',
                  };
                  await saveFolderItem(uid, 'testDrives', td.id, cleanFolderPayload('testDrives', td as unknown as Record<string, unknown>), true);
                }
                await deletePublicShowroomInquiry(uid, inq.id);
                showToast(
                  tr(
                    stateRef.current.lang,
                    `নতুন AI শোরুম লিড এসেছে: ${inq.custName} (${inq.vehTitle})`,
                    `New AI Showroom lead: ${inq.custName} (${inq.vehTitle})`
                  )
                );
              } catch (inqErr) {
                console.warn('Showroom inquiry sync error:', inqErr);
              }
            }
          })
        );

        // Flush any locally saved pending records to Firestore automatically
        const pendingEntries = Object.entries(pendingSyncRef.current) as Array<[FolderName, string[]]>;
        for (const [folder, ids] of pendingEntries) {
          if (!ids?.length) continue;
          const folderList = (stateRef.current[folder] || []) as unknown as Array<{ id: string }>;
          const remaining: string[] = [];
          for (const pid of ids) {
            const found = folderList.find((x) => x.id === pid);
            if (!found) continue;
            try {
              const payload = cleanFolderPayload(folder, found as unknown as Record<string, unknown>);
              await saveFolderItem(uid, folder, found.id, payload, true);
            } catch {
              remaining.push(pid);
            }
          }
          pendingSyncRef.current = { ...pendingSyncRef.current, [folder]: remaining };
          savePendingSync(pendingSyncRef.current);
        }
        setPendingSyncCount(countPendingSyncMap(pendingSyncRef.current));

        showToast(`Gmail (${user.email}) ফায়ারবেস ফোল্ডারে কানেক্ট হয়েছে!`);
      } catch (err) {
        console.error('Firebase workspace init error:', err);
        showToast('ফায়ারবেস সিঙ্ক শুরু করতে সমস্যা হয়েছে।');
      } finally {
        setCloudConnecting(false);
      }
    });

    return () => {
      cleanupSubs();
      unsubAuth();
    };
  }, [showToast]);

  // Publish public AI Showroom catalog whenever owner profile or vehicles change
  useEffect(() => {
    if (!fbUser || !fbUser.emailVerified || !state.vehicles.length) return;
    const t = setTimeout(() => {
      void syncPublicShowroom(fbUser.uid, state.profile, state.vehicles);
    }, 1200);
    return () => clearTimeout(t);
  }, [fbUser, state.profile, state.vehicles]);

  const handleConnectGmail = async () => {
    try {
      setCloudConnecting(true);
      const res = await signInWithGoogleWorkspace();
      setHasSheetsToken(Boolean(res.sheetsToken));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      showToast(tr(stateRef.current.lang, `Gmail কানেক্ট হয়নি: ${msg}`, `Gmail connection failed: ${msg}`));
    } finally {
      setCloudConnecting(false);
    }
  };

  const handleDisconnectGmail = async () => {
    await signOutWorkspace();
    setHasSheetsToken(false);
    showToast(tr(stateRef.current.lang, 'Gmail থেকে সাইন-আউট হয়েছে। লোকাল মোডে চালু আছে।', 'Signed out of Gmail. Running in local mode.'));
  };

  const handleConnectGoogleSheets = async () => {
    try {
      setCloudConnecting(true);
      const res = await signInWithGoogleWorkspace();
      const ok = Boolean(res.sheetsToken);
      setHasSheetsToken(ok);
      if (ok) {
        showToast(
          tr(
            stateRef.current.lang,
            'Google Sheets এবং Drive অনুমোদন সফল হয়েছে!',
            'Google Sheets & Drive access granted!'
          )
        );
      } else {
        showToast(
          tr(
            stateRef.current.lang,
            'সাইন-ইন হয়েছে, তবে Google Sheets পারমিশন টোকেন পাওয়া যায়নি। আবার চেষ্টা করুন।',
            'Signed in, but Google Sheets permission token was not granted. Please retry.'
          )
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authorization cancelled';
      showToast(`Google Sheets Auth: ${msg}`);
    } finally {
      setCloudConnecting(false);
    }
  };

  const handleCreateBackupSheet = async () => {
    setSheetsBusy(true);
    try {
      if (!getSheetsAccessToken()) {
        const res = await signInWithGoogleWorkspace();
        setHasSheetsToken(Boolean(res.sheetsToken));
      }
      if (!getSheetsAccessToken()) {
        showToast(
          tr(
            stateRef.current.lang,
            'প্রথমে Google Sheets অনুমোদন দিন।',
            'Please authorize Google Sheets access first.'
          )
        );
        return;
      }
      const brandLabel = getBrandNames(stateRef.current.profile).shortTag;
      const created = await createBackupSpreadsheet(`Opus SalesPro Backup — ${brandLabel}`);
      const updatedProfile: UserProfile = {
        ...stateRef.current.profile,
        sheetId: created.spreadsheetId,
        sheetUrl: created.spreadsheetUrl,
      };
      setState((prev) => ({ ...prev, profile: updatedProfile }));
      if (fbUser && fbUser.emailVerified) {
        await updateWorkspaceDoc(fbUser.uid, { profile: updatedProfile });
      }
      await syncAllToSpreadsheet(created.spreadsheetId, {
        customers: stateRef.current.customers,
        proofs: stateRef.current.proofs,
        quotations: stateRef.current.quotations,
        plans: stateRef.current.plans,
        competitors: stateRef.current.competitors,
        registrations: stateRef.current.registrations,
      });
      showToast(
        tr(
          stateRef.current.lang,
          'নতুন Google Sheet তৈরি ও সম্পূর্ণ ডেটা সিঙ্ক হয়েছে!',
          'New Google Sheet created and full backup synced!'
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Google Sheet Error: ${msg}`);
    } finally {
      setSheetsBusy(false);
    }
  };

  const handleRequestSyncSheet = () => {
    if (!stateRef.current.profile.sheetId && !stateRef.current.profile.appsScriptUrl) {
      showToast(
        tr(
          stateRef.current.lang,
          'আগে সেটিংস থেকে "Create New Backup Sheet" দিয়ে একটি শিট তৈরি করুন বা Apps Script URL দিন।',
          'Please create a backup sheet or enter an Apps Script URL in Settings first.'
        )
      );
      return;
    }
    setSheetConfirmOpen(true);
  };

  const handleConfirmSyncSheet = async () => {
    const sheetId = stateRef.current.profile.sheetId?.trim();
    const scriptUrl = stateRef.current.profile.appsScriptUrl?.trim();
    if (!sheetId && !scriptUrl) {
      setSheetConfirmOpen(false);
      return;
    }
    setSheetConfirmOpen(false);
    setSheetsBusy(true);
    try {
      const payload = {
        customers: stateRef.current.customers,
        proofs: stateRef.current.proofs,
        quotations: stateRef.current.quotations,
        plans: stateRef.current.plans,
        competitors: stateRef.current.competitors,
        registrations: stateRef.current.registrations,
      };
      if (sheetId) {
        if (!getSheetsAccessToken()) {
          const res = await signInWithGoogleWorkspace();
          setHasSheetsToken(Boolean(res.sheetsToken));
        }
        if (!getSheetsAccessToken()) {
          if (scriptUrl) {
            await syncAllViaAppsScript(scriptUrl, payload);
            showToast(tr(stateRef.current.lang, 'Apps Script-এর মাধ্যমে Google Sheet সিঙ্ক হয়েছে!', 'Synced to Google Sheet via Apps Script!'));
            return;
          }
          showToast(
            tr(
              stateRef.current.lang,
              'Google Sheets অনুমোদন পাওয়া যায়নি।',
              'Google Sheets access token missing.'
            )
          );
          return;
        }
        await syncAllToSpreadsheet(sheetId, payload);
      } else if (scriptUrl) {
        await syncAllViaAppsScript(scriptUrl, payload);
      }
      showToast(
        tr(
          stateRef.current.lang,
          'Google Sheet-এ সব ডেটা সিঙ্ক হয়েছে!',
          'All workspace data synced to Google Sheet!'
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(`Google Sheet Sync Error: ${msg}`);
    } finally {
      setSheetsBusy(false);
    }
  };

  // Safe folder save & delete helpers (dual local + cloud with automatic pending-sync recovery)
  const handleSaveFolder = useCallback(
    async <T extends { id: string }>(folder: FolderName, item: T, isNew: boolean) => {
      const nextState = (() => {
        const cur = stateRef.current;
        const list = cur[folder] as unknown as T[];
        const exists = list.some((x) => x.id === item.id);
        const updated = exists ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list];
        return { ...cur, [folder]: updated };
      })();
      stateRef.current = nextState;
      setState(nextState);
      saveLocalWorkspaceSafe(nextState);

      const markPending = (pending: boolean) => {
        const curIds = pendingSyncRef.current[folder] || [];
        const nextIds = pending
          ? Array.from(new Set([...curIds, item.id]))
          : curIds.filter((x) => x !== item.id);
        pendingSyncRef.current = { ...pendingSyncRef.current, [folder]: nextIds };
        savePendingSync(pendingSyncRef.current);
        setPendingSyncCount(countPendingSyncMap(pendingSyncRef.current));
      };

      if (fbUser && fbUser.emailVerified) {
        try {
          const payload = cleanFolderPayload(folder, item as unknown as Record<string, unknown>);
          await saveFolderItem(fbUser.uid, folder, item.id, payload, isNew);
          markPending(false);
        } catch (err) {
          console.warn(`Cloud save queued locally (${folder}/${item.id}):`, err);
          markPending(true);
        }
      } else {
        markPending(true);
      }
    },
    [fbUser]
  );

  const handleDeleteFolder = useCallback(
    async (folder: FolderName, id: string) => {
      const curIds = pendingSyncRef.current[folder] || [];
      if (curIds.includes(id)) {
        pendingSyncRef.current = {
          ...pendingSyncRef.current,
          [folder]: curIds.filter((x) => x !== id),
        };
        savePendingSync(pendingSyncRef.current);
        setPendingSyncCount(countPendingSyncMap(pendingSyncRef.current));
      }

      setState((prev) => {
        const list = prev[folder] as unknown as Array<{ id: string }>;
        return { ...prev, [folder]: list.filter((x) => x.id !== id) };
      });

      if (fbUser && fbUser.emailVerified) {
        try {
          await deleteFolderItem(fbUser.uid, folder, id);
        } catch (err) {
          console.warn(`Cloud delete error (${folder}/${id}):`, err);
        }
      }
    },
    [fbUser]
  );

  const flushPendingSyncNow = useCallback(async () => {
    if (!fbUser || !fbUser.emailVerified) {
      showToast(tr(stateRef.current.lang, 'আগে উপরের Gmail ক্লাউড কানেক্ট করুন।', 'Please connect Gmail Cloud first.'));
      return;
    }
    const uid = fbUser.uid;
    const pendingEntries = Object.entries(pendingSyncRef.current) as Array<[FolderName, string[]]>;
    let syncedCount = 0;
    for (const [folder, ids] of pendingEntries) {
      if (!ids?.length) continue;
      const folderList = (stateRef.current[folder] || []) as unknown as Array<{ id: string }>;
      const remaining: string[] = [];
      for (const pid of ids) {
        const found = folderList.find((x) => x.id === pid);
        if (!found) continue;
        try {
          const payload = cleanFolderPayload(folder, found as unknown as Record<string, unknown>);
          await saveFolderItem(uid, folder, found.id, payload, true);
          syncedCount++;
        } catch {
          remaining.push(pid);
        }
      }
      pendingSyncRef.current = { ...pendingSyncRef.current, [folder]: remaining };
      savePendingSync(pendingSyncRef.current);
    }
    const rem = countPendingSyncMap(pendingSyncRef.current);
    setPendingSyncCount(rem);
    showToast(
      rem === 0
        ? tr(stateRef.current.lang, `✅ ${syncedCount}টি লোকাল ডেটা ক্লাউডে সিঙ্ক হয়েছে!`, `✅ Synced ${syncedCount} items to cloud!`)
        : tr(stateRef.current.lang, `কিছু ডেটা এখনো অফলাইন কিউতে আছে (${rem}টি বাকি)।`, `${rem} items still pending sync.`)
    );
  }, [fbUser, showToast]);

  const handleSaveProfileAndPin = async (profile: UserProfile, pin: string) => {
    setState((prev) => ({ ...prev, profile, pin }));
    if (fbUser && fbUser.emailVerified) {
      await updateWorkspaceDoc(fbUser.uid, { profile, pin });
    }
  };

  const handleSaveRegularStationery = async (regularItems: StationeryPresetItem[]) => {
    const updatedProfile: UserProfile = {
      ...stateRef.current.profile,
      regularStationery: regularItems,
    };
    stateRef.current = { ...stateRef.current, profile: updatedProfile };
    setState((prev) => ({ ...prev, profile: updatedProfile }));
    if (fbUser && fbUser.emailVerified) {
      await updateWorkspaceDoc(fbUser.uid, { profile: updatedProfile });
    }
  };

  const handleSyncLiveShowroomNow = async () => {
    if (!fbUser || !fbUser.emailVerified) return;
    await syncPublicShowroom(fbUser.uid, stateRef.current.profile, stateRef.current.vehicles);
  };

  const handleSavePlans = async (plans: SalesPlans) => {
    setState((prev) => ({ ...prev, plans }));
    if (fbUser && fbUser.emailVerified) {
      await updateWorkspaceDoc(fbUser.uid, { plans });
    }
    showToast('প্ল্যান সেভ হয়েছে!');
  };

  const handleToggleDark = async () => {
    const nextDark = !state.dark;
    setState((prev) => ({ ...prev, dark: nextDark }));
    if (fbUser && fbUser.emailVerified) {
      await updateWorkspaceDoc(fbUser.uid, { dark: nextDark });
    }
  };

  const handleChangeLang = async (nextLang: Lang) => {
    setState((prev) => ({ ...prev, lang: nextLang }));
    if (fbUser && fbUser.emailVerified) {
      await updateWorkspaceDoc(fbUser.uid, { lang: nextLang });
    }
    showToast(nextLang === 'bn' ? 'ডিফল্ট ভাষা: বাংলা' : 'Default Language: English');
  };

  const handleToggleLang = async () => {
    const nextLang: Lang = state.lang === 'bn' ? 'en' : 'bn';
    await handleChangeLang(nextLang);
  };

  const handleRestoreBackup = async (backup: WorkspaceState) => {
    const merged: WorkspaceState = {
      ...INITIAL_WORKSPACE_STATE,
      ...backup,
      profile: { ...INITIAL_WORKSPACE_STATE.profile, ...(backup.profile || {}) },
      plans: { ...INITIAL_WORKSPACE_STATE.plans, ...(backup.plans || {}) },
    };
    setState(merged);
    if (fbUser && fbUser.emailVerified) {
      await updateWorkspaceDoc(fbUser.uid, {
        profile: merged.profile,
        plans: merged.plans,
        dark: merged.dark,
        lang: merged.lang,
        pin: merged.pin,
      });
      const folders: FolderName[] = [
        'customers', 'quotations', 'proofs', 'vehicles', 'ledger',
        'testDrives', 'expenses', 'brokers', 'services', 'activities', 'playbook',
        'competitors', 'registrations', 'stationery', 'checkins', 'deliveries',
      ];
      for (const f of folders) {
        const items = (merged[f] || []).slice(0, 50) as Array<{ id: string }>;
        for (const it of items) {
          await saveFolderItem(
            fbUser.uid,
            f,
            it.id,
            cleanFolderPayload(f, it as unknown as Record<string, unknown>),
            true
          );
        }
      }
    }
  };

  const handleFactoryReset = async () => {
    localStorage.removeItem(LOCAL_KEY);
    setState(INITIAL_WORKSPACE_STATE);
    if (fbUser && fbUser.emailVerified) {
      await updateWorkspaceDoc(fbUser.uid, {
        profile: INITIAL_WORKSPACE_STATE.profile,
        plans: INITIAL_WORKSPACE_STATE.plans,
        dark: false,
        lang: INITIAL_WORKSPACE_STATE.lang,
        pin: '',
      });
    }
  };

  // Safe Print cloning DOM node rather than unsafe HTML injection (preserving QR canvas pixels)
  const triggerPrintNodeById = useCallback(
    (elementId: string) => {
      const source = document.getElementById(elementId);
      const container = printAreaRef.current;
      if (!source || !container) {
        window.print();
        return;
      }
      const cloned = source.cloneNode(true) as HTMLElement;
      cloned.removeAttribute('id');

      // cloneNode(true) leaves <canvas> blank; copy live QR canvas pixels into <img> elements
      const srcCanvases = source.querySelectorAll('canvas');
      const clonedCanvases = cloned.querySelectorAll('canvas');
      srcCanvases.forEach((srcCanvas, idx) => {
        const targetCanvas = clonedCanvases[idx];
        if (!targetCanvas) return;
        try {
          const img = document.createElement('img');
          img.src = srcCanvas.toDataURL('image/png');
          img.width = srcCanvas.width;
          img.height = srcCanvas.height;
          img.className = targetCanvas.className;
          img.alt = srcCanvas.getAttribute('aria-label') || 'QR Code';
          targetCanvas.replaceWith(img);
        } catch {
          // ignore tainted canvas
        }
      });

      container.replaceChildren(cloned);
      setTimeout(() => {
        window.print();
      }, 90);
    },
    []
  );

  // Determine which printable paper is currently active when a component triggers print
  const handlePrintFromTab = useCallback(
    (_ignored?: string) => {
      if (execOpen) {
        triggerPrintNodeById('execSummaryPaper');
      } else if (activeTab === 'quotation') {
        triggerPrintNodeById('opusQuotationPaper');
      } else if (activeTab === 'reports') {
        triggerPrintNodeById('salesReportPaper');
      } else {
        window.print();
      }
    },
    [activeTab, execOpen, triggerPrintNodeById]
  );

  const openQuickGreet = (target: { name: string; phone: string; email?: string; veh?: string }) => {
    const model = target.veh || 'FAW / Changan গাড়ি';
    setGreetModalTarget(target);
    setGreetModalText(
      `আসসালামু আলাইকুম ${target.name}, আমি ${state.profile.company} থেকে ${state.profile.name} বলছিলাম। আজ আপনার সাথে আমাদের ${model} গাড়ি নিয়ে কথা হয়েছিল। আমি গাড়ির স্পেসিফিকেশন ও অফিশিয়াল কোটেশন পাঠাতে চাই। প্রয়োজনে কল করুন: ${state.profile.phone}`
    );
  };

  // Auto-save customer if new when saving a visit proof
  const handleAutoSaveCustomer = useCallback(
    async (newCust: Customer) => {
      const exists = stateRef.current.customers.some(
        (c) => c.phone && newCust.phone && c.phone === newCust.phone
      );
      if (exists) return;
      await handleSaveFolder('customers', newCust, true);
    },
    [handleSaveFolder]
  );

  const executiveSummary = useMemo(() => {
    const won = state.customers.filter((c) => c.status === 'Closed-Won');
    const hot = state.customers.filter((c) => c.status === 'Hot');
    const salesTotal = won.reduce((a, c) => a + findVehicleCashValue(state.vehicles, c.veh), 0);
    const totalExp = state.expenses.reduce((a, e) => a + (e.amt || 0), 0);
    const isoToday = new Date().toISOString().slice(0, 10);
    const todayProofs = state.proofs.filter((p) => (p.date || '').includes(isoToday));
    const visitsToday = todayProofs.length;
    const officialVisitsToday = todayProofs.filter((p) => p.visitType === 'Official / Others').length;
    const customerVisitsToday = visitsToday - officialVisitsToday;
    const officialVisitsTotal = state.proofs.filter((p) => p.visitType === 'Official / Others').length;
    const customerVisitsTotal = state.proofs.length - officialVisitsTotal;
    const quotesToday = state.quotations.filter((q) => (q.date || '').includes(isoToday)).length;
    const scheduledDrives = state.testDrives.filter((t) => t.status === 'Scheduled').length;
    return {
      wonCount: won.length,
      hotCount: hot.length,
      salesTotal,
      totalExp,
      visitsToday,
      customerVisitsToday,
      officialVisitsToday,
      customerVisitsTotal,
      officialVisitsTotal,
      quotesToday,
      scheduledDrives,
      todayStr: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    };
  }, [state.customers, state.vehicles, state.expenses, state.proofs, state.quotations, state.testDrives]);

  const navItems: Array<{ key: TabKey; bn: string; en: string; icon: React.ReactNode }> = [
    { key: 'dashboard', bn: 'ড্যাশবোর্ড', en: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'intelligence', bn: 'কম্পিটিটর ও AI', en: 'Competitors & AI', icon: <Award className="w-4 h-4" /> },
    { key: 'pipeline', bn: 'পাইপলাইন, BRTA ও ম্যাপ', en: 'Pipeline & BRTA', icon: <Kanban className="w-4 h-4" /> },
    { key: 'quotation', bn: 'অফিশিয়াল কোটেশন', en: 'Quotation & EMI', icon: <FileText className="w-4 h-4" /> },
    { key: 'policy', bn: 'OPUS সেলস পলিসি', en: 'Sales Policy', icon: <ShieldCheck className="w-4 h-4" /> },
    { key: 'target', bn: 'টার্গেট ও গ্রিটিং', en: 'Smart Greeter', icon: <Target className="w-4 h-4" /> },
    { key: 'customers', bn: 'কাস্টমার CRM', en: 'Customers', icon: <Users className="w-4 h-4" /> },
    { key: 'proofs', bn: 'ফিল্ড ভিজিট প্রুফ', en: 'Visit Proofs', icon: <MapPin className="w-4 h-4" /> },
    { key: 'vehicles', bn: 'গাড়ি ক্যাটালগ', en: 'Vehicles', icon: <Truck className="w-4 h-4" /> },
    { key: 'showroomAdmin', bn: 'AI শোরুম কন্ট্রোল', en: 'Showroom Admin', icon: <Store className="w-4 h-4" /> },
    { key: 'ops', bn: 'বুকিং ও অপস', en: 'Operations', icon: <Wallet className="w-4 h-4" /> },
    { key: 'stationery', bn: 'স্টেশনারি বিভাগ', en: 'Stationery Hub', icon: <Package className="w-4 h-4" /> },
    { key: 'playbook', bn: 'প্লে-বুক ও প্ল্যান', en: 'Playbook & Plans', icon: <BookOpen className="w-4 h-4" /> },
    { key: 'activities', bn: 'উইচ্যাট ও মিটিং', en: 'WeChat Log', icon: <CalendarDays className="w-4 h-4" /> },
    { key: 'reports', bn: 'রিপোর্ট ও প্রিন্ট', en: 'Reports', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { key: 'settings', bn: 'সেটিংস ও ক্লাউড', en: 'Settings & Cloud', icon: <Settings className="w-4 h-4" /> },
  ];

  const brands = getBrandNames(state.profile);
  const vcardUrl = `${brands.combined}\n${state.profile.name} (${state.profile.role})\nPhone/WhatsApp: ${state.profile.phone}\nEmail: ${state.profile.email}\nShowroom: ${state.profile.address}`;

  const eodReportText = `*${brands.combined} — Daily EOD Boss Report (${executiveSummary.todayStr})*\n👤 Officer: ${state.profile.name} (${state.profile.role})\n📍 Field Visits Today: ${executiveSummary.visitsToday} (Customer: ${executiveSummary.customerVisitsToday} | Official: ${executiveSummary.officialVisitsToday}) · Vault: ${state.proofs.length}\n📄 Quotations Issued Today: ${executiveSummary.quotesToday} (Total: ${state.quotations.length})\n🔥 Hot Pipeline Leads: ${executiveSummary.hotCount} / Total ${state.customers.length}\n🚗 Scheduled Test Drives: ${executiveSummary.scheduledDrives}\n🏆 Closed-Won Sales: ${executiveSummary.wonCount} units (${bdt(executiveSummary.salesTotal)})\n💰 Field Expenses (TA/DA): ${bdt(executiveSummary.totalExp)}\n🎯 Management Focus: ${state.plans.weeklyPlan || 'Closing hot commercial leads'}`;

  // 1. STRICT CUSTOMER-ONLY SHOWROOM (Rendered BEFORE PIN lock so visitors NEVER hit SalesPro PIN or CRM)
  if (showroomMode) {
    const isPublicCustomerOnly = launchedViaShowroomUrl;
    const isOwnerAdminSession =
      !isPublicCustomerOnly && (!showroomOwnerUid || (fbUser?.emailVerified && showroomOwnerUid === fbUser.uid));
    return (
      <>
        <OnlineAiShowroom
          lang={state.lang}
          ownerUid={isPublicCustomerOnly ? showroomOwnerUid : fbUser?.uid || null}
          urlOwnerUid={showroomOwnerUid}
          isPublicCustomerOnly={isPublicCustomerOnly}
          profile={state.profile}
          vehicles={state.vehicles}
          onToggleLang={handleToggleLang}
          onCaptureInquiryLocally={
            isOwnerAdminSession
              ? async (inq: ShowroomInquiry) => {
                  const newCust: Customer = {
                    id: `c_sh_${Date.now()}`,
                    name: inq.custName,
                    phone: inq.custPhone,
                    email: '',
                    comp: inq.businessType || 'AI Showroom Visitor',
                    loc: '',
                    veh: inq.vehTitle || '',
                    bud: '',
                    status: 'Hot',
                    dealStage: inq.intent === 'Quotation' ? 'Quotation' : 'Test Drive',
                    fdate: new Date().toISOString().slice(0, 10),
                    docs: [false, false, false, false, false, false],
                    notes: `[AI Online Showroom: ${inq.intent}] ${inq.notes || ''}`.trim(),
                    timeline: [
                      {
                        t: inq.createdAtStr || new Date().toISOString().slice(0, 16).replace('T', ' '),
                        msg: `AI Showroom inquiry (${inq.intent}) for ${inq.vehTitle}`,
                      },
                    ],
                  };
                  await handleSaveFolder('customers', newCust, true);
                  if (inq.intent === 'Test Drive') {
                    const td: TestDrive = {
                      id: `td_sh_${Date.now()}`,
                      cust: inq.custName,
                      phone: inq.custPhone,
                      mod: inq.vehTitle,
                      dt: new Date().toISOString().slice(0, 16),
                      status: 'Scheduled',
                    };
                    await handleSaveFolder('testDrives', td, true);
                  }
                }
              : undefined
          }
          onExitShowroom={
            isPublicCustomerOnly
              ? undefined
              : () => {
                  setShowroomMode(false);
                }
          }
          onToast={showToast}
        />
        <OfflineIndicator lang={state.lang} />
        {toastMsg && (
          <div className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[120] max-w-[92vw] bg-emerald-800 text-white px-4 py-3 rounded-2xl shadow-2xl border-2 border-emerald-300/60 text-xs sm:text-sm font-bold flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="ml-1 px-1.5 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[11px]"
            >
              ✕
            </button>
          </div>
        )}
      </>
    );
  }

  // PIN Lock Screen (CRM & Showroom Admin only; never triggered on Customer Showroom / Stationery / Visit links)
  if (pinLocked && state.pin?.length === 4) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-xs w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600/20 text-emerald-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold">Opus SalesPro V10.0</h2>
            <p className="text-xs text-slate-400 mt-1">
              {tr(state.lang, 'প্রাইভেসি ৪-ডিজিট PIN দিয়ে আনলক করুন', 'Enter 4-digit privacy PIN to unlock')}
            </p>
          </div>
          <input
            type="password"
            maxLength={4}
            value={pinEntry}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPinEntry(v);
              if (v === state.pin) {
                setPinLocked(false);
                setPinEntry('');
              }
            }}
            placeholder="••••"
            className="w-full text-center text-2xl tracking-[0.6em] py-2.5 rounded-xl bg-slate-950 border border-slate-700 font-mono-num focus:outline-none focus:border-emerald-500"
            autoFocus
          />
          <button
            type="button"
            onClick={() => {
              if (pinEntry === state.pin) {
                setPinLocked(false);
                setPinEntry('');
              } else {
                showToast(tr(state.lang, 'ভুল PIN দিয়েছেন', 'Incorrect PIN'));
              }
            }}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-bold"
          >
            {tr(state.lang, 'আনলক করুন', 'Unlock')}
          </button>
          {toastMsg && <div className="text-xs text-rose-400">{toastMsg}</div>}
        </div>
      </div>
    );
  }

  // Mobile Market Visit Collector Mode (?mode=visit or Quick Switch)
  if (visitMode) {
    return (
      <>
        <MobileVisitCollector
          uid={fbUser?.uid || null}
          connectedEmail={fbUser?.email || null}
          hasSheetsToken={hasSheetsToken}
          lang={state.lang}
          profile={state.profile}
          vehicles={state.vehicles}
          customers={state.customers}
          competitors={state.competitors}
          proofs={state.proofs}
          quotations={state.quotations}
          checkins={state.checkins}
          ledger={state.ledger}
          pendingSyncCount={pendingSyncCount}
          onSignInGoogle={handleConnectGoogleSheets}
          onSaveProof={(p, isNew) => handleSaveFolder('proofs', p, isNew)}
          onSaveCustomer={(c, isNew) => handleSaveFolder('customers', c, isNew)}
          onSaveQuotation={(q) => handleSaveFolder('quotations', q, true)}
          onSaveTestDrive={(t, isNew) => handleSaveFolder('testDrives', t, isNew)}
          onSaveExpense={(ex, isNew) => handleSaveFolder('expenses', ex, isNew)}
          onSaveActivity={(act, isNew) => handleSaveFolder('activities', act, isNew)}
          onSaveCheckin={(chk, isNew) => handleSaveFolder('checkins', chk, isNew)}
          onFlushPendingSync={() => {
            void flushPendingSyncNow();
          }}
          onSyncAllToSheet={handleRequestSyncSheet}
          onOpenCompetitorPpt={(compId) => {
            setPptCompId(compId);
            setPptInitialSlide(1);
            setPptOpen(true);
          }}
          onExitVisitMode={() => {
            setVisitMode(false);
            if (typeof window !== 'undefined' && window.location.search.includes('mode=visit')) {
              const url = new URL(window.location.href);
              url.searchParams.delete('mode');
              window.history.replaceState({}, '', url.toString());
            }
          }}
          onToast={showToast}
        />
        <CompetitorPptModal
          open={pptOpen}
          initialSlide={pptInitialSlide}
          initialCompetitorId={pptCompId}
          lang={state.lang}
          profile={state.profile}
          plans={state.plans}
          vehicles={state.vehicles}
          competitors={state.competitors}
          customers={state.customers}
          proofs={state.proofs}
          quotations={state.quotations}
          testDrives={state.testDrives}
          executiveSummary={executiveSummary}
          onClose={() => setPptOpen(false)}
          onEditCompetitors={() => {
            setPptOpen(false);
            setVisitMode(false);
            setActiveTab('intelligence');
          }}
          onPrintPaper={triggerPrintNodeById}
        />
        {sheetConfirmOpen && (
          <div className="no-print fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm">
                      {tr(state.lang, 'Google Sheet আপডেট নিশ্চিত করুন', 'Confirm Google Sheet Sync')}
                    </h3>
                    <p className="text-[11px] text-slate-500">Sheet ID: {state.profile.sheetId}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSheetConfirmOpen(false)}
                  className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                >
                  ✕
                </button>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <p>Customers ({state.customers.length}) · VisitProofs ({state.proofs.length}) · Quotations ({state.quotations.length}) · Competitors ({state.competitors.length}) · BRTA ({state.registrations.length})</p>
              </div>
              <div className="flex justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSheetConfirmOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  {tr(state.lang, 'বাতিল', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSyncSheet}
                  disabled={sheetsBusy}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                >
                  {sheetsBusy
                    ? tr(state.lang, 'সিঙ্ক হচ্ছে...', 'Syncing...')
                    : tr(state.lang, 'হ্যাঁ, শিট আপডেট করুন', 'Yes, Update Sheet')}
                </button>
              </div>
            </div>
          </div>
        )}
        <OfflineIndicator lang={state.lang} />
        {toastMsg && (
          <div className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[120] max-w-[92vw] bg-emerald-800 text-white px-4 py-3 rounded-2xl shadow-2xl border-2 border-emerald-300/60 text-xs sm:text-sm font-bold flex items-center gap-2.5 animate-bounce">
            <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="ml-1 px-1.5 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[11px]"
            >
              ✕
            </button>
          </div>
        )}
        <div id="printArea" ref={printAreaRef} />
      </>
    );
  }

  // Standalone Isolated Stationery Hub (?mode=stationery) — ZERO CRM sidebar or SalesPro navigation
  if (launchedViaStationeryUrl) {
    return (
      <>
        <div className="no-print min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <header className="sticky top-0 z-20 bg-[#0b1f3b] text-white border-b border-white/10 px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap truncate">
              {tr(state.lang, 'OPUS স্টেশনারি ও মিস ফিবি অ্যাকাউন্টস হাব', 'OPUS Stationery & Miss Phoebe Hub')}
            </div>
            <div className="flex items-center gap-2 shrink-0 text-xs">
              <button
                type="button"
                onClick={handleToggleLang}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" /> {state.lang === 'en' ? 'বাংলা' : 'EN'}
              </button>
              <button
                type="button"
                onClick={handleToggleDark}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                aria-label="Toggle Theme"
              >
                {state.dark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
              </button>
              {fbUser ? (
                <button
                  type="button"
                  onClick={handleDisconnectGmail}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 font-semibold whitespace-nowrap"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{fbUser.email}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectGmail}
                  disabled={!authReady || cloudConnecting}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" /> Gmail ক্লাউড
                </button>
              )}
            </div>
          </header>

          <main className="max-w-7xl mx-auto p-3 sm:p-5 pb-16">
            <StationeryTab
              uid={fbUser?.uid || null}
              lang={state.lang}
              profile={state.profile}
              entries={state.stationery}
              onSaveEntry={(s, isNew) => handleSaveFolder('stationery', s, isNew)}
              onDeleteEntry={(id) => handleDeleteFolder('stationery', id)}
              onSaveRegularItems={handleSaveRegularStationery}
              onPrintPaper={triggerPrintNodeById}
              onToast={showToast}
            />
          </main>
        </div>

        <OfflineIndicator lang={state.lang} />
        {toastMsg && (
          <div className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[120] max-w-[92vw] bg-emerald-800 text-white px-4 py-3 rounded-2xl shadow-2xl border-2 border-emerald-300/60 text-xs sm:text-sm font-bold flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="ml-1 px-1.5 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[11px]"
            >
              ✕
            </button>
          </div>
        )}
        <div id="printArea" ref={printAreaRef} />
      </>
    );
  }

  // Standalone Dedicated Showroom Admin Control (?mode=showroom-admin)
  if (launchedViaShowroomAdminUrl) {
    return (
      <>
        <div className="no-print min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <header className="sticky top-0 z-20 bg-[#0b1f3b] text-white border-b border-white/10 px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="font-extrabold text-sm sm:text-base tracking-tight whitespace-nowrap truncate">
              {tr(state.lang, 'OPUS AI অনলাইন শোরুম — অ্যাডমিন কন্ট্রোল', 'OPUS AI Online Showroom — Admin Control')}
            </div>
            <div className="flex items-center gap-2 shrink-0 text-xs">
              <button
                type="button"
                onClick={handleToggleLang}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" /> {state.lang === 'en' ? 'বাংলা' : 'EN'}
              </button>
              <button
                type="button"
                onClick={handleToggleDark}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20"
                aria-label="Toggle Theme"
              >
                {state.dark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
              </button>
              {fbUser ? (
                <button
                  type="button"
                  onClick={handleDisconnectGmail}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 font-semibold whitespace-nowrap"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{fbUser.email}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectGmail}
                  disabled={!authReady || cloudConnecting}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" /> Gmail ক্লাউড
                </button>
              )}
            </div>
          </header>

          <main className="max-w-7xl mx-auto p-3 sm:p-5 pb-16">
            <ShowroomAdminHub
              uid={fbUser?.uid || null}
              lang={state.lang}
              profile={state.profile}
              vehicles={state.vehicles}
              connectedEmail={fbUser?.email || null}
              onConnectGmail={handleConnectGmail}
              onSaveProfile={(p) => handleSaveProfileAndPin(p, state.pin)}
              onSaveVehicle={(v, isNew) => handleSaveFolder('vehicles', v, isNew)}
              onDeleteVehicle={(id) => handleDeleteFolder('vehicles', id)}
              onOpenCustomerPreview={() => setShowroomMode(true)}
              onSyncLiveShowroomNow={handleSyncLiveShowroomNow}
              onOpenFullCrm={() => {
                setLaunchedViaShowroomAdminUrl(false);
                setActiveTab('dashboard');
                if (typeof window !== 'undefined') {
                  window.history.replaceState({}, '', '/');
                }
              }}
              onToast={showToast}
            />
          </main>
        </div>

        <OfflineIndicator lang={state.lang} />
        {toastMsg && (
          <div className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[120] max-w-[92vw] bg-emerald-800 text-white px-4 py-3 rounded-2xl shadow-2xl border-2 border-emerald-300/60 text-xs sm:text-sm font-bold flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg('')}
              className="ml-1 px-1.5 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[11px]"
            >
              ✕
            </button>
          </div>
        )}
      </>
    );
  }

  const activeNavMeta = navItems.find((n) => n.key === activeTab) || navItems[0];

  return (
    <>
      <div className="no-print min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0b1f3b] text-slate-100 border-r border-slate-800 z-30">
          <div className="p-4 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-rose-600 flex items-center justify-center font-extrabold text-sm shadow">
                OP
              </div>
              <div className="min-w-0">
                <div className="font-extrabold text-sm leading-tight truncate">OPUS SALESPRO V10.0</div>
                <div className="text-[10px] text-emerald-300 font-semibold truncate">{brands.shortTag}</div>
              </div>
            </div>

            {/* Firebase Gmail Cloud Box */}
            <div className="mt-3 p-2.5 rounded-xl bg-white/5 border border-white/10 space-y-2 text-[11px]">
              {fbUser ? (
                <>
                  <div className="flex items-center justify-between gap-1 text-emerald-300 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <Cloud className="w-3.5 h-3.5" /> Cloud Synced
                    </span>
                    <button
                      type="button"
                      onClick={handleDisconnectGmail}
                      className="text-slate-300 hover:text-white inline-flex items-center gap-0.5 text-[10px]"
                      title="Sign out"
                    >
                      <LogOut className="w-3 h-3" /> লগআউট
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-300 truncate">{fbUser.email}</div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectGmail}
                  disabled={!authReady || cloudConnecting}
                  className="w-full py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {cloudConnecting ? 'কানেক্ট হচ্ছে...' : 'Gmail ক্লাউড কানেক্ট'}
                </button>
              )}
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                    active
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{state.lang === 'bn' ? item.bn : item.en}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-white/10 space-y-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setShowroomMode(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 font-semibold text-amber-200"
            >
              <Store className="w-3.5 h-3.5" /> {tr(state.lang, 'AI অনলাইন গাড়ির শোরুম', 'AI Online Showroom')}
            </button>
            <button
              type="button"
              onClick={() => setVisitMode(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600/80 hover:bg-emerald-600 font-semibold text-white"
            >
              <Smartphone className="w-3.5 h-3.5" /> {tr(state.lang, 'মোবাইল মার্কেট ভিজিট ফর্ম', 'Mobile Market Visit Form')}
            </button>
            <button
              type="button"
              onClick={() => setVcardOpen(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 font-semibold"
            >
              <CreditCard className="w-3.5 h-3.5 text-amber-300" /> {tr(state.lang, 'ডিজিটাল ভিজিটিং কার্ড', 'Digital Visiting Card')}
            </button>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleToggleLang}
                className="flex-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 font-semibold inline-flex items-center justify-center gap-1"
              >
                <Globe className="w-3 h-3" /> {state.lang === 'bn' ? 'EN' : 'বাংলা'}
              </button>
              <button
                type="button"
                onClick={handleToggleDark}
                className="flex-1 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 font-semibold inline-flex items-center justify-center gap-1"
              >
                {state.dark ? <Sun className="w-3 h-3 text-amber-300" /> : <Moon className="w-3 h-3" />}
                {state.dark ? 'Light' : 'Dark'}
              </button>
              {state.pin?.length === 4 && (
                <button
                  type="button"
                  onClick={() => setPinLocked(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 font-semibold"
                  title="Lock App"
                >
                  <Lock className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/60" onClick={() => setMobileNavOpen(false)} />
            <div className="relative w-72 max-w-[85vw] bg-[#0b1f3b] text-white h-full flex flex-col z-10 p-3 space-y-3">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="font-extrabold text-sm">OPUS SALESPRO V10.0</div>
                <button type="button" onClick={() => setMobileNavOpen(false)} className="p-1 rounded bg-white/10">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold ${
                      activeTab === item.key ? 'bg-emerald-600 text-white' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {item.icon}
                    <span>{state.lang === 'bn' ? item.bn : item.en}</span>
                  </button>
                ))}
              </div>
              <div className="border-t border-white/10 pt-2.5 space-y-2 text-xs">
                {fbUser ? (
                  <button
                    type="button"
                    onClick={handleDisconnectGmail}
                    className="w-full py-2 rounded-lg bg-white/10 font-semibold flex items-center justify-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" /> {fbUser.email} (লগআউট)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectGmail}
                    className="w-full py-2 rounded-lg bg-emerald-600 font-semibold flex items-center justify-center gap-1.5"
                  >
                    <LogIn className="w-3.5 h-3.5" /> Gmail ক্লাউড কানেক্ট
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          {/* Top Bar */}
          <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                aria-label="Open menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold truncate flex items-center gap-1.5">
                  {activeNavMeta.icon}
                  <span>{state.lang === 'bn' ? activeNavMeta.bn : activeNavMeta.en}</span>
                </h1>
                <div className="text-[11px] text-slate-500 truncate">
                  {brands.combined} · {state.profile.name}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton lang={state.lang} compact />

              <button
                type="button"
                onClick={handleToggleLang}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                title="Switch Language"
              >
                <Globe className="w-3.5 h-3.5 text-sky-600" />
                <span>{state.lang === 'en' ? 'EN' : 'বাংলা'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowroomMode(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-amber-300 text-xs font-semibold whitespace-nowrap border border-amber-400/30"
                title="AI Online Vehicle Showroom"
              >
                <Store className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tr(state.lang, 'AI শোরুম', 'AI Showroom')}</span>
              </button>

              <button
                type="button"
                onClick={() => setVisitMode(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap"
                title="Opus Market Visit Form"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tr(state.lang, 'মার্কেট ভিজিট', 'Market Visit')}</span>
              </button>

              {pendingSyncCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    void flushPendingSyncNow();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-[11px] font-bold whitespace-nowrap"
                  title="Sync pending local items to Cloud"
                >
                  <RefreshCw className="w-3 h-3" /> {pendingSyncCount} Sync
                </button>
              )}

              {!fbUser ? (
                <button
                  type="button"
                  onClick={handleConnectGmail}
                  disabled={!authReady || cloudConnecting}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <CloudOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tr(state.lang, 'Gmail কানেক্ট', 'Connect Gmail')}</span>
                </button>
              ) : (
                <span className="hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold whitespace-nowrap">
                  <Cloud className="w-3.5 h-3.5" /> Cloud Active
                </span>
              )}

              <button
                type="button"
                onClick={() => setMadamOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                title="Authority Field Showcase"
              >
                <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span className="hidden md:inline">{tr(state.lang, 'শো-কেস', 'Showcase')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEodMode(false);
                  setExecOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                title="Executive Summary & EOD Boss Report"
              >
                <Briefcase className="w-3.5 h-3.5 text-rose-600" />
                <span className="hidden md:inline">{tr(state.lang, 'সামারি/EOD', 'Summary')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPptCompId(undefined);
                  setPptInitialSlide(1);
                  setPptOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap shadow-sm"
                title="1-Click Competitor Battlecard PPT"
              >
                <Award className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tr(state.lang, 'কম্পিটিটর PPT', 'Competitor PPT')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPptCompId(undefined);
                  setPptInitialSlide(0);
                  setPptOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                title="Executive PPT Deck"
              >
                <Presentation className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden sm:inline">PPT</span>
              </button>

              <button
                type="button"
                onClick={handleToggleDark}
                className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                aria-label="Toggle Theme"
              >
                {state.dark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* Main Workspace Container */}
          <main className="flex-1 p-3 sm:p-5 max-w-7xl w-full mx-auto pb-20">
            {activeTab === 'dashboard' && (
              <DashboardTab
                lang={state.lang}
                profile={state.profile}
                plans={state.plans}
                customers={state.customers}
                proofs={state.proofs}
                vehicles={state.vehicles}
                testDrives={state.testDrives}
                registrations={state.registrations}
                ledger={state.ledger}
                onSwitchTab={setActiveTab}
                onGoToVehicleQuote={(vehId) => {
                  setPreselectedVehId(vehId);
                  setActiveTab('quotation');
                }}
                onOpenNewProof={() => {
                  setActiveTab('proofs');
                  setProofOpenTrigger((n) => n + 1);
                }}
                onOpenMobileVisitMode={() => setVisitMode(true)}
                onOpenShowroom={() => setShowroomMode(true)}
                onOpenMadamShowcase={() => setMadamOpen(true)}
                onOpenExecutiveSummary={() => {
                  setEodMode(false);
                  setExecOpen(true);
                }}
                onOpenCompetitorPpt={() => {
                  setPptCompId(undefined);
                  setPptInitialSlide(1);
                  setPptOpen(true);
                }}
                onOpenEodReport={() => {
                  setEodMode(true);
                  setExecOpen(true);
                }}
                onUpdateGoal={async (newGoal) => {
                  await handleSaveProfileAndPin({ ...state.profile, goal: newGoal }, state.pin);
                  showToast(tr(state.lang, 'মাসিক আয়ের টার্গেট আপডেট হয়েছে!', 'Monthly target updated!'));
                }}
              />
            )}

            {activeTab === 'intelligence' && (
              <SalesIntelligenceTab
                lang={state.lang}
                profile={state.profile}
                vehicles={state.vehicles}
                competitors={state.competitors}
                customers={state.customers}
                onSaveCompetitor={(c, isNew) => handleSaveFolder('competitors', c, isNew)}
                onDeleteCompetitor={(id) => handleDeleteFolder('competitors', id)}
                onOpenCompetitorPpt={(compId) => {
                  setPptCompId(compId);
                  setPptInitialSlide(1);
                  setPptOpen(true);
                }}
                onPrintNodeById={triggerPrintNodeById}
                onToast={showToast}
              />
            )}

            {activeTab === 'pipeline' && (
              <PipelineBrtaMapTab
                lang={state.lang}
                profile={state.profile}
                customers={state.customers}
                proofs={state.proofs}
                vehicles={state.vehicles}
                brokers={state.brokers}
                registrations={state.registrations}
                onSaveCustomer={(c, isNew) => handleSaveFolder('customers', c, isNew)}
                onSaveRegistration={(r, isNew) => handleSaveFolder('registrations', r, isNew)}
                onDeleteRegistration={(id) => handleDeleteFolder('registrations', id)}
                onPrintNodeById={triggerPrintNodeById}
                onToast={showToast}
              />
            )}

            {activeTab === 'quotation' && (
              <QuotationTab
                lang={state.lang}
                profile={state.profile}
                vehicles={state.vehicles}
                customers={state.customers}
                quotations={state.quotations}
                preselectedVehId={preselectedVehId}
                preselectedPolicy={preselectedPolicy}
                preselectedCustomer={preselectedCustomer}
                onSaveQuotation={(q) => handleSaveFolder('quotations', q, true)}
                onDeleteQuotation={(id) => handleDeleteFolder('quotations', id)}
                onPrintHtml={handlePrintFromTab}
                onToast={showToast}
              />
            )}

            {activeTab === 'policy' && (
              <SalesPolicyTab
                onUsePolicyRow={(row) => {
                  setPreselectedPolicy({ key: row.key, mode: row.mode });
                  setActiveTab('quotation');
                }}
              />
            )}

            {activeTab === 'target' && (
              <div className="space-y-4">
                <div className="bg-gradient-to-r from-[#0b1f3b] to-emerald-900 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-emerald-300 font-bold uppercase tracking-wider">
                      Monthly Quota &amp; Smart Outreach
                    </div>
                    <h2 className="text-base font-extrabold">
                      টার্গেট ট্র্যাকার ও ১-বাই-১ স্মার্ট গ্রিটিং কিউ
                    </h2>
                    <p className="text-xs text-slate-200">
                      বকেয়া লক্ষ্য: {bdt(state.profile.goal)} · মোট লিড: {state.customers.length} জন
                    </p>
                  </div>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setActiveTab('customers')}
                      className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 font-semibold"
                    >
                      CRM এ যান
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('quotation')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 font-semibold"
                    >
                      কোটেশন তৈরি করুন
                    </button>
                  </div>
                </div>
                <SmartGreetingTab
                  profile={state.profile}
                  customers={state.customers}
                  initialCustomMsg={greetingInitialMsg}
                  onSaveCustomer={(c, isNew) => handleSaveFolder('customers', c, isNew)}
                  onOpenNewCustomer={() => setActiveTab('customers')}
                  onToast={showToast}
                />
              </div>
            )}

            {activeTab === 'customers' && (
              <CustomersTab
                profile={state.profile}
                customers={state.customers}
                proofs={state.proofs}
                vehicles={state.vehicles}
                onSaveCustomer={(c, isNew) => handleSaveFolder('customers', c, isNew)}
                onDeleteCustomer={(id) => handleDeleteFolder('customers', id)}
                onOpenQuoteForCustomer={(c) => {
                  setPreselectedCustomer(c);
                  setActiveTab('quotation');
                }}
                onOpenGreetForCustomer={(c) => openQuickGreet(c)}
                onToast={showToast}
              />
            )}

            {activeTab === 'proofs' && (
              <ProofsTab
                uid={fbUser?.uid || null}
                lang={state.lang}
                proofs={state.proofs}
                vehicles={state.vehicles}
                customers={state.customers}
                openTrigger={proofOpenTrigger}
                onSaveProof={(p, isNew) => handleSaveFolder('proofs', p, isNew)}
                onDeleteProof={(id) => handleDeleteFolder('proofs', id)}
                onAutoSaveCustomer={handleAutoSaveCustomer}
                onOpenMadam={() => setMadamOpen(true)}
                onOpenMobileVisitMode={() => setVisitMode(true)}
                onOpenGreetForCustomer={(c) => openQuickGreet(c)}
                onToast={showToast}
              />
            )}

            {activeTab === 'vehicles' && (
              <VehiclesTab
                uid={fbUser?.uid || null}
                profile={state.profile}
                vehicles={state.vehicles}
                onSaveVehicle={(v, isNew) => handleSaveFolder('vehicles', v, isNew)}
                onDeleteVehicle={(id) => handleDeleteFolder('vehicles', id)}
                onGoToEmi={(vehId) => {
                  setPreselectedVehId(vehId);
                  setActiveTab('quotation');
                }}
                onOpenShowroom={() => setShowroomMode(true)}
                onToast={showToast}
              />
            )}

            {activeTab === 'showroomAdmin' && (
              <ShowroomAdminHub
                uid={fbUser?.uid || null}
                lang={state.lang}
                profile={state.profile}
                vehicles={state.vehicles}
                connectedEmail={fbUser?.email || null}
                onConnectGmail={handleConnectGmail}
                onSaveProfile={(p) => handleSaveProfileAndPin(p, state.pin)}
                onSaveVehicle={(v, isNew) => handleSaveFolder('vehicles', v, isNew)}
                onDeleteVehicle={(id) => handleDeleteFolder('vehicles', id)}
                onOpenCustomerPreview={() => setShowroomMode(true)}
                onSyncLiveShowroomNow={handleSyncLiveShowroomNow}
                onToast={showToast}
              />
            )}

            {activeTab === 'ops' && (
              <OperationsTab
                profile={state.profile}
                ledger={state.ledger}
                testDrives={state.testDrives}
                expenses={state.expenses}
                brokers={state.brokers}
                services={state.services}
                vehicles={state.vehicles}
                customers={state.customers}
                registrations={state.registrations}
                deliveries={state.deliveries}
                onSaveItem={(folder, item, isNew) => handleSaveFolder(folder, item, isNew)}
                onDeleteItem={(folder, id) => handleDeleteFolder(folder, id)}
                onSaveDelivery={(d, isNew) => handleSaveFolder('deliveries', d, isNew)}
                onDeleteDelivery={(id) => handleDeleteFolder('deliveries', id)}
                onPrintPaper={triggerPrintNodeById}
                onToast={showToast}
              />
            )}

            {activeTab === 'stationery' && (
              <StationeryTab
                uid={fbUser?.uid || null}
                lang={state.lang}
                profile={state.profile}
                entries={state.stationery}
                onSaveEntry={(s, isNew) => handleSaveFolder('stationery', s, isNew)}
                onDeleteEntry={(id) => handleDeleteFolder('stationery', id)}
                onSaveRegularItems={handleSaveRegularStationery}
                onPrintPaper={triggerPrintNodeById}
                onToast={showToast}
              />
            )}

            {activeTab === 'playbook' && (
              <PlaybookPlansTab
                lang={state.lang}
                profile={state.profile}
                playbook={state.playbook}
                plans={state.plans}
                onSavePlaybook={(pb, isNew) => handleSaveFolder('playbook', pb, isNew)}
                onDeletePlaybook={(id) => handleDeleteFolder('playbook', id)}
                onSavePlans={handleSavePlans}
                onSendPlaybookToCustomers={(scriptText) => {
                  setGreetingInitialMsg(scriptText);
                  setActiveTab('target');
                  showToast(tr(state.lang, 'প্লে-বুক স্ক্রিপ্ট স্মার্ট গ্রিটিংয়ে লোড হয়েছে!', 'Playbook script loaded into Smart Greeter!'));
                }}
                onPrintWeeklyPlan={() => triggerPrintNodeById('weeklyPlanPaper')}
                onSyncSheet={handleRequestSyncSheet}
                onToast={showToast}
              />
            )}

            {activeTab === 'activities' && (
              <ActivitiesTab
                lang={state.lang}
                profile={state.profile}
                activities={state.activities}
                proofs={state.proofs}
                checkins={state.checkins}
                onSaveActivity={(a, isNew) => handleSaveFolder('activities', a, isNew)}
                onDeleteActivity={(id) => handleDeleteFolder('activities', id)}
                onSaveCheckin={(c, isNew) => handleSaveFolder('checkins', c, isNew)}
                onDeleteCheckin={(id) => handleDeleteFolder('checkins', id)}
                onToast={showToast}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsTab
                profile={state.profile}
                customers={state.customers}
                proofs={state.proofs}
                onPrintHtml={handlePrintFromTab}
                onOpenPPT={() => {
                  setPptCompId(undefined);
                  setPptInitialSlide(0);
                  setPptOpen(true);
                }}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsTab
                uid={fbUser?.uid || null}
                state={state}
                connectedEmail={fbUser?.email || null}
                hasSheetsToken={hasSheetsToken}
                sheetsBusy={sheetsBusy}
                onSaveProfile={handleSaveProfileAndPin}
                onChangeLang={handleChangeLang}
                onConnectGoogleSheets={handleConnectGoogleSheets}
                onCreateBackupSheet={handleCreateBackupSheet}
                onRequestSyncSheet={handleRequestSyncSheet}
                onOpenMobileVisitMode={() => setVisitMode(true)}
                onOpenShowroom={() => setShowroomMode(true)}
                onOpenStationery={() => setActiveTab('stationery')}
                onRestoreBackup={handleRestoreBackup}
                onFactoryReset={handleFactoryReset}
                onOpenVCard={() => setVcardOpen(true)}
                onToast={showToast}
              />
            )}
          </main>
        </div>
      </div>

      {/* Executive Summary & 1-Click EOD Boss Report Modal */}
      {execOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-5 space-y-4 my-6">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-sm flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-rose-600" />
                {eodMode ? '1-Click Daily EOD Boss Report' : 'Higher Management Executive Summary'}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEodMode(false)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    !eodMode ? 'bg-slate-900 text-white dark:bg-emerald-600' : 'border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  Executive Overview
                </button>
                <button
                  type="button"
                  onClick={() => setEodMode(true)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    eodMode ? 'bg-rose-600 text-white' : 'border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  Daily EOD Boss
                </button>
                <button type="button" onClick={() => setExecOpen(false)} className="px-2.5 py-1 rounded-lg border text-xs">
                  ✕
                </button>
              </div>
            </div>

            {eodMode ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                    <div className="text-[10px] text-slate-500">আজকের ভিজিট</div>
                    <b className="text-base text-emerald-700 dark:text-emerald-300">{executiveSummary.visitsToday}</b>
                  </div>
                  <div className="p-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800">
                    <div className="text-[10px] text-slate-500">আজকের কোটেশন</div>
                    <b className="text-base text-sky-700 dark:text-sky-300">{executiveSummary.quotesToday}</b>
                  </div>
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                    <div className="text-[10px] text-slate-500">Hot লিড</div>
                    <b className="text-base text-rose-700 dark:text-rose-300">{executiveSummary.hotCount}</b>
                  </div>
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                    <div className="text-[10px] text-slate-500">টেস্ট ড্রাইভ বাকি</div>
                    <b className="text-base text-amber-700 dark:text-amber-300">{executiveSummary.scheduledDrives}</b>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap font-sans p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 leading-relaxed">
                  {eodReportText}
                </pre>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(eodReportText);
                      showToast(tr(state.lang, 'EOD বস রিপোর্ট কপি হয়েছে!', 'EOD Boss Report copied!'));
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" /> কপি করুন
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(eodReportText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp বসকে পাঠান
                  </a>
                </div>
              </div>
            ) : (
              <>
                <div id="execSummaryPaper" className="report-paper space-y-3">
                  <div className="report-paper-hd">
                    <div>
                      <h2 className="text-lg font-extrabold text-emerald-800">{brands.primary}</h2>
                      <div className="text-[11px] font-bold text-rose-700">{brands.secondary}</div>
                      <div className="text-xs">{state.profile.name} · {state.profile.role}</div>
                    </div>
                    <div className="text-right text-xs">
                      <b>EXECUTIVE SUMMARY</b>
                      <br />
                      {executiveSummary.todayStr}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200">
                      <div className="text-[10px] text-slate-500">Total Leads</div>
                      <b className="text-base">{state.customers.length}</b>
                    </div>
                    <div className="p-2.5 rounded bg-rose-50 border border-rose-200">
                      <div className="text-[10px] text-slate-500">Hot Leads</div>
                      <b className="text-base text-rose-700">{executiveSummary.hotCount}</b>
                    </div>
                    <div className="p-2.5 rounded bg-amber-50 border border-amber-200">
                      <div className="text-[10px] text-slate-500">Field Visits</div>
                      <b className="text-base">{state.proofs.length}</b>
                    </div>
                    <div className="p-2.5 rounded bg-sky-50 border border-sky-200">
                      <div className="text-[10px] text-slate-500">Closed Sales</div>
                      <b className="text-base">{executiveSummary.wonCount}</b>
                    </div>
                  </div>
                  <div className="text-xs space-y-1">
                    <div><b>Field Visits Breakdown:</b> Customer Visits: {executiveSummary.customerVisitsTotal} | Official / Others: {executiveSummary.officialVisitsTotal} (Today: {executiveSummary.customerVisitsToday} Customer, {executiveSummary.officialVisitsToday} Official)</div>
                    <div><b>Total Sales Volume:</b> {bdt(executiveSummary.salesTotal)}</div>
                    <div><b>Saved Quotations:</b> {state.quotations.length}</div>
                    <div><b>TA/DA Expenses:</b> {bdt(executiveSummary.totalExp)}</div>
                    <div><b>CEO / Weekly Focus:</b> {state.plans.weeklyPlan}</div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadElementAsPdf('execSummaryPaper', 'OPUS_Executive_Summary')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF ফাইল
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerPrintNodeById('execSummaryPaper')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" /> PDF প্রিন্ট
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const html = document.getElementById('execSummaryPaper')?.innerHTML || '';
                      downloadWordDoc(html, 'OPUS_Executive_Summary');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <FileText className="w-3.5 h-3.5" /> Word (.doc)
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `*${state.profile.company} - Executive Summary (${executiveSummary.todayStr})*\nStaff: ${state.profile.name}\nTotal Leads: ${state.customers.length} (Hot: ${executiveSummary.hotCount})\nField Visits: ${state.proofs.length}\nClosed Sales: ${executiveSummary.wonCount} (${bdt(executiveSummary.salesTotal)})\nFocus: ${state.plans.weeklyPlan}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp শেয়ার
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Madam Verification Showcase Modal */}
      {madamOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full p-5 space-y-4 my-6">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-700" /> Madam / Authority Field Verification Showcase
                </h3>
                <p className="text-[11px] text-slate-500">
                  সব ফিল্ড ভিজিট প্রুফ, ছবি, ভিডিও, অডিও ও GPS ম্যাপ এক নজরে দেখুন
                </p>
              </div>
              <button type="button" onClick={() => setMadamOpen(false)} className="px-2.5 py-1 rounded-lg border text-xs">
                ✕
              </button>
            </div>

            {state.proofs.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500">কোনো ভিজিট প্রুফ নেই।</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto pr-1">
                {state.proofs.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2 text-xs"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <strong className="text-sm">{p.name}</strong>{' '}
                        <span className="text-slate-500">({p.phone || '—'})</span>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                          {p.veh || '—'} · {p.comp || '—'}
                        </div>
                      </div>
                      <span className="text-[10px] text-slate-500 shrink-0">{p.date}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      <MapPin className="w-3 h-3 inline text-rose-600 mr-1" />
                      {p.loc || p.shortLoc || 'অবস্থান নেই'}
                    </div>
                    {p.notes && <p className="text-[11px] text-slate-500">{p.notes}</p>}
                    {p.mediaItems?.length > 0 && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        {p.mediaItems.map((m) => (
                          <MediaPreviewCard key={m.id} item={m} compact />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Greeting Modal */}
      {greetModalTarget && (
        <div className="no-print fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm">গ্রিটিং ও কোটেশন লিংক পাঠান</h3>
              <button
                type="button"
                onClick={() => setGreetModalTarget(null)}
                className="px-2 py-1 rounded border"
              >
                ✕
              </button>
            </div>
            <div>
              <strong>{greetModalTarget.name}</strong> ({greetModalTarget.phone})
            </div>
            <textarea
              rows={5}
              value={greetModalText}
              onChange={(e) => setGreetModalText(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex flex-wrap gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(greetModalText);
                  showToast('মেসেজ কপি হয়েছে!');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold"
              >
                <Copy className="w-3.5 h-3.5" /> কপি
              </button>
              <a
                href={`https://wa.me/${waDigits(greetModalTarget.phone)}?text=${encodeURIComponent(greetModalText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
              >
                <Send className="w-3.5 h-3.5" /> WhatsApp পাঠান
              </a>
              {greetModalTarget.email && (
                <a
                  href={`mailto:${encodeURIComponent(greetModalTarget.email)}?subject=${encodeURIComponent(
                    `${state.profile.company} — FAW & Changan Details`
                  )}&body=${encodeURIComponent(greetModalText)}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
                >
                  <Mail className="w-3.5 h-3.5" /> Email
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Digital Visiting Card Modal with QR Code */}
      {vcardOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm">ডিজিটাল ভিজিটিং কার্ড ও QR</h3>
              <button type="button" onClick={() => setVcardOpen(false)} className="px-2 py-1 rounded border text-xs">
                ✕
              </button>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#0b1f3b] via-emerald-900 to-[#991b1b] text-white p-5 space-y-3 shadow-xl">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black tracking-wide">{brands.primary}</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-white/15 font-bold shrink-0">{brands.shortTag}</span>
              </div>
              <div className="text-[11px] text-amber-200 font-semibold">{brands.secondary}</div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <div className="text-base font-extrabold">{state.profile.name}</div>
                  <div className="text-xs text-emerald-200 font-semibold">{state.profile.role}</div>
                </div>
                <QrCodeCanvas value={vcardUrl} size={88} alt="OPUS Visiting Card QR" />
              </div>
              <div className="text-xs space-y-1 pt-2 border-t border-white/15 text-slate-200">
                <div><Building2 className="w-3.5 h-3.5 inline mr-1.5" />{brands.combined}</div>
                <div><MessageCircle className="w-3.5 h-3.5 inline mr-1.5" />{state.profile.phone}</div>
                <div><Mail className="w-3.5 h-3.5 inline mr-1.5" />{state.profile.email}</div>
                <div className="text-[11px] opacity-90">{state.profile.address}</div>
              </div>
            </div>

            <div className="flex gap-2 justify-end text-xs">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(vcardUrl);
                  showToast('ভিজিটিং কার্ড তথ্য কপি হয়েছে!');
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold"
              >
                <Copy className="w-3.5 h-3.5" /> তথ্য কপি
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(vcardUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
              >
                <Send className="w-3.5 h-3.5" /> WhatsApp শেয়ার
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Executive & 1-Click Competitor Battlecards PPT Deck */}
      <CompetitorPptModal
        open={pptOpen}
        initialSlide={pptInitialSlide}
        initialCompetitorId={pptCompId}
        lang={state.lang}
        profile={state.profile}
        plans={state.plans}
        vehicles={state.vehicles}
        competitors={state.competitors}
        customers={state.customers}
        proofs={state.proofs}
        quotations={state.quotations}
        testDrives={state.testDrives}
        executiveSummary={executiveSummary}
        onClose={() => setPptOpen(false)}
        onEditCompetitors={() => {
          setPptOpen(false);
          setActiveTab('intelligence');
        }}
        onPrintPaper={triggerPrintNodeById}
      />

      {/* Explicit Confirmation Dialog Before Updating Google Sheets */}
      {sheetConfirmOpen && (
        <div className="no-print fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">
                    {tr(state.lang, 'Google Sheet আপডেট নিশ্চিত করুন', 'Confirm Google Sheet Sync')}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Sheet ID: {state.profile.sheetId}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSheetConfirmOpen(false)}
                className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <p>
                {tr(
                  state.lang,
                  'নিচের ট্যাবগুলোতে বর্তমান অ্যাপের ডেটা আপডেট/ওভাররাইট করা হবে:',
                  'This will update/overwrite these spreadsheet tabs with your current workspace data:'
                )}
              </p>
              <ul className="list-disc pl-5 space-y-0.5 font-semibold">
                <li>Customers ({state.customers.length} rows)</li>
                <li>VisitProofs ({state.proofs.length} rows)</li>
                <li>Quotations ({state.quotations.length} rows)</li>
                <li>WeeklyPlan ({state.plans.weeklyRows?.length || 0} rows + {state.plans.dayPlans?.length || 0} logs)</li>
              </ul>
            </div>

            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSheetConfirmOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
              >
                {tr(state.lang, 'বাতিল', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmSyncSheet}
                disabled={sheetsBusy}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
              >
                {sheetsBusy
                  ? tr(state.lang, 'সিঙ্ক হচ্ছে...', 'Syncing...')
                  : tr(state.lang, 'হ্যাঁ, শিট আপডেট করুন', 'Yes, Update Google Sheet')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating 5-Second Quick Action & Spot EMI Dock */}
      <QuickActionDock
        lang={state.lang}
        vehicles={state.vehicles}
        onSwitchTab={setActiveTab}
        onOpenCompetitorPpt={() => {
          setPptCompId(undefined);
          setPptInitialSlide(1);
          setPptOpen(true);
        }}
        onOpenNewProof={() => {
          setActiveTab('proofs');
          setProofOpenTrigger((n) => n + 1);
        }}
        onOpenEodBossSummary={() => {
          setEodMode(true);
          setExecOpen(true);
        }}
      />

      {/* Offline Status Pill */}
      <OfflineIndicator lang={state.lang} />

      {/* Prominent Top-Center Save & Status Notification */}
      {toastMsg && (
        <div className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[120] max-w-[92vw] bg-emerald-800 text-white px-4 py-3 rounded-2xl shadow-2xl border-2 border-emerald-300/60 text-xs sm:text-sm font-bold flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
          <span>{toastMsg}</span>
          <button
            type="button"
            onClick={() => setToastMsg('')}
            className="ml-1 px-1.5 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[11px]"
          >
            ✕
          </button>
        </div>
      )}

      {/* Print Container (Populated safely by cloneNode) */}
      <div id="printArea" ref={printAreaRef} />
    </>
  );
}
