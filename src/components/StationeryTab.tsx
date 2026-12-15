import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  FileText,
  MessageCircle,
  Package,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { uploadMediaFile } from '../lib/firebaseSync';
import { getBrandNames, tr } from '../lib/i18n';
import {
  amountWords,
  bdt,
  buildStationeryRef,
  downloadElementAsPdf,
  downloadWordDoc,
  formatBdt,
} from '../lib/utils';
import {
  Lang,
  MediaItem,
  StationeryCashMemo,
  StationeryEntry,
  StationeryItem,
  StationeryPresetItem,
  StationeryStatus,
  UserProfile,
} from '../types';
import { MediaPreviewCard } from './MediaCaptureVault';

const DRAFT_STORAGE_KEY = 'opus_stationery_draft_v2';
const REGULAR_STORAGE_KEY = 'opus_stationery_regular_v1';

type EditorStep = 'quotation' | 'advance' | 'adjustment';

interface StationeryDraft {
  editingId: string | null;
  refNo: string;
  date: string;
  recipient: string;
  department: string;
  items: StationeryItem[];
  advanceAmount: number;
  advanceDate: string;
  advanceMethod: string;
  receiptNo: string;
  cashMemos: StationeryCashMemo[];
  discountAmount: number;
  manualActualTotal: number | null;
  receiptMedia: MediaItem[];
  managerName: string;
  status: StationeryStatus;
  notes: string;
  editorStep: EditorStep;
  savedAt?: string;
}

function loadStationeryDraft(): StationeryDraft | null {
  try {
    const raw =
      localStorage.getItem(DRAFT_STORAGE_KEY) ||
      localStorage.getItem('opus_stationery_draft_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StationeryDraft> & {
      paperMode?: 'quotation' | 'adjustment';
    };
    if (!parsed || typeof parsed !== 'object') return null;
    const step: EditorStep =
      parsed.editorStep ||
      (parsed.paperMode === 'adjustment' ? 'adjustment' : 'quotation');
    return {
      ...(parsed as StationeryDraft),
      editorStep: step,
      cashMemos: Array.isArray(parsed.cashMemos) ? parsed.cashMemos : [],
    };
  } catch {
    return null;
  }
}

function saveStationeryDraftSafe(draft: StationeryDraft): void {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    try {
      const compact: StationeryDraft = {
        ...draft,
        receiptMedia: (draft.receiptMedia || []).map((m) =>
          m.url?.startsWith('data:') ? { ...m, url: '' } : m
        ),
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore if browser storage blocked
    }
  }
}

function loadLocalRegularItems(): StationeryPresetItem[] {
  try {
    const raw = localStorage.getItem(REGULAR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StationeryPresetItem[]) : [];
  } catch {
    return [];
  }
}

interface StationeryTabProps {
  uid: string | null;
  lang: Lang;
  profile: UserProfile;
  entries: StationeryEntry[];
  onSaveEntry: (entry: StationeryEntry, isNew: boolean) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onSaveRegularItems?: (items: StationeryPresetItem[]) => Promise<void>;
  onPrintPaper: (elementId: string) => void;
  onToast: (msg: string) => void;
}

const DEFAULT_ROW: StationeryItem = {
  name: '',
  unit: 'Pcs',
  qty: 1,
  estRate: 0,
  actualRate: 0,
};

export const StationeryTab: React.FC<StationeryTabProps> = ({
  uid,
  lang,
  profile,
  entries,
  onSaveEntry,
  onDeleteEntry,
  onSaveRegularItems,
  onPrintPaper,
  onToast,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const initialDraft = useMemo(() => loadStationeryDraft(), []);

  const [editingId, setEditingId] = useState<string | null>(initialDraft?.editingId ?? null);
  const [refNo, setRefNo] = useState<string>(
    () => initialDraft?.refNo || buildStationeryRef(entries.length, profile, entries)
  );
  const [date, setDate] = useState(() => initialDraft?.date || today);
  const [recipient, setRecipient] = useState(
    () => initialDraft?.recipient || 'Miss Phoebe (Accounts & Admin)'
  );
  const [department, setDepartment] = useState(
    () => initialDraft?.department || 'Head Office & Commercial Sales Dept.'
  );
  const [items, setItems] = useState<StationeryItem[]>(() =>
    initialDraft?.items?.length ? initialDraft.items : [{ ...DEFAULT_ROW }]
  );
  const [advanceAmount, setAdvanceAmount] = useState<number>(() => initialDraft?.advanceAmount || 0);
  const [advanceDate, setAdvanceDate] = useState(() => initialDraft?.advanceDate || today);
  const [advanceMethod, setAdvanceMethod] = useState(() => initialDraft?.advanceMethod || 'Cash');
  const [receiptNo, setReceiptNo] = useState(() => initialDraft?.receiptNo || '');
  const [cashMemos, setCashMemos] = useState<StationeryCashMemo[]>(() =>
    initialDraft?.cashMemos?.length ? initialDraft.cashMemos : []
  );
  const [discountAmount, setDiscountAmount] = useState<number>(() => initialDraft?.discountAmount || 0);
  const [manualActualTotal, setManualActualTotal] = useState<number | null>(
    initialDraft?.manualActualTotal ?? null
  );
  const [receiptMedia, setReceiptMedia] = useState<MediaItem[]>(
    () => initialDraft?.receiptMedia || []
  );
  const [managerName, setManagerName] = useState(() => initialDraft?.managerName || '');
  const [status, setStatus] = useState<StationeryStatus>(() => initialDraft?.status || 'Quotation');
  const [notes, setNotes] = useState(() => initialDraft?.notes || '');
  const [editorStep, setEditorStep] = useState<EditorStep>(
    () => initialDraft?.editorStep || 'quotation'
  );
  const [lastAutoSaved, setLastAutoSaved] = useState<string>(
    () => initialDraft?.savedAt || ''
  );

  const [refLookupQuery, setRefLookupQuery] = useState('');
  const [showItemRatesInAdjust, setShowItemRatesInAdjust] = useState(false);
  const [justSettledRef, setJustSettledRef] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  // User-curated Regular Items (starts empty; only shows what user explicitly saves)
  const [regularItems, setRegularItems] = useState<StationeryPresetItem[]>(() =>
    profile.regularStationery?.length ? profile.regularStationery : loadLocalRegularItems()
  );

  useEffect(() => {
    if (Array.isArray(profile.regularStationery) && profile.regularStationery.length > 0) {
      setRegularItems(profile.regularStationery);
      try {
        localStorage.setItem(REGULAR_STORAGE_KEY, JSON.stringify(profile.regularStationery));
      } catch {
        // ignore
      }
    }
  }, [profile.regularStationery]);

  // Explicit custom item input form
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState('Pcs');
  const [customQty, setCustomQty] = useState(1);
  const [customRate, setCustomRate] = useState(0);

  const [saving, setSaving] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const editorTopRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  const brands = getBrandNames(profile);

  const paperMode: 'quotation' | 'adjustment' =
    editorStep === 'quotation' ? 'quotation' : 'adjustment';

  const standaloneStationeryUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?mode=stationery#stationery';
    const base = window.location.origin.replace('://ais-dev-', '://ais-pre-');
    return `${base}/?mode=stationery#stationery`;
  }, []);

  const buildCurrentDraft = useCallback(
    (): StationeryDraft => ({
      editingId,
      refNo,
      date,
      recipient,
      department,
      items,
      advanceAmount,
      advanceDate,
      advanceMethod,
      receiptNo,
      cashMemos,
      discountAmount,
      manualActualTotal,
      receiptMedia,
      managerName,
      status,
      notes,
      editorStep,
      savedAt: new Date().toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    }),
    [
      editingId,
      refNo,
      date,
      recipient,
      department,
      items,
      advanceAmount,
      advanceDate,
      advanceMethod,
      receiptNo,
      cashMemos,
      discountAmount,
      manualActualTotal,
      receiptMedia,
      managerName,
      status,
      notes,
      editorStep,
    ]
  );

  // MS Word-style automatic draft saving + flush before phone call / screen lock / unload
  useEffect(() => {
    const t = setTimeout(() => {
      const d = buildCurrentDraft();
      saveStationeryDraftSafe(d);
      setLastAutoSaved(d.savedAt || '');
    }, 250);
    return () => clearTimeout(t);
  }, [buildCurrentDraft]);

  useEffect(() => {
    const flushNow = () => {
      const d = buildCurrentDraft();
      saveStationeryDraftSafe(d);
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [buildCurrentDraft]);

  const persistRegularList = async (next: StationeryPresetItem[]) => {
    setRegularItems(next);
    try {
      localStorage.setItem(REGULAR_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (onSaveRegularItems) {
      await onSaveRegularItems(next);
    }
  };

  const cleanDiscount = Math.max(0, Number(discountAmount) || 0);

  const grossQuotedTotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.estRate) || 0), 0),
    [items]
  );

  const quotedTotal = Math.max(0, grossQuotedTotal - cleanDiscount);

  const computedItemActualTotal = useMemo(
    () =>
      items.reduce(
        (s, it) => s + (Number(it.qty) || 0) * (Number(it.actualRate || it.estRate) || 0),
        0
      ),
    [items]
  );

  const cashMemosTotal = useMemo(
    () => cashMemos.reduce((s, m) => s + (Math.max(0, Number(m.amount) || 0)), 0),
    [cashMemos]
  );

  const hasMemoAmounts = cashMemos.some((m) => (Number(m.amount) || 0) > 0);

  const grossActualTotal = useMemo(() => {
    if (manualActualTotal !== null) return Math.max(0, manualActualTotal);
    if (hasMemoAmounts) return cashMemosTotal;
    return computedItemActualTotal;
  }, [manualActualTotal, hasMemoAmounts, cashMemosTotal, computedItemActualTotal]);

  const actualTotal = Math.max(0, grossActualTotal - cleanDiscount);

  const combinedReceiptLabel = useMemo(() => {
    const cleanMemos = cashMemos.filter((m) => m.memoNo.trim() || Number(m.amount) > 0);
    if (cleanMemos.length > 0) {
      return cleanMemos
        .map(
          (m, idx) =>
            `${m.memoNo.trim() || `Memo #${idx + 1}`}${m.amount ? ` (৳${formatBdt(m.amount)})` : ''}`
        )
        .join(', ');
    }
    return receiptNo.trim();
  }, [cashMemos, receiptNo]);

  // Quote vs Advance comparison (e.g., Quoted 4,600 vs Advance 4,500 = 100 shortfall)
  const quoteVsAdvanceDiff = quotedTotal - advanceAmount;
  // Advance vs Actual Spend settlement (+ means refund to Miss Phoebe, - means Miss Phoebe owes user)
  const refundToAccounts = advanceAmount - actualTotal;

  const summaryTotals = useMemo(() => {
    const totalQuoted = entries.reduce((a, e) => a + (e.quotedTotal || 0), 0);
    const totalAdv = entries.reduce((a, e) => a + (e.advanceAmount || 0), 0);
    const totalActual = entries.reduce((a, e) => a + (e.actualTotal || 0), 0);
    const settledCount = entries.filter((e) => e.status === 'Settled').length;
    return {
      totalQuoted,
      totalAdv,
      totalActual,
      netDiff: totalAdv - totalActual,
      settledCount,
    };
  }, [entries]);

  const scrollToEditor = () => {
    editorTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const resetNewForm = () => {
    setEditingId(null);
    setRefNo(buildStationeryRef(entries.length, profile, entries));
    setDate(today);
    setRecipient('Miss Phoebe (Accounts & Admin)');
    setDepartment('Head Office & Commercial Sales Dept.');
    setItems([{ ...DEFAULT_ROW }]);
    setAdvanceAmount(0);
    setAdvanceDate(today);
    setAdvanceMethod('Cash');
    setReceiptNo('');
    setCashMemos([]);
    setDiscountAmount(0);
    setManualActualTotal(null);
    setReceiptMedia([]);
    setManagerName('');
    setStatus('Quotation');
    setNotes('');
    setEditorStep('quotation');
    setJustSettledRef(null);
    setRefLookupQuery('');
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    scrollToEditor();
    onToast(tr(lang, 'নতুন ফাঁকা রিকুইজিশন প্রস্তুত!', 'Started a fresh requisition draft!'));
  };

  const loadEntryToEditor = (entry: StationeryEntry, targetStep?: EditorStep) => {
    setEditingId(entry.id);
    setRefNo(entry.refNo);
    setDate(entry.date);
    setRecipient(
      (entry.recipient || 'Miss Phoebe (Accounts & Admin)').replace(/Miss Privi/gi, 'Miss Phoebe')
    );
    setDepartment(entry.department || 'Head Office & Commercial Sales Dept.');
    setItems(
      entry.items?.length
        ? entry.items.map((x) => ({
            ...x,
            actualRate: x.actualRate > 0 ? x.actualRate : x.estRate,
          }))
        : [{ ...DEFAULT_ROW }]
    );
    setAdvanceAmount(entry.advanceAmount || 0);
    setAdvanceDate(entry.advanceDate || today);
    setAdvanceMethod(entry.advanceMethod || 'Cash');
    setReceiptNo(entry.receiptNo || '');

    const savedDiscount = Math.max(0, Number(entry.discountAmount) || 0);
    setDiscountAmount(savedDiscount);

    const savedMemos = Array.isArray(entry.cashMemos) ? entry.cashMemos.map((m) => ({ ...m })) : [];
    setCashMemos(savedMemos);

    const memoSum = savedMemos.reduce((s, m) => s + (Number(m.amount) || 0), 0);
    const calcItemAct = (entry.items || []).reduce(
      (s, it) => s + (it.qty || 0) * ((it.actualRate || it.estRate) || 0),
      0
    );

    if (savedMemos.length > 0 && Math.max(0, memoSum - savedDiscount) === (entry.actualTotal || 0)) {
      setManualActualTotal(null);
    } else if (
      (entry.actualTotal || 0) > 0 &&
      Math.max(0, calcItemAct - savedDiscount) !== (entry.actualTotal || 0)
    ) {
      setManualActualTotal((entry.actualTotal || 0) + savedDiscount);
    } else {
      setManualActualTotal(null);
    }

    setReceiptMedia(entry.receiptMedia || []);
    setManagerName(entry.managerName || '');
    setStatus(entry.status || 'Quotation');
    setNotes(entry.notes || '');
    setJustSettledRef(null);
    setRefLookupQuery('');

    if (targetStep) {
      setEditorStep(targetStep);
      if (targetStep === 'adjustment' && savedMemos.length === 0) {
        setCashMemos([{ memoNo: entry.receiptNo || 'Memo #01', date: today, amount: 0, shopName: '' }]);
      }
    } else if (entry.status === 'Purchased' || entry.status === 'Settled') {
      setEditorStep('adjustment');
    } else if (entry.advanceAmount > 0 || entry.status === 'Advance Taken') {
      setEditorStep('advance');
    } else {
      setEditorStep('quotation');
    }

    scrollToEditor();
    onToast(tr(lang, `${entry.refNo} এডিটরে লোড হয়েছে!`, `Loaded ${entry.refNo} into editor!`));
  };

  // Smart Ref Auto-Lookup for Adjustment / Advance Mode
  const matchingLookupEntry = useMemo(() => {
    const q = refLookupQuery.trim().toLowerCase();
    if (!q) return null;
    // 1. Exact Ref match
    const exact = entries.find((e) => e.refNo.toLowerCase() === q);
    if (exact) return exact;
    // 2. Numeric serial match (e.g. "01" or "1" matches OPUS/STN/26-12/FAY/01)
    if (/^\d+$/.test(q)) {
      const padded = q.padStart(2, '0');
      const bySerial = entries.find((e) => {
        const m = e.refNo.trim().match(/(\d+)$/);
        return m && (m[1] === padded || m[1] === q || parseInt(m[1], 10) === parseInt(q, 10));
      });
      if (bySerial) return bySerial;
    }
    // 3. Partial substring match
    return (
      entries.find(
        (e) =>
          e.refNo.toLowerCase().includes(q) ||
          (e.date || '').includes(q) ||
          (e.recipient || '').toLowerCase().includes(q)
      ) || null
    );
  }, [refLookupQuery, entries]);

  const handleLoadFromLookup = (target?: StationeryEntry | null) => {
    const match = target || matchingLookupEntry;
    if (!match) {
      onToast(
        tr(
          lang,
          'এই রেফারেন্স নম্বরের কোনো কোটেশন পাওয়া যায়নি।',
          'No quotation found for that reference number.'
        )
      );
      return;
    }
    loadEntryToEditor(match, editorStep === 'quotation' ? 'adjustment' : editorStep);
  };

  const addRegularItem = (preset: StationeryPresetItem) => {
    let suggestedRate = preset.estRate;
    for (const prev of entries) {
      const match = prev.items?.find((i) => i.name.toLowerCase() === preset.name.toLowerCase());
      if (match && (match.actualRate || match.estRate)) {
        suggestedRate = match.actualRate || match.estRate;
        break;
      }
    }
    setItems((prev) => {
      const cleaned = prev.length === 1 && !prev[0].name.trim() ? [] : prev;
      return [
        ...cleaned,
        {
          name: preset.name,
          unit: preset.unit,
          qty: 1,
          estRate: suggestedRate,
          actualRate: suggestedRate,
        },
      ];
    });
    setManualActualTotal(null);
  };

  const saveToRegularLibrary = async (item: StationeryPresetItem) => {
    const cleanName = item.name.trim();
    if (!cleanName) return;
    const exists = regularItems.some((r) => r.name.toLowerCase() === cleanName.toLowerCase());
    const next = exists
      ? regularItems.map((r) =>
          r.name.toLowerCase() === cleanName.toLowerCase()
            ? { name: cleanName, unit: item.unit || 'Pcs', estRate: item.estRate || 0 }
            : r
        )
      : [{ name: cleanName, unit: item.unit || 'Pcs', estRate: item.estRate || 0 }, ...regularItems];
    await persistRegularList(next);
    onToast(
      tr(
        lang,
        `"${cleanName}" আপনার রেগুলার আইটেম লিস্টে সেভ হয়েছে!`,
        `Saved "${cleanName}" to My Regular Items!`
      )
    );
  };

  const removeFromRegularLibrary = async (nameToRemove: string) => {
    const next = regularItems.filter((r) => r.name !== nameToRemove);
    await persistRegularList(next);
    onToast(tr(lang, 'রেগুলার লিস্ট থেকে সরানো হয়েছে।', 'Removed from regular items.'));
  };

  const handleAddCustomItem = async (alsoSaveRegular = false) => {
    if (!customName.trim()) {
      onToast(tr(lang, 'আগে নতুন আইটেমের নাম লিখুন।', 'Enter custom item name first.'));
      return;
    }
    const cleanName = customName.trim();
    const cleanUnit = customUnit.trim() || 'Pcs';
    const rate = Math.max(0, Number(customRate) || 0);
    const qty = Math.max(1, Number(customQty) || 1);
    setItems((prev) => {
      const cleaned = prev.length === 1 && !prev[0].name.trim() ? [] : prev;
      return [
        ...cleaned,
        {
          name: cleanName,
          unit: cleanUnit,
          qty,
          estRate: rate,
          actualRate: rate,
        },
      ];
    });
    setManualActualTotal(null);
    if (alsoSaveRegular) {
      await saveToRegularLibrary({ name: cleanName, unit: cleanUnit, estRate: rate });
    } else {
      onToast(tr(lang, 'নতুন আইটেম তালিকায় যুক্ত হয়েছে!', 'Custom item added to list!'));
    }
    setCustomName('');
    setCustomQty(1);
    setCustomRate(0);
  };

  const updateItemRow = (idx: number, patch: Partial<StationeryItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
    if (patch.actualRate !== undefined || patch.qty !== undefined) {
      setManualActualTotal(null);
    }
  };

  const addCashMemoRow = () => {
    setCashMemos((prev) => [
      ...prev,
      {
        memoNo: `Memo #${String(prev.length + 1).padStart(2, '0')}`,
        date: today,
        amount: 0,
        shopName: '',
      },
    ]);
    setManualActualTotal(null);
  };

  const updateCashMemoRow = (idx: number, patch: Partial<StationeryCashMemo>) => {
    setCashMemos((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
    if (patch.amount !== undefined) {
      setManualActualTotal(null);
    }
  };

  const removeCashMemoRow = (idx: number) => {
    setCashMemos((prev) => prev.filter((_, i) => i !== idx));
    setManualActualTotal(null);
  };

  const handleUploadReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadingReceipt(true);
    const id = editingId || `stn_${Date.now()}`;
    try {
      const added: MediaItem[] = [];
      for (const f of Array.from(files).slice(0, 5)) {
        const res = await uploadMediaFile(uid, 'stationery', id, f, f.name, 'image');
        added.push({
          id: res.id,
          type: 'image',
          name: res.name,
          url: res.url,
          ...(res.storagePath ? { storagePath: res.storagePath } : {}),
          mimeType: res.mimeType,
          ...(res.localId ? { localId: res.localId } : {}),
        });
      }
      setReceiptMedia((prev) => [...prev, ...added].slice(0, 10));
      onToast(tr(lang, 'মানি রিসিট / ক্যাশ মেমো ছবি সংযুক্ত হয়েছে!', 'Cash memo receipt attached!'));
    } finally {
      e.target.value = '';
      setUploadingReceipt(false);
    }
  };

  const handleSave = async (overrideStatus?: StationeryStatus) => {
    if (saving) return;
    if (!items.length || items.every((i) => !i.name.trim())) {
      onToast(tr(lang, 'অন্তত ১টি স্টেশনারি আইটেম যোগ করুন।', 'Please add at least one stationery item.'));
      return;
    }
    setSaving(true);
    try {
      const isNew = !editingId;
      const id = editingId || `stn_${Date.now()}`;
      const cleanItems = items
        .filter((i) => i.name.trim())
        .map((i) => {
          const est = Math.max(0, Number(i.estRate) || 0);
          const act = Math.max(0, Number(i.actualRate) || 0);
          return {
            name: i.name.trim(),
            unit: i.unit.trim() || 'Pcs',
            qty: Math.max(1, Number(i.qty) || 1),
            estRate: est,
            actualRate: act > 0 ? act : est,
          };
        });

      const cleanMemos: StationeryCashMemo[] = cashMemos
        .filter((m) => m.memoNo.trim() || Number(m.amount) > 0 || (m.shopName || '').trim())
        .map((m, idx) => ({
          memoNo: m.memoNo.trim() || `Memo #${String(idx + 1).padStart(2, '0')}`,
          date: m.date || today,
          amount: Math.max(0, Number(m.amount) || 0),
          ...(m.shopName?.trim() ? { shopName: m.shopName.trim() } : {}),
        }));

      const nextStatus: StationeryStatus = overrideStatus || status;
      const finalRef = refNo.trim() || buildStationeryRef(entries.length, profile, entries);
      const receiptSummary = (combinedReceiptLabel || receiptNo.trim()).slice(0, 80);

      const entry: StationeryEntry = {
        id,
        refNo: finalRef,
        date: date || today,
        recipient: recipient.trim() || 'Miss Phoebe (Accounts & Admin)',
        department: department.trim() || 'Head Office & Commercial Sales Dept.',
        items: cleanItems,
        quotedTotal,
        advanceAmount: Math.max(0, Number(advanceAmount) || 0),
        advanceDate,
        advanceMethod,
        actualTotal: Math.max(0, Number(actualTotal) || 0),
        discountAmount: cleanDiscount,
        receiptNo: receiptSummary,
        cashMemos: cleanMemos,
        receiptMedia,
        managerName: managerName.trim(),
        status: nextStatus,
        notes: notes.trim(),
      };

      await onSaveEntry(entry, isNew);
      setEditingId(id);
      setRefNo(finalRef);
      setStatus(nextStatus);
      if (nextStatus === 'Settled') {
        setJustSettledRef(finalRef);
        onToast(
          tr(
            lang,
            `${finalRef} অ্যাডজাস্ট সম্পন্ন ও সেভ হয়েছে! এখনই মিস ফিবিকে পাঠাতে পারেন।`,
            `${finalRef} settled & saved! Ready to share with Miss Phoebe.`
          )
        );
      } else {
        setJustSettledRef(null);
        onToast(tr(lang, `${finalRef} সফলভাবে সেভ হয়েছে!`, `Saved ${finalRef}!`));
      }
    } finally {
      setSaving(false);
    }
  };

  const whatsappText = useMemo(() => {
    if (paperMode === 'quotation') {
      return `*${brands.primary} — Stationery Requirement Quotation*\nRef: ${refNo} | Date: ${date}\nTo: ${recipient}\n\nItems:\n${items
        .filter((it) => it.name.trim())
        .map(
          (it, i) =>
            `${i + 1}. ${it.name} (${it.qty} ${it.unit} × ৳${formatBdt(it.estRate)}) = ৳${formatBdt(
              it.qty * it.estRate
            )}`
        )
        .join('\n')}${
        cleanDiscount > 0 ? `\n\n• Gross Total: ৳${formatBdt(grossQuotedTotal)}\n• Less Shop Discount: -৳${formatBdt(cleanDiscount)}` : ''
      }\n\n*Total Quoted Amount: ৳${formatBdt(quotedTotal)}*\n(${amountWords(
        quotedTotal
      )})\n\nPrepared by: ${profile.name} (${profile.phone})`;
    }

    const memoLines = cashMemos.filter((m) => m.memoNo.trim() || Number(m.amount) > 0);
    const memoSection =
      memoLines.length > 0
        ? `\nCash Memos:\n${memoLines
            .map(
              (m, i) =>
                `• ${m.memoNo || `Memo #${i + 1}`} (${m.date || date}${m.shopName ? `, ${m.shopName}` : ''}): ৳${formatBdt(
                  m.amount
                )}`
            )
            .join('\n')}\n`
        : `\nReceipt/Memo No: ${combinedReceiptLabel || 'Attached'}\n`;

    const settlementLine =
      refundToAccounts > 0
        ? `*Balance Refundable to Accounts (Miss Phoebe): ৳${formatBdt(refundToAccounts)}*`
        : refundToAccounts < 0
          ? `*Excess Spent — Receivable from Accounts (Miss Phoebe): ৳${formatBdt(Math.abs(refundToAccounts))}*`
          : `*Final Settlement: Balanced (৳0)*`;

    return `*${brands.primary} — Stationery Advance Adjustment & Settlement*\nRef: ${refNo} | Date: ${date}\nTo: ${recipient}\n${memoSection}\n• Original Quotation: ৳${formatBdt(
      quotedTotal
    )}\n• Advance Taken (${advanceMethod}, ${advanceDate}): ৳${formatBdt(advanceAmount)}${
      quoteVsAdvanceDiff > 0 ? ` (৳${formatBdt(quoteVsAdvanceDiff)} short vs quote)` : ''
    }\n• Gross Memo Bill: ৳${formatBdt(grossActualTotal)}${
      cleanDiscount > 0 ? `\n• Less Shop Discount: -৳${formatBdt(cleanDiscount)}` : ''
    }\n• Net Actual Paid: ৳${formatBdt(actualTotal)}\n${settlementLine}\nStatus: ${status}\n\nPrepared by: ${profile.name} (${profile.phone})`;
  }, [
    paperMode,
    brands.primary,
    refNo,
    date,
    recipient,
    items,
    cleanDiscount,
    grossQuotedTotal,
    quotedTotal,
    profile.name,
    profile.phone,
    cashMemos,
    combinedReceiptLabel,
    refundToAccounts,
    advanceMethod,
    advanceDate,
    advanceAmount,
    quoteVsAdvanceDiff,
    grossActualTotal,
    actualTotal,
    status,
  ]);

  const getPaperHtml = () => paperRef.current?.innerHTML || '';

  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const ok = await downloadElementAsPdf(
        paperRef.current || 'stationeryPaper',
        `OPUS_Stationery_${refNo}`
      );
      if (ok) {
        onToast(tr(lang, 'PDF ফাইল ডাউনলোড হয়েছে!', 'PDF file downloaded!'));
      } else {
        onToast(tr(lang, 'PDF তৈরি করা যায়নি, অনুগ্রহ করে Print ব্যবহার করুন।', 'Could not export PDF.'));
      }
    } catch {
      onToast(tr(lang, 'PDF তৈরিতে সমস্যা হয়েছে, PDF প্রিন্ট ব্যবহার করুন।', 'PDF export error — use Print PDF.'));
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div ref={editorTopRef} className="space-y-4">
      {/* Top Department Banner & Isolated Account Summary */}
      <div className="bg-gradient-to-r from-[#0b1f3b] via-slate-900 to-emerald-900 text-white rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
              Isolated Accounts Ledger · Stationery Dept.
            </div>
            <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2 mt-0.5">
              <Package className="w-5 h-5 text-emerald-300" />
              {tr(
                lang,
                'স্টেশনারি রিকুইজিশন, মিস ফিবি অ্যাডভান্স ও ক্যাশ মেমো অ্যাডজাস্টমেন্ট',
                'Stationery Quotation, Miss Phoebe Advance & Cash Memo Adjustment'
              )}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {tr(
                lang,
                '১টি রেফারেন্সে কোটেশন তৈরি করুন → অ্যাডভান্স লিখুন → মেমো ১ ও ২ দিয়ে ফাইনাল অ্যাডজাস্টমেন্ট সেভ করুন (একই দাম দ্বিতীয়বার লিখতে হবে না)।',
                'Create quotation once → record advance → add Cash Memo 1 & 2 to settle automatically without re-typing prices.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(standaloneStationeryUrl);
                onToast(
                  tr(
                    lang,
                    'আলাদা স্টেশনারি অ্যাপ লিংক কপি হয়েছে!',
                    'Standalone Stationery link copied!'
                  )
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold shrink-0"
            >
              <Copy className="w-3.5 h-3.5" /> {tr(lang, 'আলাদা লিংক কপি', 'Copy App Link')}
            </button>
            <button
              type="button"
              onClick={resetNewForm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold shrink-0"
            >
              <Plus className="w-4 h-4" /> {tr(lang, 'নতুন রিকুইজিশন', 'New Requisition')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs pt-1">
          <div className="p-2.5 rounded-xl bg-white/10 border border-white/10">
            <div className="text-[10px] text-slate-300">মোট রিকুইজিশন ({entries.length})</div>
            <b className="text-sm sm:text-base tabular-nums">{bdt(summaryTotals.totalQuoted)}</b>
          </div>
          <div className="p-2.5 rounded-xl bg-white/10 border border-white/10">
            <div className="text-[10px] text-slate-300">মিস ফিবি থেকে অ্যাডভান্স</div>
            <b className="text-sm sm:text-base text-amber-300 tabular-nums">{bdt(summaryTotals.totalAdv)}</b>
          </div>
          <div className="p-2.5 rounded-xl bg-white/10 border border-white/10">
            <div className="text-[10px] text-slate-300">মেমো অনুযায়ী প্রকৃত খরচ</div>
            <b className="text-sm sm:text-base text-emerald-300 tabular-nums">{bdt(summaryTotals.totalActual)}</b>
          </div>
          <div className="p-2.5 rounded-xl bg-white/10 border border-white/10">
            <div className="text-[10px] text-slate-300">
              {summaryTotals.netDiff >= 0 ? 'মিস ফিবিকে ফেরত যোগ্য' : 'মিস ফিবি থেকে আরও পাবেন'}
            </div>
            <b className="text-sm sm:text-base text-rose-300 tabular-nums">
              {bdt(Math.abs(summaryTotals.netDiff))}
            </b>
          </div>
        </div>
      </div>

      {/* Prominent 3-Stage Step Switcher Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 min-w-[280px]">
          <button
            type="button"
            onClick={() => setEditorStep('quotation')}
            className={`px-3 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition border ${
              editorStep === 'quotation'
                ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>১. কোটেশন তৈরি</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorStep('advance')}
            className={`px-3 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition border ${
              editorStep === 'advance'
                ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
            }`}
          >
            <Wallet className="w-4 h-4 shrink-0" />
            <span>২. অ্যাডভান্স গ্রহণ</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditorStep('adjustment');
              if (cashMemos.length === 0) {
                setCashMemos([
                  { memoNo: receiptNo || 'Memo #01', date: today, amount: 0, shopName: '' },
                ]);
              }
            }}
            className={`px-3 py-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition border ${
              editorStep === 'adjustment'
                ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
            }`}
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span>৩. অ্যাডজাস্ট ও ক্যাশ মেমো</span>
          </button>
        </div>
        <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 px-2 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            অটো-সেভ চালু{lastAutoSaved ? ` · ${lastAutoSaved}` : ''}
          </span>
        </div>
      </div>

      {/* Main Split Editor + Live A4 Document */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Interactive Editor */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
          {/* Active Editing Indicator Banner */}
          {editingId && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 text-xs">
              <div className="flex items-center gap-2 font-bold text-sky-900 dark:text-sky-200">
                <Edit3 className="w-4 h-4 text-sky-600 shrink-0" />
                <span>এডিট করছেন: {refNo} ({status})</span>
              </div>
              <button
                type="button"
                onClick={resetNewForm}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 text-[11px] font-bold text-sky-800 dark:text-sky-200"
              >
                + নতুন শুরু করুন
              </button>
            </div>
          )}

          {/* Smart Reference Auto-Lookup Bar inside Advance & Adjustment Modes */}
          {editorStep !== 'quotation' && entries.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="font-bold text-[#0b1f3b] dark:text-emerald-300 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" />
                আগের কোটেশন / রেফারেন্স নং দিয়ে অটো-লোড করুন (নতুন করে দাম লিখতে হবে না):
              </div>
              <select
                value={editingId || ''}
                onChange={(e) => {
                  const found = entries.find((en) => en.id === e.target.value);
                  if (found) loadEntryToEditor(found, editorStep);
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 font-semibold text-xs"
              >
                <option value="">-- কোন কোটেশনটি অ্যাডজাস্ট করবেন নির্বাচন করুন --</option>
                {entries.map((en) => (
                  <option key={en.id} value={en.id}>
                    {en.refNo} · {en.date} · কোটেশন {bdt(en.quotedTotal)} · অ্যাডভান্স{' '}
                    {bdt(en.advanceAmount)} ({en.status})
                  </option>
                ))}
              </select>

              <div className="flex gap-1.5">
                <input
                  value={refLookupQuery}
                  onChange={(e) => setRefLookupQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleLoadFromLookup();
                    }
                  }}
                  placeholder="অথবা শুধু সিরিয়াল/রেফ লিখুন (যেমন: 01 বা OPUS/STN/26-12/FAY/01)"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleLoadFromLookup()}
                  className="px-3 py-1.5 rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-white font-bold shrink-0"
                >
                  অটো লোড
                </button>
              </div>

              {matchingLookupEntry && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 truncate">
                    মিলেছে: <b>{matchingLookupEntry.refNo}</b> · কোটেশন{' '}
                    {bdt(matchingLookupEntry.quotedTotal)} · অ্যাডভান্স{' '}
                    {bdt(matchingLookupEntry.advanceAmount)}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadFromLookup(matchingLookupEntry)}
                    className="px-2.5 py-1 rounded bg-emerald-700 text-white text-[11px] font-bold shrink-0"
                  >
                    এখনই লোড করুন
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Core Header Metadata */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                রেফারেন্স নং (OPUS/STN/YY-MM/Officer/SL)
              </label>
              <div className="flex gap-1">
                <input
                  value={refNo}
                  onChange={(e) => setRefNo(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => setRefNo(buildStationeryRef(entries.length, profile, entries))}
                  className="px-2 rounded-lg border border-slate-200 dark:border-slate-700"
                  title="নতুন রেফারেন্স তৈরি করুন"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">তারিখ</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">প্রাপক (To Accounts)</label>
              <input
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">বর্তমান ধাপ (Status)</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StationeryStatus)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                <option value="Quotation">Quotation Sent</option>
                <option value="Advance Taken">Advance Taken</option>
                <option value="Purchased">Purchased</option>
                <option value="Settled">Settled (অ্যাডজাস্ট সম্পন্ন)</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                ম্যানেজার অ্যাপ্রুভাল নাম (ঐচ্ছিক — খালি রাখলে প্রিন্টে শুধু স্বাক্ষরের দাগ থাকবে)
              </label>
              <input
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                placeholder="স্বাক্ষরের জন্য খালি রাখতে পারেন অথবা নাম লিখুন"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {/* STEP 2: Advance Taken Panel */}
          {editorStep === 'advance' && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/25 border-2 border-amber-300 dark:border-amber-700 p-3.5 space-y-3 text-xs">
              <div className="font-bold flex items-center gap-1.5 text-amber-900 dark:text-amber-300">
                <Wallet className="w-4 h-4" /> ধাপ ২: মিস ফিবি থেকে নেওয়া অ্যাডভান্স লিখুন
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    কোটেশন অনুযায়ী মোট চাহিদা (৳)
                  </label>
                  <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 font-bold tabular-nums">
                    {bdt(quotedTotal)}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    মিস ফিবি থেকে প্রাপ্ত অ্যাডভান্স (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={advanceAmount}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      setAdvanceAmount(val);
                      if (val > 0 && status === 'Quotation') setStatus('Advance Taken');
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-amber-400 dark:border-amber-600 bg-white dark:bg-slate-950 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    অ্যাডভান্স নেওয়ার তারিখ
                  </label>
                  <input
                    type="date"
                    value={advanceDate}
                    onChange={(e) => setAdvanceDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    মাধ্যম (Method)
                  </label>
                  <select
                    value={advanceMethod}
                    onChange={(e) => setAdvanceMethod(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank">Bank</option>
                    <option value="bKash/Nagad">bKash / Nagad</option>
                  </select>
                </div>
              </div>

              {/* Transparent Quote vs Advance Gap Card */}
              <div
                className={`p-2.5 rounded-lg border font-bold flex items-center justify-between tabular-nums ${
                  quoteVsAdvanceDiff > 0
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 text-rose-700 dark:text-rose-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {quoteVsAdvanceDiff > 0
                    ? `কোটেশনের চেয়ে অ্যাডভান্স কম (বাকি / Shortfall):`
                    : quoteVsAdvanceDiff < 0
                      ? `কোটেশনের চেয়ে বেশি অ্যাডভান্স:`
                      : `কোটেশনের পুরো টাকা অ্যাডভান্স পেয়েছেন:`}
                </span>
                <span>{bdt(Math.abs(quoteVsAdvanceDiff))}</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSave(advanceAmount > 0 ? 'Advance Taken' : status)}
                  disabled={saving}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold"
                >
                  <Save className="w-4 h-4" /> {saving ? 'সেভ হচ্ছে...' : 'অ্যাডভান্স সেভ করুন'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditorStep('adjustment');
                    if (cashMemos.length === 0) {
                      setCashMemos([{ memoNo: 'Memo #01', date: today, amount: 0, shopName: '' }]);
                    }
                  }}
                  className="px-3 py-2.5 rounded-lg bg-[#0b1f3b] text-white font-bold"
                >
                  পরের ধাপ: মেমো ও অ্যাডজাস্ট →
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Final Cash Memo & Settlement Panel */}
          {editorStep === 'adjustment' && (
            <div className="rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border-2 border-rose-200 dark:border-rose-800 p-3.5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold flex items-center gap-1.5 text-rose-900 dark:text-rose-200">
                  <Receipt className="w-4 h-4" /> ধাপ ৩: ক্যাশ মেমো ও চূড়ান্ত অ্যাডজাস্টমেন্ট
                </div>
                {manualActualTotal !== null && (
                  <button
                    type="button"
                    onClick={() => setManualActualTotal(null)}
                    className="text-[10px] px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-rose-300 font-bold text-rose-700"
                  >
                    মেমো যোগফলে ফিরুন ({bdt(hasMemoAmounts ? cashMemosTotal : computedItemActualTotal)})
                  </button>
                )}
              </div>

              {/* Advance Summary Editable Row inside Step 3 too */}
              <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <div>
                  <div className="text-[10px] text-slate-500">কোটেশন</div>
                  <div className="font-bold tabular-nums">{bdt(quotedTotal)}</div>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500">অ্যাডভান্স (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(Number(e.target.value) || 0)}
                    className="w-full px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-slate-950 font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500">অ্যাডভান্স তারিখ</label>
                  <input
                    type="date"
                    value={advanceDate}
                    onChange={(e) => setAdvanceDate(e.target.value)}
                    className="w-full px-1 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                  />
                </div>
              </div>

              {/* Multi-Cash Memo Builder (Memo 1, Memo 2, ...) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    ক্যাশ মেমো / মানি রিসিট সমূহ (মেমো ১, মেমো ২...)
                  </span>
                  <button
                    type="button"
                    onClick={addCashMemoRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0b1f3b] text-white text-[11px] font-bold"
                  >
                    <Plus className="w-3 h-3" /> আরেকটি মেমো
                  </button>
                </div>

                {cashMemos.length === 0 ? (
                  <button
                    type="button"
                    onClick={addCashMemoRow}
                    className="w-full py-2.5 rounded-lg border border-dashed border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 font-bold"
                  >
                    + ক্যাশ মেমো ১ ও ২ যোগ করুন (যেমন: Memo 1 + Memo 2 = মোট খরচ)
                  </button>
                ) : (
                  <div className="space-y-2">
                    {cashMemos.map((memo, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 grid grid-cols-12 gap-1.5 items-center"
                      >
                        <input
                          value={memo.memoNo}
                          onChange={(e) => updateCashMemoRow(idx, { memoNo: e.target.value })}
                          placeholder={`Memo #${idx + 1}`}
                          className="col-span-4 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                        />
                        <input
                          type="date"
                          value={memo.date}
                          onChange={(e) => updateCashMemoRow(idx, { date: e.target.value })}
                          className="col-span-4 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                        />
                        <div className="col-span-3">
                          <input
                            type="number"
                            min={0}
                            value={memo.amount}
                            onChange={(e) =>
                              updateCashMemoRow(idx, { amount: Number(e.target.value) || 0 })
                            }
                            placeholder="৳ টাকা"
                            className="w-full px-2 py-1 rounded border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-950 font-bold tabular-nums"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCashMemoRow(idx)}
                          className="col-span-1 p-1 text-rose-600 flex justify-center"
                          title="মেমো মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <input
                          value={memo.shopName || ''}
                          onChange={(e) => updateCashMemoRow(idx, { shopName: e.target.value })}
                          placeholder="দোকান বা বিবরণ (ঐচ্ছিক, যেমন: Chawk Bazar / Paper Store)"
                          className="col-span-12 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Direct Manual Actual Total & Shop Discount Option */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      সর্বমোট বিল (৳ Gross)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={grossActualTotal}
                      onChange={(e) => setManualActualTotal(Number(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-950 font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                      দোকান ডিসকাউন্ট / ছাড় (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                      placeholder="যেমন: 110"
                      className="w-full px-2.5 py-1.5 rounded-lg border-2 border-emerald-400 dark:border-emerald-700 bg-emerald-50/40 dark:bg-slate-950 font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      মেমো নং নোট (ঐচ্ছিক)
                    </label>
                    <input
                      value={receiptNo}
                      onChange={(e) => setReceiptNo(e.target.value)}
                      placeholder={combinedReceiptLabel || 'Memo #101, #102'}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
                <div className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg px-2.5 py-1.5">
                  দোকান ডিসকাউন্ট দিলে (যেমন ২,৮৫০ টাকা বিলে ১১০ টাকা ছাড়) এখানে <b>১১০</b> লিখুন → অটো নিট খরচ <b>{bdt(actualTotal)}</b> হিসাব হবে।
                </div>
              </div>

              {/* Real-Time 5-Line Financial Breakdown Card */}
              <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1.5 tabular-nums">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>১. মূল কোটেশন (Quoted):</span>
                  <b>{bdt(quotedTotal)}</b>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>২. মিস ফিবি থেকে অ্যাডভান্স ({advanceDate}):</span>
                  <b>
                    {bdt(advanceAmount)}
                    {quoteVsAdvanceDiff > 0 && (
                      <span className="text-[10px] text-amber-600 ml-1">
                        (কোটেশনের চেয়ে {bdt(quoteVsAdvanceDiff)} কম)
                      </span>
                    )}
                  </b>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>
                    ৩. মোট মেমো বিল ({cashMemos.filter((m) => Number(m.amount) > 0).length || 1}টি মেমো):
                  </span>
                  <b>{bdt(grossActualTotal)}</b>
                </div>
                {cleanDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                    <span>বাদ: দোকান ডিসকাউন্ট / ছাড় (Discount):</span>
                    <b>- {bdt(cleanDiscount)}</b>
                  </div>
                )}
                <div className="flex justify-between text-slate-800 dark:text-slate-100 font-bold">
                  <span>৪. প্রকৃত নিট পরিশোধিত খরচ (Net Spent):</span>
                  <b>{bdt(actualTotal)}</b>
                </div>
                <div
                  className={`pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center font-extrabold text-sm ${
                    refundToAccounts > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : refundToAccounts < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <span>
                    {refundToAccounts > 0
                      ? '৫. মিস ফিবিকে ফেরত দেবেন:'
                      : refundToAccounts < 0
                        ? '৫. মিস ফিবি (Accounts) থেকে আরও পাবেন:'
                        : '৫. চূড়ান্ত হিসাব (Settled):'}
                  </span>
                  <span>{bdt(Math.abs(refundToAccounts))}</span>
                </div>
              </div>

              {/* Cash Memo Photo Upload */}
              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b1f3b] text-white font-semibold cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  {uploadingReceipt ? 'আপলোড হচ্ছে...' : 'ক্যাশ মেমো / মানি রিসিটের ছবি তুলুন বা আপলোড করুন'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handleUploadReceipt}
                  />
                </label>
                {receiptMedia.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {receiptMedia.map((m) => (
                      <MediaPreviewCard
                        key={m.id}
                        item={m}
                        compact
                        onRemove={() => setReceiptMedia((p) => p.filter((x) => x.id !== m.id))}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* ONE-CLICK Primary Settle & Generate Memo CTA */}
              <button
                type="button"
                onClick={() => void handleSave('Settled')}
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-extrabold shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'সেভ ও মেমো তৈরি হচ্ছে...' : 'অ্যাডজাস্ট সম্পন্ন, সেভ ও ফাইনাল মেমো তৈরি'}
              </button>

              {justSettledRef === refNo && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-700 space-y-2">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    {refNo} স্থায়ীভাবে সেভ ও Settled হয়েছে! এখনই পাঠান:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp মিস ফিবিকে মেসেজ দিন
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleDownloadPdf()}
                      disabled={exportingPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold"
                    >
                      <Download className="w-3.5 h-3.5" /> {exportingPdf ? 'PDF তৈরি হচ্ছে...' : 'PDF ফাইল'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onPrintPaper('stationeryPaper')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-800 text-white font-bold"
                    >
                      <Printer className="w-3.5 h-3.5" /> PDF প্রিন্ট
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quotation-Step Tools: Regular Items + Custom Item Box + Item Table */}
          {editorStep === 'quotation' ? (
            <>
              {/* My Regular Items Library */}
              <div className="space-y-2">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                  আমার সেভ করা রেগুলার আইটেম ({regularItems.length}টি):
                </span>
                {regularItems.length === 0 ? (
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-[11px] text-slate-500">
                    এখনো কোনো রেগুলার আইটেম সেভ করা হয়নি। নিচে লিখে <b>"+ যোগ ও রেগুলার সেভ"</b> করে রাখুন।
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                    {regularItems.map((p) => (
                      <div
                        key={p.name}
                        className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => addRegularItem(p)}
                          className="text-[11px] px-2.5 py-1 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-semibold"
                        >
                          + {p.name} (৳{p.estRate})
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeFromRegularLibrary(p.name)}
                          className="px-1.5 py-1 text-slate-400 hover:text-rose-600 border-l border-slate-200 dark:border-slate-700"
                          title="রেগুলার লিস্ট থেকে মুছুন"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Item Entry Box */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="text-[11px] font-bold text-[#0b1f3b] dark:text-emerald-300">
                  আইটেম যোগ করুন:
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  <input
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="আইটেমের নাম (যেমন: A4 Paper 80gsm / Box File)"
                    className="col-span-12 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value)}
                    placeholder="একক (Pcs)"
                    className="col-span-4 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="number"
                    min={1}
                    value={customQty}
                    onChange={(e) => setCustomQty(Number(e.target.value) || 1)}
                    placeholder="সংখ্যা"
                    className="col-span-4 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                  <input
                    type="number"
                    min={0}
                    value={customRate}
                    onChange={(e) => setCustomRate(Number(e.target.value) || 0)}
                    placeholder="দর (৳)"
                    className="col-span-4 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddCustomItem(false)}
                    className="col-span-5 px-2 py-1.5 rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-white font-bold"
                  >
                    + তালিকায় যোগ
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAddCustomItem(true)}
                    className="col-span-7 px-2 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center justify-center gap-1"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" /> + যোগ ও রেগুলার সেভ
                  </button>
                </div>
              </div>

              {/* Quotation Items Table (Clean 3-Field Row: Qty / Unit / Rate) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>নির্বাচিত কোটেশন আইটেম ({items.length}টি · মোট {bdt(quotedTotal)})</span>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((p) => [
                        ...p,
                        { name: '', unit: 'Pcs', qty: 1, estRate: 0, actualRate: 0 },
                      ])
                    }
                    className="text-[11px] text-emerald-700 hover:underline"
                  >
                    + খালি সারি
                  </button>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {items.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2 text-xs"
                    >
                      <div className="flex gap-1.5">
                        <input
                          value={it.name}
                          onChange={(e) => updateItemRow(idx, { name: e.target.value })}
                          placeholder="আইটেমের নাম"
                          className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium"
                        />
                        {it.name.trim() && (
                          <button
                            type="button"
                            onClick={() =>
                              void saveToRegularLibrary({
                                name: it.name,
                                unit: it.unit || 'Pcs',
                                estRate: Number(it.estRate) || 0,
                              })
                            }
                            className="p-1 text-emerald-700 hover:bg-emerald-50 rounded"
                            title="আমার রেগুলার আইটেমে সেভ করুন"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setItems((p) => p.filter((_, i) => i !== idx));
                            setManualActualTotal(null);
                          }}
                          className="p-1 text-rose-600"
                          title="মুছুন"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        <div>
                          <span className="text-slate-400 block">পরিমাণ</span>
                          <input
                            type="number"
                            min={1}
                            value={it.qty}
                            onChange={(e) => updateItemRow(idx, { qty: Number(e.target.value) || 0 })}
                            className="w-full px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                          />
                        </div>
                        <div>
                          <span className="text-slate-400 block">একক</span>
                          <input
                            value={it.unit}
                            onChange={(e) => updateItemRow(idx, { unit: e.target.value })}
                            className="w-full px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </div>
                        <div>
                          <span className="text-slate-400 block">কোটেশন দর (৳)</span>
                          <input
                            type="number"
                            value={it.estRate}
                            onChange={(e) => {
                              const v = Number(e.target.value) || 0;
                              updateItemRow(idx, { estRate: v, actualRate: v });
                            }}
                            className="w-full px-1.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums font-semibold"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional Quotation Discount Field */}
              <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-emerald-900 dark:text-emerald-200">
                    পুরো বিলে ডিসকাউন্ট / ছাড় (৳ — ঐচ্ছিক):
                  </span>
                  {cleanDiscount > 0 && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300 tabular-nums">
                      মোট {bdt(grossQuotedTotal)} − ডিসকাউন্ট {bdt(cleanDiscount)} = নিট {bdt(quotedTotal)}
                    </div>
                  )}
                </div>
                <input
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0"
                  className="w-28 px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-950 font-bold tabular-nums text-right"
                />
              </div>
            </>
          ) : (
            /* In Advance & Adjustment Modes: Show pre-loaded Quotation Items clearly with optional expand (NO forced re-typing!) */
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    কোটেশনের আইটেম সমূহ ({items.filter((i) => i.name.trim()).length}টি · {bdt(quotedTotal)})
                  </span>
                  <div className="text-[11px] text-slate-500">
                    দামগুলো কোটেশন থেকে অটো নেওয়া আছে — নতুন করে লিখতে হবে না।
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowItemRatesInAdjust((s) => !s)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold shrink-0"
                >
                  {showItemRatesInAdjust ? (
                    <>
                      লুকান <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      আইটেম দেখুন / এডিট <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>

              {showItemRatesInAdjust && (
                <div className="space-y-1.5 pt-1 max-h-56 overflow-y-auto">
                  {items.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 grid grid-cols-12 gap-1.5 items-center text-[11px]"
                    >
                      <div className="col-span-5 font-semibold truncate">{it.name || '—'}</div>
                      <div className="col-span-3 text-slate-500 tabular-nums">
                        {it.qty} {it.unit} (Quote ৳{formatBdt(it.estRate)})
                      </div>
                      <div className="col-span-4">
                        <input
                          type="number"
                          value={it.actualRate}
                          onChange={(e) =>
                            updateItemRow(idx, { actualRate: Number(e.target.value) || 0 })
                          }
                          placeholder="আসল দর"
                          className="w-full px-1.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 tabular-nums"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="মন্তব্য / অফিসিয়াল নোট (যেমন: মিস ফিবির অনুমোদনক্রমে...)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />

          {/* Bottom Document & Save Bar */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'সেভ হচ্ছে...' : editingId ? 'আপডেট সেভ করুন' : 'সেভ করুন'}
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" /> {exportingPdf ? 'PDF তৈরি হচ্ছে...' : 'PDF ফাইল'}
            </button>
            <button
              type="button"
              onClick={() => onPrintPaper('stationeryPaper')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-800 hover:bg-blue-900 text-white text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" /> PDF প্রিন্ট
            </button>
            <button
              type="button"
              onClick={() => downloadWordDoc(getPaperHtml(), 'OPUS_Stationery')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              <FileText className="w-3.5 h-3.5" /> Word (.doc)
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(whatsappText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp মিস ফিবি
            </a>
          </div>

          {/* Saved Stationery History with Direct Per-Action Buttons */}
          {entries.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-bold text-slate-500">
                সংরক্ষিত স্টেশনারি হিসাব ({entries.length}টি — সরাসরি এডিট বা অ্যাডজাস্ট করুন)
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {entries.map((en) => {
                  const diff = (en.advanceAmount || 0) - (en.actualTotal || 0);
                  const isEditingThis = editingId === en.id;
                  return (
                    <div
                      key={en.id}
                      className={`p-2.5 rounded-xl border text-xs space-y-2 ${
                        isEditingThis
                          ? 'bg-sky-50 dark:bg-sky-950/30 border-sky-400 dark:border-sky-700'
                          : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold">
                          {en.refNo}{' '}
                          <span className="ml-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px]">
                            {en.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">{en.date}</div>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        Quote: <b>{bdt(en.quotedTotal)}</b> · Adv: <b>{bdt(en.advanceAmount)}</b> · Spent:{' '}
                        <b>{bdt(en.actualTotal)}</b> (
                        <span className={diff >= 0 ? 'text-emerald-700' : 'text-rose-600 font-bold'}>
                          {diff > 0
                            ? `Return ${bdt(diff)}`
                            : diff < 0
                              ? `Receivable ${bdt(Math.abs(diff))}`
                              : 'Balanced ৳0'}
                        </span>
                        )
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadEntryToEditor(en, 'quotation')}
                          className="px-2.5 py-1 rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-white text-[11px] font-semibold"
                        >
                          এডিট
                        </button>
                        <button
                          type="button"
                          onClick={() => loadEntryToEditor(en, 'advance')}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold"
                        >
                          অ্যাডভান্স দিন
                        </button>
                        <button
                          type="button"
                          onClick={() => loadEntryToEditor(en, 'adjustment')}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
                        >
                          অ্যাডজাস্ট ও মেমো
                        </button>
                        {confirmDeleteId === en.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              void onDeleteEntry(en.id);
                              setConfirmDeleteId(null);
                              if (editingId === en.id) setEditingId(null);
                            }}
                            className="ml-auto px-2.5 py-1 rounded-lg bg-rose-700 text-white text-[11px] font-bold"
                          >
                            মুছতে নিশ্চিত?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(en.id)}
                            className="ml-auto p-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Printable Official A4 Document */}
        <div className="lg:col-span-7">
          <div id="stationeryPaper" ref={paperRef} className="opus-paper">
            <div className="opus-hd">
              <div>
                <div className="opus-logo">{brands.primary}</div>
                <div className="opus-sub">{brands.secondary}</div>
                <div className="text-[11px] text-slate-600 mt-1">{department}</div>
              </div>
              <div className="text-right text-[11px] text-slate-700 leading-relaxed">
                <div className="font-bold text-[#103e85] text-xs uppercase">
                  {paperMode === 'quotation'
                    ? 'STATIONERY REQUIREMENT QUOTATION'
                    : 'ADVANCE ADJUSTMENT & SETTLEMENT VOUCHER'}
                </div>
                <div>
                  <b>Ref:</b> {refNo}
                </div>
                <div>
                  <b>Date:</b> {date}
                </div>
                <div>
                  <b>Status:</b> {status}
                </div>
              </div>
            </div>

            <div className="text-xs leading-relaxed mb-3 space-y-0.5">
              <div>
                <b>To:</b> {recipient}
              </div>
              <div>
                <b>Prepared By:</b> {profile.name} ({profile.role}) · {profile.phone}
              </div>
              {paperMode === 'adjustment' && (
                <div>
                  <b>Cash Memo / Receipt Ref:</b> {combinedReceiptLabel || 'Attached'}
                </div>
              )}
            </div>

            <table className="opus-tbl">
              <thead>
                <tr>
                  <th style={{ width: '6%' }}>SL</th>
                  <th style={{ width: '44%' }}>Item Description</th>
                  <th style={{ width: '12%', textAlign: 'center' }}>Qty / Unit</th>
                  <th style={{ width: '18%', textAlign: 'right' }}>
                    {paperMode === 'quotation' ? 'Est. Rate (৳)' : 'Quoted / Actual (৳)'}
                  </th>
                  <th style={{ width: '20%', textAlign: 'right' }}>Total (৳)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => {
                  const rate = paperMode === 'quotation' ? it.estRate : it.actualRate || it.estRate;
                  const lineTotal = (Number(it.qty) || 0) * (Number(rate) || 0);
                  return (
                    <tr key={idx}>
                      <td>{idx + 1}</td>
                      <td>{it.name || '—'}</td>
                      <td style={{ textAlign: 'center' }}>
                        {it.qty} {it.unit}
                      </td>
                      <td style={{ textAlign: 'right' }}>{formatBdt(rate)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatBdt(lineTotal)}</td>
                    </tr>
                  );
                })}
                {paperMode === 'quotation' ? (
                  <>
                    {cleanDiscount > 0 && (
                      <>
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'right' }}>
                            Subtotal (Before Discount)
                          </td>
                          <td style={{ textAlign: 'right' }}>৳ {formatBdt(grossQuotedTotal)}</td>
                        </tr>
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'right', color: '#047857', fontWeight: 700 }}>
                            Less: Shop Discount / Rebate
                          </td>
                          <td style={{ textAlign: 'right', color: '#047857', fontWeight: 700 }}>
                            - ৳ {formatBdt(cleanDiscount)}
                          </td>
                        </tr>
                      </>
                    )}
                    <tr className="hl-yellow">
                      <td colSpan={4} style={{ textAlign: 'right' }}>
                        TOTAL QUOTED / REQUIRED AMOUNT (BDT)
                      </td>
                      <td style={{ textAlign: 'right' }}>৳ {formatBdt(quotedTotal)}</td>
                    </tr>
                  </>
                ) : (
                  <>
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'right' }}>
                        Original Quotation Amount
                      </td>
                      <td style={{ textAlign: 'right' }}>৳ {formatBdt(quotedTotal)}</td>
                    </tr>
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'right' }}>
                        Advance Received from {recipient} ({advanceMethod}, {advanceDate})
                        {quoteVsAdvanceDiff > 0 ? ` — Shortfall vs Quote: ৳${formatBdt(quoteVsAdvanceDiff)}` : ''}
                      </td>
                      <td style={{ textAlign: 'right' }}>৳ {formatBdt(advanceAmount)}</td>
                    </tr>
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'right' }}>
                        Gross Purchase Bill ({cashMemos.filter((m) => Number(m.amount) > 0).length || 1} Cash Memo)
                      </td>
                      <td style={{ textAlign: 'right' }}>৳ {formatBdt(grossActualTotal)}</td>
                    </tr>
                    {cleanDiscount > 0 && (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'right', color: '#047857', fontWeight: 700 }}>
                          Less: Shop Discount / Rebate
                        </td>
                        <td style={{ textAlign: 'right', color: '#047857', fontWeight: 700 }}>
                          - ৳ {formatBdt(cleanDiscount)}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'right', fontWeight: 700 }}>
                        Net Actual Paid Expense (After Discount)
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>৳ {formatBdt(actualTotal)}</td>
                    </tr>
                    <tr className="hl-yellow">
                      <td colSpan={4} style={{ textAlign: 'right' }}>
                        {refundToAccounts > 0
                          ? 'NET BALANCE REFUNDABLE TO ACCOUNTS (MISS PHOEBE)'
                          : refundToAccounts < 0
                            ? 'NET EXCESS RECEIVABLE FROM ACCOUNTS (MISS PHOEBE)'
                            : 'FINAL SETTLEMENT BALANCE (SETTLED)'}
                      </td>
                      <td style={{ textAlign: 'right' }}>৳ {formatBdt(Math.abs(refundToAccounts))}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>

            {/* Cash Memo Breakdown Table when memos are entered */}
            {paperMode === 'adjustment' &&
              cashMemos.some((m) => m.memoNo.trim() || Number(m.amount) > 0) && (
                <div className="mt-3 mb-3">
                  <div className="text-[11px] font-bold mb-1">
                    Cash Memos / Money Receipts Breakdown:
                  </div>
                  <table className="opus-tbl">
                    <thead>
                      <tr>
                        <th style={{ width: '8%' }}>SL</th>
                        <th style={{ width: '28%' }}>Memo / Receipt No</th>
                        <th style={{ width: '18%' }}>Date</th>
                        <th style={{ width: '28%' }}>Vendor / Note</th>
                        <th style={{ width: '18%', textAlign: 'right' }}>Amount (৳)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cashMemos
                        .filter((m) => m.memoNo.trim() || Number(m.amount) > 0)
                        .map((m, idx) => (
                          <tr key={idx}>
                            <td>{idx + 1}</td>
                            <td>{m.memoNo || `Memo #${idx + 1}`}</td>
                            <td>{m.date || date}</td>
                            <td>{m.shopName || '—'}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>
                              ৳ {formatBdt(m.amount)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}

            <div className="text-[11px] font-semibold mt-2 mb-3">
              In Words:{' '}
              {amountWords(paperMode === 'quotation' ? quotedTotal : Math.abs(refundToAccounts || actualTotal))}
            </div>

            {notes && (
              <div className="text-[11px] p-2 rounded bg-slate-50 border border-slate-200 mb-4">
                <b>Remarks / Notes:</b> {notes}
              </div>
            )}

            {paperMode === 'adjustment' && receiptMedia.length > 0 && (
              <div className="mb-4">
                <div className="text-[11px] font-bold mb-1.5">
                  Attached Money Receipts / Cash Memos ({receiptMedia.length}):
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {receiptMedia.map((m) =>
                    m.url ? (
                      <img
                        key={m.id}
                        src={m.url}
                        alt={m.name}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-40 object-contain border border-slate-300 rounded"
                      />
                    ) : (
                      <div key={m.id} className="text-[10px] border p-2 rounded">
                        Receipt: {m.name}
                      </div>
                    )
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 gap-6 pt-12 text-center text-[11px]">
              <div className="border-t border-slate-400 pt-1">
                <b>{profile.name}</b>
                <div className="text-[10px] text-slate-600">Prepared By</div>
              </div>
              <div className="border-t border-slate-400 pt-1">
                <b>{recipient.split('(')[0].trim()}</b>
                <div className="text-[10px] text-slate-600">Accounts Verification</div>
              </div>
              <div className="border-t border-slate-400 pt-1">
                <b>{managerName.trim() || '\u00A0'}</b>
                <div className="text-[10px] text-slate-600">Manager Approval</div>
              </div>
            </div>

            <div className="opus-footer">
              {brands.combined} · Head Office: {profile.address} · Tel: {profile.phone}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
