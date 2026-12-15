import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Calculator,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardList,
  Cloud,
  Copy,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  ListChecks,
  MapPin,
  MessageCircle,
  Mic,
  Phone,
  Presentation,
  Send,
  Sparkles,
  Square,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  DOC_NAMES,
  OFFICIAL_ACTIVITY_TYPES,
  OPUS_POLICY_ROWS,
  PROFESSION_OPTIONS,
} from '../data/defaults';
import { appendProofRowToSheet, appendVisitToAppsScript } from '../lib/googleSheets';
import { getBrandNames, tr } from '../lib/i18n';
import { bdt, buildAutoQuotationRef, deriveOfficerCode, waDigits } from '../lib/utils';
import {
  ActivityEntry,
  CompetitorEntry,
  Customer,
  CustomerStatus,
  DealStage,
  ExpenseEntry,
  FieldCheckin,
  Lang,
  LedgerEntry,
  MediaItem,
  Quotation,
  TestDrive,
  UserProfile,
  Vehicle,
  VisitProof,
} from '../types';
import { MapPinPicker } from './MapPinPicker';
import { MediaCaptureVault } from './MediaCaptureVault';
import { QrCodeCanvas } from './QrCodeCanvas';

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      resolve(res.includes(',') ? res.split(',')[1] : res);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(blob);
  });

type FieldTab = 'intake' | 'quote' | 'competitor' | 'tasks';

interface MobileVisitCollectorProps {
  uid: string | null;
  connectedEmail: string | null;
  hasSheetsToken: boolean;
  lang: Lang;
  profile: UserProfile;
  vehicles: Vehicle[];
  customers: Customer[];
  competitors: CompetitorEntry[];
  proofs: VisitProof[];
  quotations: Quotation[];
  checkins?: FieldCheckin[];
  ledger?: LedgerEntry[];
  pendingSyncCount?: number;
  onSignInGoogle: () => Promise<void>;
  onSaveProof: (p: VisitProof, isNew: boolean) => Promise<void>;
  onSaveCustomer: (c: Customer, isNew: boolean) => Promise<void>;
  onSaveQuotation: (q: Quotation) => Promise<void>;
  onSaveTestDrive: (t: TestDrive, isNew: boolean) => Promise<void>;
  onSaveExpense: (e: ExpenseEntry, isNew: boolean) => Promise<void>;
  onSaveActivity?: (a: ActivityEntry, isNew: boolean) => Promise<void>;
  onSaveCheckin?: (c: FieldCheckin, isNew: boolean) => Promise<void>;
  onFlushPendingSync?: () => void;
  onSyncAllToSheet: () => void;
  onOpenCompetitorPpt: (competitorId?: string) => void;
  onExitVisitMode: () => void;
  onToast: (msg: string) => void;
}

const LEAD_STATUSES: CustomerStatus[] = ['New', 'Hot', 'Warm', 'Follow-up'];
const DEAL_STAGES: DealStage[] = ['Inquiry', 'Test Drive', 'Quotation', 'Docs Ready', 'Booking'];

export const MobileVisitCollector: React.FC<MobileVisitCollectorProps> = ({
  uid,
  connectedEmail,
  hasSheetsToken,
  lang,
  profile,
  vehicles,
  customers,
  competitors,
  proofs,
  quotations,
  checkins = [],
  ledger = [],
  pendingSyncCount = 0,
  onSignInGoogle,
  onSaveProof,
  onSaveCustomer,
  onSaveQuotation,
  onSaveTestDrive,
  onSaveExpense,
  onSaveActivity,
  onSaveCheckin,
  onFlushPendingSync,
  onSyncAllToSheet,
  onOpenCompetitorPpt,
  onExitVisitMode,
  onToast,
}) => {
  const brands = getBrandNames(profile);
  const [fieldTab, setFieldTab] = useState<FieldTab>('intake');
  const [checkinBusy, setCheckinBusy] = useState(false);

  // ---------- TAB 1: VISIT + CRM INTAKE ----------
  const [visitType, setVisitType] = useState<'Customer' | 'Official / Others'>('Customer');
  const [activityCategory, setActivityCategory] = useState<string>(OFFICIAL_ACTIVITY_TYPES[0]);
  const [proofId, setProofId] = useState(() => `p_${Date.now()}`);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [desig, setDesig] = useState('');
  const [org, setOrg] = useState('');
  const [comp, setComp] = useState(PROFESSION_OPTIONS[1] || 'ট্রাক স্ট্যান্ড');
  const [veh, setVeh] = useState(
    vehicles[0] ? `${vehicles[0].name} ${vehicles[0].model}` : 'FAW Tiger VR 28'
  );
  const [leadStatus, setLeadStatus] = useState<CustomerStatus>('Hot');
  const [dealStage, setDealStage] = useState<DealStage>('Inquiry');
  const [followUpDate, setFollowUpDate] = useState(() =>
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );
  const [referredBy, setReferredBy] = useState('');
  const [docs, setDocs] = useState<boolean[]>([false, false, false, false, false, false]);
  const [shortLoc, setShortLoc] = useState('');
  const [loc, setLoc] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [lat, setLat] = useState(23.8295);
  const [lng, setLng] = useState(90.3655);
  const [hasCoords, setHasCoords] = useState(false);
  const [notes, setNotes] = useState('');
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);

  // Field extra workflow toggles (no extra screen clutter)
  const [bookTestDrive, setBookTestDrive] = useState(false);
  const [testDriveDt, setTestDriveDt] = useState(() =>
    new Date(Date.now() + 86400000).toISOString().slice(0, 16)
  );
  const [expenseAmt, setExpenseAmt] = useState('');
  const [expenseNote, setExpenseNote] = useState('');
  const [syncSheet, setSyncSheet] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedCount, setSubmittedCount] = useState(0);
  const [lastSavedLead, setLastSavedLead] = useState<{
    name: string;
    phone: string;
    veh: string;
    missingDocs: string[];
  } | null>(null);

  // AI Card OCR & Voice-to-Form states
  const [aiBusy, setAiBusy] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);

  // ---------- TAB 2: FIELD SPOT QUOTE & ROI ----------
  const [spotVehId, setSpotVehId] = useState(vehicles[0]?.id || '');
  const [spotMode, setSpotMode] = useState<'cash' | 'hybrid0' | 'installment'>('installment');
  const [spotDpPct, setSpotDpPct] = useState(40);
  const [spotMonths, setSpotMonths] = useState(24);
  const [spotRate, setSpotRate] = useState(12);
  const [spotDisc, setSpotDisc] = useState(0);
  const [tripIncome, setTripIncome] = useState(145000);
  const [fuelDriverCost, setFuelDriverCost] = useState(55000);
  const [savingQuote, setSavingQuote] = useState(false);

  // ---------- TAB 3: COMPETITOR & AI REPLY ----------
  const [selectedCompId, setSelectedCompId] = useState(competitors[0]?.id || '');
  const [clientObjection, setClientObjection] = useState(
    'দাম একটু বেশি মনে হচ্ছে, আরেকটু কমানো যাবে?'
  );
  const [aiReply, setAiReply] = useState('');
  const [aiReplyBusy, setAiReplyBusy] = useState(false);

  // AI Scanning Handler
  const handleScanCardPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAiBusy(true);
    try {
      const b64 = await blobToBase64(file);
      const resp = await fetch('/api/ai/scan-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: b64, mimeType: file.type || 'image/jpeg' }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'Card scan failed');
      if (json.name) setName(json.name);
      if (json.phone) setPhone(json.phone);
      if (json.desig) setDesig(json.desig);
      if (json.org) setOrg(json.org);
      if (json.loc) {
        setShortLoc(json.loc);
        setLoc(json.loc);
      }
      if (json.notes) setNotes((prev) => (prev ? `${prev}\n${json.notes}` : json.notes));
      onToast(
        tr(lang, 'AI ভিজিটিং কার্ড পড়ে ফর্ম পূরণ করেছে!', 'Visiting card scanned into form!')
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Card scan failed');
    } finally {
      setAiBusy(false);
    }
  };

  // AI Voice-to-Form Handler
  const handleToggleVoiceToForm = async () => {
    if (recordingVoice && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setRecordingVoice(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voiceChunksRef.current, { type: 'audio/webm' });
        setAiBusy(true);
        try {
          const b64 = await blobToBase64(blob);
          const resp = await fetch('/api/ai/voice-to-form', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: b64, mimeType: 'audio/webm' }),
          });
          const json = await resp.json();
          if (!resp.ok) throw new Error(json.error || 'Voice parse failed');
          if (json.name) setName(json.name);
          if (json.phone) setPhone(json.phone);
          if (json.loc) {
            setShortLoc(json.loc);
            setLoc(json.loc);
          }
          if (json.veh) setVeh(json.veh);
          if (json.notes || json.transcript) {
            setNotes((prev) => [prev, json.notes || json.transcript].filter(Boolean).join('\n'));
          }
          onToast(tr(lang, 'ভয়েস থেকে ফর্ম অটো-ফিল হয়েছে!', 'Form auto-filled from voice!'));
        } catch (err) {
          onToast(err instanceof Error ? err.message : 'Voice parse error');
        } finally {
          setAiBusy(false);
        }
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecordingVoice(true);
    } catch {
      onToast(tr(lang, 'মাইক্রোফোন অনুমতি দিন', 'Please allow microphone access'));
    }
  };

  // Load an existing follow-up customer directly into the Field Intake Form
  const loadCustomerIntoForm = (c: Customer) => {
    setName(c.name || '');
    setPhone(c.phone || '');
    setDesig(c.desig || '');
    setOrg(c.org || '');
    if (c.comp) setComp(c.comp);
    if (c.veh) setVeh(c.veh);
    setLeadStatus(c.status === 'Closed-Won' || c.status === 'Lost' ? 'Hot' : c.status);
    setDealStage(c.dealStage || 'Inquiry');
    if (c.fdate) setFollowUpDate(c.fdate);
    if (c.referredBy) setReferredBy(c.referredBy);
    if (c.docs?.length) setDocs(c.docs.slice(0, 6));
    if (c.loc) {
      setShortLoc(c.loc);
      setLoc(c.loc);
    }
    setFieldTab('intake');
    onToast(tr(lang, `${c.name}-এর তথ্য ফর্মে লোড হয়েছে!`, `Loaded ${c.name} into form!`));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || (visitType === 'Customer' && !phone.trim())) {
      onToast(
        visitType === 'Official / Others'
          ? tr(lang, 'কাজের জায়গা বা কার্যক্রমের নাম দিন।', 'Please enter place or activity title.')
          : tr(
              lang,
              'কাস্টমার/মার্কেটের নাম এবং মোবাইল নম্বর দিন।',
              'Please enter Customer/Market name and mobile number.'
            )
      );
      return;
    }

    setSubmitting(true);
    try {
      const now = new Date();
      const dt = now.toISOString().slice(0, 16);
      const dateStr = dt.slice(0, 10);
      const missingDocsList = DOC_NAMES.filter((_, idx) => !docs[idx]);
      const isOfficial = visitType === 'Official / Others';

      const proof: VisitProof = {
        id: proofId,
        visitType,
        activityCategory: isOfficial ? activityCategory : '',
        name: name.trim(),
        phone: phone.trim(),
        comp: isOfficial ? 'Official / Others' : comp,
        veh: veh.trim(),
        dt,
        date: dateStr,
        loc: loc.trim() || shortLoc.trim() || mapUrl.trim(),
        shortLoc: shortLoc.trim() || loc.trim(),
        mapUrl: mapUrl.trim(),
        lat,
        lng,
        hasCoords,
        notes: notes.trim(),
        mediaItems,
      };

      await onSaveProof(proof, true);

      if (!isOfficial) {
        // Update existing customer if phone matches, otherwise create new CRM lead
        const normalizedPhone = waDigits(phone);
        const existingCust = customers.find(
          (c) => waDigits(c.phone) && normalizedPhone && waDigits(c.phone) === normalizedPhone
        );

        if (existingCust) {
          const updatedCust: Customer = {
            ...existingCust,
            name: name.trim() || existingCust.name,
            desig: desig.trim() || existingCust.desig,
            org: org.trim() || existingCust.org,
            comp,
            loc: shortLoc.trim() || loc.trim() || existingCust.loc,
            veh,
            status: leadStatus,
            dealStage: bookTestDrive ? 'Test Drive' : dealStage,
            fdate: followUpDate || existingCust.fdate,
            referredBy: referredBy.trim() || existingCust.referredBy,
            docs,
            notes: [existingCust.notes, `Field (${dateStr}): ${notes.trim()}`]
              .filter(Boolean)
              .join('\n')
              .slice(0, 1950),
            timeline: [
              ...(existingCust.timeline || []),
              {
                t: dt.replace('T', ' '),
                msg: `Field Visit (${dealStage}) — ${shortLoc || veh}`,
              },
            ].slice(-50),
          };
          await onSaveCustomer(updatedCust, false);
        } else {
          await onSaveCustomer(
            {
              id: `c_${Date.now()}`,
              name: name.trim(),
              phone: phone.trim(),
              email: '',
              desig: desig.trim(),
              org: org.trim(),
              comp,
              loc: shortLoc.trim() || loc.trim(),
              veh,
              bud: '',
              status: leadStatus,
              dealStage: bookTestDrive ? 'Test Drive' : dealStage,
              referredBy: referredBy.trim(),
              fdate: followUpDate,
              docs,
              notes: notes.trim(),
              timeline: [
                {
                  t: dt.replace('T', ' '),
                  msg: `Captured via Field Form (${dealStage})`,
                },
              ],
            },
            true
          );
        }

        if (bookTestDrive) {
          await onSaveTestDrive(
            {
              id: `td_${Date.now()}`,
              cust: name.trim(),
              phone: phone.trim(),
              mod: veh,
              dt: testDriveDt || dt,
              status: 'Scheduled',
            },
            true
          );
        }
      } else if (onSaveActivity) {
        await onSaveActivity(
          {
            id: `act_${Date.now()}`,
            type: activityCategory,
            date: dateStr,
            title: `${name.trim()}${shortLoc.trim() ? ` (${shortLoc.trim()})` : ''}`,
            sum: [notes.trim(), mapUrl.trim() ? `Map: ${mapUrl.trim()}` : ''].filter(Boolean).join(' · '),
          },
          true
        );
      }

      const expNum = Number(expenseAmt) || 0;
      if (expNum > 0) {
        await onSaveExpense(
          {
            id: `ex_${Date.now()}`,
            date: dateStr,
            amt: expNum,
            note: expenseNote.trim() || `Field TA/DA (${shortLoc.trim() || name.trim()})`,
          },
          true
        );
      }

      const sheetExtras = {
        leadStatus: isOfficial ? 'Official Activity' : leadStatus,
        dealStage: isOfficial ? activityCategory : bookTestDrive ? 'Test Drive' : dealStage,
        followUpDate: isOfficial ? '' : followUpDate,
        referredBy: referredBy.trim(),
        missingDocs: isOfficial ? '' : missingDocsList.join(', '),
        expenseAmt: expNum,
      };

      if (syncSheet && profile.sheetId && hasSheetsToken) {
        try {
          await appendProofRowToSheet(profile.sheetId, proof, sheetExtras);
        } catch {
          // Non-blocking if sheet token expired
        }
      }

      if (syncSheet && profile.appsScriptUrl) {
        try {
          await appendVisitToAppsScript(profile.appsScriptUrl, proof, sheetExtras);
        } catch {
          // Non-blocking webhook fallback
        }
      }

      if (!isOfficial) {
        setLastSavedLead({
          name: name.trim(),
          phone: phone.trim(),
          veh,
          missingDocs: missingDocsList,
        });
      }

      setSubmittedCount((n) => n + 1);
      setProofId(`p_${Date.now()}`);
      setName('');
      setPhone('');
      setDesig('');
      setOrg('');
      setReferredBy('');
      setShortLoc('');
      setLoc('');
      setMapUrl('');
      setNotes('');
      setMediaItems([]);
      setHasCoords(false);
      setDocs([false, false, false, false, false, false]);
      setBookTestDrive(false);
      setExpenseAmt('');
      setExpenseNote('');

      onToast(
        isOfficial
          ? tr(lang, 'অফিসিয়াল কার্যক্রম প্রুফসহ সেভ ও Google Sheet-এ সিঙ্ক হয়েছে!', 'Official activity proof saved & synced!')
          : tr(
              lang,
              'ভিজিট, কাস্টমার CRM ও Google Sheet একসাথে আপডেট হয়েছে!',
              'Visit, CRM lead & Google Sheet synced live!'
            )
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- TAB 2 CALCULATIONS ----------
  const spotVehicle = useMemo(
    () => vehicles.find((v) => v.id === spotVehId) || vehicles[0],
    [vehicles, spotVehId]
  );

  const spotCalc = useMemo(() => {
    const base =
      spotMode === 'cash'
        ? spotVehicle?.cashPrice || 1270000
        : spotVehicle?.instPrice || spotVehicle?.askPrice || 1550000;
    const priceAfterDisc = Math.max(0, base - spotDisc);
    const effectiveRate = spotMode === 'hybrid0' ? 0 : spotMode === 'cash' ? 0 : spotRate;
    const effectiveDpPct = spotMode === 'cash' ? 100 : spotMode === 'hybrid0' ? Math.max(50, spotDpPct) : spotDpPct;
    const dpAmt = Math.round((priceAfterDisc * effectiveDpPct) / 100);
    const principal = Math.max(0, priceAfterDisc - dpAmt);
    const totalInterest = Math.round(principal * (effectiveRate / 100) * (spotMonths / 12));
    const emiAmt =
      spotMode === 'cash' ? 0 : Math.round((principal + totalInterest) / Math.max(1, spotMonths));
    const finalTotal = dpAmt + principal + totalInterest;
    const netMonthlyProfit = tripIncome - (emiAmt + fuelDriverCost);
    const breakEvenMonths = netMonthlyProfit > 0 ? Math.ceil(dpAmt / netMonthlyProfit) : null;
    const vehStr = `${spotVehicle?.name || ''} ${spotVehicle?.model || ''}`.toLowerCase();
    const matchedPolicy = OPUS_POLICY_ROWS.find((r) => {
      const targetMode =
        spotMode === 'cash' ? 'CASH' : spotMode === 'hybrid0' ? 'HB' : 'HP';
      const firstWord = r.name.split(' ').slice(-1)[0].toLowerCase();
      return (
        (vehStr.includes(firstWord) || vehStr.includes(r.name.toLowerCase())) &&
        r.mode.startsWith(targetMode)
      );
    }) || OPUS_POLICY_ROWS.find((r) => vehStr.includes(r.name.toLowerCase()));
    return {
      priceAfterDisc,
      dpAmt,
      emiAmt,
      finalTotal,
      effectiveRate,
      effectiveDpPct,
      netMonthlyProfit,
      breakEvenMonths,
      matchedPolicy,
    };
  }, [spotVehicle, spotMode, spotDisc, spotDpPct, spotMonths, spotRate, tripIncome, fuelDriverCost]);

  const spotAutoRefNo = useMemo(() => {
    let prefix = 'FC';
    let officerCode = deriveOfficerCode(profile);
    try {
      const p = localStorage.getItem('opus_ref_prefix');
      if (p === 'FB' || p === 'FC') prefix = p;
      const o = localStorage.getItem('opus_ref_officer');
      if (o) officerCode = o;
    } catch {
      // ignore
    }
    return buildAutoQuotationRef({
      vehicle: spotVehicle,
      quotations,
      profile,
      prefix,
      officerCode,
    });
  }, [spotVehicle, quotations, profile]);

  const handleSaveSpotQuotation = async () => {
    if (!spotVehicle) return;
    setSavingQuote(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const validUntil = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
      const q: Quotation = {
        id: `q_${Date.now()}`,
        refNo: spotAutoRefNo,
        date: today,
        validUntil,
        qty: 1,
        custDesig: desig.trim() || 'Proprietor',
        custName: name.trim() || lastSavedLead?.name || 'Valued Client',
        custOrg: org.trim() || shortLoc.trim() || 'Bangladesh',
        custPhone: phone.trim() || lastSavedLead?.phone || '',
        custEmail: '',
        custAddr: loc.trim() || shortLoc.trim() || 'Dhaka, Bangladesh',
        vehId: spotVehicle.id,
        vehTitle: `${spotVehicle.name} ${spotVehicle.model}`,
        mode:
          spotMode === 'cash'
            ? 'Cash Dealer'
            : spotMode === 'hybrid0'
            ? 'Hybrid 0% Interest'
            : 'Installment',
        price: spotCalc.priceAfterDisc,
        disc: spotDisc,
        dpPct: spotCalc.effectiveDpPct,
        months: spotMode === 'cash' ? 0 : spotMonths,
        rate: spotCalc.effectiveRate,
        extra: 0,
        vts: false,
        dpAmt: spotCalc.dpAmt,
        emiAmt: spotCalc.emiAmt,
        finalTotal: spotCalc.finalTotal,
      };
      await onSaveQuotation(q);
      setVeh(q.vehTitle);
      setDealStage('Quotation');
      onToast(
        tr(
          lang,
          `কোটেশন (${spotAutoRefNo}) সেভ হয়ে সরাসরি ল্যাপটপ কোটেশন ফোল্ডারে গেছে!`,
          `Official Quotation (${spotAutoRefNo}) saved and synced directly to Laptop!`
        )
      );
    } finally {
      setSavingQuote(false);
    }
  };

  // ---------- TAB 3: COMPETITOR & AI REPLY ----------
  const activeComp = useMemo(
    () => competitors.find((c) => c.id === selectedCompId) || competitors[0],
    [competitors, selectedCompId]
  );

  const matchedOurVehicle = useMemo(() => {
    if (!activeComp) return vehicles[0];
    return (
      vehicles.find((v) => v.id === activeComp.ourVehId) ||
      vehicles.find((v) =>
        `${v.name} ${v.model}`.toLowerCase().includes(activeComp.ourVehName.toLowerCase())
      ) ||
      vehicles[0]
    );
  }, [activeComp, vehicles]);

  const handleGenerateFieldReply = async () => {
    if (!clientObjection.trim()) return;
    setAiReplyBusy(true);
    try {
      const resp = await fetch('/api/ai/sales-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerQuestion: clientObjection,
          vehicleModel: veh || `${spotVehicle?.name || ''} ${spotVehicle?.model || ''}`,
          language: lang,
          brandContext: brands.combined,
          customerBudget: `${bdt(spotCalc.dpAmt)} DP`,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || 'AI reply failed');
      setAiReply(json.reply || '');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI reply error');
    } finally {
      setAiReplyBusy(false);
    }
  };

  // ---------- TAB 4: TODAY'S FOLLOW-UPS & QR ----------
  const todayIso = new Date().toISOString().slice(0, 10);
  const dueFollowUps = useMemo(
    () =>
      customers
        .filter((c) => c.status !== 'Closed-Won' && c.status !== 'Lost')
        .sort((a, b) => (a.fdate || '9999').localeCompare(b.fdate || '9999'))
        .slice(0, 12),
    [customers]
  );

  const vcardUrl = `${brands.combined}\n${profile.name} (${profile.role})\nPhone/WhatsApp: ${profile.phone}\nEmail: ${profile.email}\nShowroom: ${profile.address}`;

  const spotQuoteText = `*${brands.combined} — Spot Quotation*\nModel: ${spotVehicle?.name || ''} ${spotVehicle?.model || ''}\nPlan: ${
    spotMode === 'cash'
      ? 'Cash Price'
      : spotMode === 'hybrid0'
      ? `0% Interest Hybrid (${spotMonths} Months)`
      : `${spotMonths} Months Installment (${spotRate}%)`
  }\nFinal Price: ${bdt(spotCalc.priceAfterDisc)}\nDown Payment (${spotCalc.effectiveDpPct}%): ${bdt(spotCalc.dpAmt)}\n${
    spotCalc.emiAmt > 0 ? `Monthly EMI: ${bdt(spotCalc.emiAmt)}\n` : ''
  }Est. Net Monthly Profit: ${bdt(spotCalc.netMonthlyProfit)}/mo\nContact: ${profile.name} (${profile.phone})`;

  const todayVisitsCount = useMemo(
    () => proofs.filter((p) => (p.date || '').includes(todayIso)).length,
    [proofs, todayIso]
  );

  const todayEodWhatsapp = `*${brands.combined} — Field Report (${todayIso})*\nOfficer: ${profile.name}\nVisits Today: ${todayVisitsCount} (Session New: ${submittedCount})\nTotal Leads: ${customers.length} · Hot: ${customers.filter((c) => c.status === 'Hot').length}\nQuotations: ${quotations.length}`;

  const matchedExistingCustomer = useMemo(() => {
    const d = waDigits(phone);
    if (!d || d.length < 7) return null;
    return customers.find((c) => waDigits(c.phone) === d) || null;
  }, [customers, phone]);

  const matchedCustomerLedgerDue = useMemo(() => {
    if (!matchedExistingCustomer) return 0;
    const matchName = matchedExistingCustomer.name.trim().toLowerCase();
    return ledger
      .filter((l) => l.cust.trim().toLowerCase() === matchName)
      .reduce((s, l) => s + Math.max(0, (Number(l.total) || 0) - (Number(l.paid) || 0)), 0);
  }, [ledger, matchedExistingCustomer]);

  const todayCheckinIn = useMemo(
    () => checkins.find((c) => c.date === todayIso && c.checkType === 'Check-In'),
    [checkins, todayIso]
  );
  const todayCheckinOut = useMemo(
    () => checkins.find((c) => c.date === todayIso && c.checkType === 'Check-Out'),
    [checkins, todayIso]
  );

  const handleQuickCheckin = async (checkType: 'Check-In' | 'Check-Out') => {
    if (!onSaveCheckin) return;
    setCheckinBusy(true);
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 5);
    const saveNow = async (cLat?: number, cLng?: number) => {
      const okCoords = typeof cLat === 'number' && typeof cLng === 'number';
      await onSaveCheckin(
        {
          id: `chk_${Date.now()}`,
          date: dateStr,
          checkType,
          time: timeStr,
          area: shortLoc.trim() || loc.trim() || (okCoords ? `GPS (${cLat!.toFixed(4)}, ${cLng!.toFixed(4)})` : 'Field Duty'),
          ...(okCoords ? { lat: cLat, lng: cLng, hasCoords: true } : { hasCoords: false }),
          notes: `Mobile Visit Form (${profile.name})`,
        },
        true
      );
      setCheckinBusy(false);
      onToast(tr(lang, `${checkType} (${timeStr}) সেভ হয়েছে!`, `${checkType} saved at ${timeStr}!`));
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => void saveNow(pos.coords.latitude, pos.coords.longitude),
        () => void saveNow(),
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      await saveNow();
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24">
      {/* Compact Sticky Field Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-2.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExitVisitMode}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{tr(lang, 'মূল অ্যাপ', 'Laptop App')}</span>
          </button>

          <div className="min-w-0 text-center">
            <h1 className="text-sm font-extrabold truncate">
              {tr(lang, 'ফিল্ড মার্কেট ফর্ম শিট', 'Opus Field Form Sheet')}
            </h1>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {connectedEmail ? connectedEmail : tr(lang, 'লোকাল মোড', 'Local Mode')} ·{' '}
              <span className="tabular-nums font-semibold">
                {todayVisitsCount} {tr(lang, 'টি আজকের ভিজিট', 'today')}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {pendingSyncCount > 0 && (
              <button
                type="button"
                onClick={onFlushPendingSync}
                className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold whitespace-nowrap"
                title="Sync pending offline records"
              >
                ⏳ {pendingSyncCount} Sync
              </button>
            )}
            {connectedEmail ? (
              <button
                type="button"
                onClick={onSyncAllToSheet}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
                title="Sync to Google Sheet"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span className="hidden sm:inline">{tr(lang, 'শিট সিঙ্ক', 'Sync Sheet')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0b1f3b] text-white text-xs font-semibold whitespace-nowrap"
              >
                <Cloud className="w-4 h-4" />
                <span>{tr(lang, 'Gmail কানেক্ট', 'Connect')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Responsive Desktop + Mobile Workspace Container */}
      <main className="max-w-5xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
        {/* ================= TAB 1: SMART FIELD INTAKE FORM ================= */}
        {fieldTab === 'intake' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
            >
              {/* AI Field Assistants Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    {tr(lang, 'স্মার্ট ভিজিট ও কাস্টমার এন্ট্রি', 'Smart Field Visit & Lead Form')}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {tr(
                      lang,
                      'একবার সেভ করলে প্রুফ + কাস্টমার CRM + গুগল শিট সব আপডেট হবে',
                      'One submit updates Visit Vault, CRM Lead & Google Sheet together'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  <label className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-semibold cursor-pointer whitespace-nowrap">
                    <Camera className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{aiBusy ? '...' : tr(lang, 'কার্ড স্ক্যান (AI)', 'Scan Card')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={handleScanCardPhoto}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleVoiceToForm}
                    disabled={aiBusy}
                    className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-semibold whitespace-nowrap ${
                      recordingVoice
                        ? 'bg-rose-600 text-white'
                        : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {recordingVoice ? (
                      <>
                        <Square className="w-3.5 h-3.5" /> {tr(lang, 'থামান', 'Stop')}
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 text-rose-600" />{' '}
                        {tr(lang, 'ভয়েসে লিখুন', 'Voice Fill')}
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* 1-Tap Daily Field Check-In / Check-Out Bar */}
              {onSaveCheckin && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {tr(lang, 'আজকের হাজিরা:', 'Daily Duty:')}
                    </span>
                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                      IN: {todayCheckinIn?.time || '—'}
                    </span>
                    <span className="text-[11px] font-mono text-rose-600 dark:text-rose-400">
                      OUT: {todayCheckinOut?.time || '—'}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      disabled={checkinBusy}
                      onClick={() => handleQuickCheckin('Check-In')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                    >
                      ✓ Check-In
                    </button>
                    <button
                      type="button"
                      disabled={checkinBusy}
                      onClick={() => handleQuickCheckin('Check-Out')}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold"
                    >
                      Check-Out
                    </button>
                  </div>
                </div>
              )}

              {/* Visit Mode Switcher: Customer Visit vs Official / Assembly Plant / Others */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setVisitType('Customer')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl font-bold border transition-colors ${
                    visitType === 'Customer'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tr(lang, 'কাস্টমার ভিজিট', 'Customer Visit')}
                </button>
                <button
                  type="button"
                  onClick={() => setVisitType('Official / Others')}
                  className={`min-h-[44px] px-3 py-2 rounded-xl font-bold border transition-colors ${
                    visitType === 'Official / Others'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tr(lang, 'অফিসিয়াল / প্ল্যান্ট / আদার্স', 'Official / Plant / Others')}
                </button>
              </div>

              {/* Essential Visit Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {visitType === 'Official / Others' && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-amber-700 dark:text-amber-400 mb-1">
                      {tr(lang, 'কার্যক্রমের ধরন *', 'Activity Category *')}
                    </label>
                    <select
                      value={activityCategory}
                      onChange={(e) => setActivityCategory(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-slate-950"
                    >
                      {OFFICIAL_ACTIVITY_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {visitType === 'Official / Others'
                      ? tr(lang, 'কোথায় গেছেন / কাজের শিরোনাম *', 'Place / Duty Title *')
                      : tr(lang, 'কাস্টমার / মার্কেটের নাম *', 'Customer / Market Name *')}
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      visitType === 'Official / Others'
                        ? tr(lang, 'যেমন: উত্তরা অ্যাসেম্বলি প্ল্যান্ট / BRTA', 'e.g. Assembly Plant / Workshop')
                        : tr(lang, 'নাম বা ট্রান্সপোর্টের নাম...', 'Client or market name...')
                    }
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {visitType === 'Official / Others'
                      ? tr(lang, 'যোগাযোগ নম্বর (ঐচ্ছিক)', 'Contact Phone (Optional)')
                      : tr(lang, 'মোবাইল নম্বর *', 'Mobile Number *')}
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    required={visitType === 'Customer'}
                  />
                </div>
                {matchedExistingCustomer && (
                  <div className="sm:col-span-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <b className="text-amber-900 dark:text-amber-300">
                        পুরোনো কাস্টমার পাওয়া গেছে: {matchedExistingCustomer.name}
                      </b>
                      <div className="text-[11px] text-amber-800 dark:text-amber-400">
                        মডেল: {matchedExistingCustomer.veh || '—'} · স্ট্যাটাস: {matchedExistingCustomer.status} ({matchedExistingCustomer.dealStage || 'Inquiry'})
                        {matchedCustomerLedgerDue > 0 ? ` · বাকি: ${bdt(matchedCustomerLedgerDue)}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadCustomerIntoForm(matchedExistingCustomer)}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-bold shrink-0"
                    >
                      তথ্য লোড করুন
                    </button>
                  </div>
                )}
                {visitType === 'Customer' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {tr(lang, 'প্রতিষ্ঠান / পদবি (ঐচ্ছিক)', 'Company / Designation')}
                      </label>
                      <input
                        value={org}
                        onChange={(e) => setOrg(e.target.value)}
                        placeholder={tr(lang, 'প্রতিষ্ঠান বা পদবি', 'Organization name')}
                        className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {tr(lang, 'ক্যাটাগরি / পেশা', 'Category / Segment')}
                      </label>
                      <select
                        value={comp}
                        onChange={(e) => setComp(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {PROFESSION_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {visitType === 'Official / Others'
                      ? tr(lang, 'সংশ্লিষ্ট গাড়ি (ঐচ্ছিক)', 'Related Vehicle (Optional)')
                      : tr(lang, 'আগ্রহী গাড়ির মডেল', 'Interested Vehicle')}
                  </label>
                  <select
                    value={veh}
                    onChange={(e) => setVeh(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {visitType === 'Official / Others' && (
                      <option value="">{tr(lang, '-- প্রযোজ্য নয় --', '-- Not Applicable --')}</option>
                    )}
                    {vehicles.map((v) => {
                      const full = `${v.name} ${v.model}`;
                      return (
                        <option key={v.id} value={full}>
                          {full}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {visitType === 'Official / Others'
                      ? tr(lang, 'অফিস / সুপারভাইজার রেফারেন্স', 'Reference / Department')
                      : tr(lang, 'রেফারেল / ব্রোকার (যদি থাকে)', 'Referred By / Broker')}
                  </label>
                  <input
                    value={referredBy}
                    onChange={(e) => setReferredBy(e.target.value)}
                    placeholder={
                      visitType === 'Official / Others'
                        ? tr(lang, 'যার সাথে দেখা করেছেন / অফিস নাম', 'Person met / unit name...')
                        : tr(lang, 'ব্রোকার বা পরিচিত নাম...', 'Broker / referrer name...')
                    }
                    className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              {visitType === 'Customer' && (
                <>
                  {/* Lead Temperature, Pipeline Stage & Follow-up */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {tr(lang, 'লিড স্ট্যাটাস', 'Lead Temperature')}
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {LEAD_STATUSES.map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setLeadStatus(st)}
                            className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              leadStatus === st
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {tr(lang, 'ডিল পাইপলাইন ধাপ', 'Pipeline Stage')}
                      </label>
                      <select
                        value={dealStage}
                        onChange={(e) => setDealStage(e.target.value as DealStage)}
                        className="w-full min-h-[44px] px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {DEAL_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {tr(lang, 'পরবর্তী ফলো-আপ তারিখ', 'Next Follow-up Date')}
                      </label>
                      <input
                        type="date"
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  {/* Quick Missing Docs Checklist */}
                  <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                        <ClipboardList className="w-3.5 h-3.5 text-emerald-700" />
                        {tr(lang, 'ডকুমেন্ট স্ট্যাটাস (কয়টি রেডি আছে টিক দিন)', 'Documents Collected Today')}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        {docs.filter(Boolean).length}/6
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
                      {DOC_NAMES.map((dn, idx) => (
                        <button
                          key={dn}
                          type="button"
                          onClick={() => setDocs((prev) => prev.map((v, i) => (i === idx ? !v : v)))}
                          className={`min-h-[40px] px-2.5 py-1.5 rounded-lg border text-left flex items-center gap-1.5 transition-colors ${
                            docs[idx]
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-300 font-semibold'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              docs[idx] ? 'text-emerald-600' : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                          <span className="truncate">{dn}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Location & GPS */}
              <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold flex items-center gap-1 text-slate-700 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-rose-600" />
                  {tr(lang, 'লোকেশন, লাইভ GPS ও গুগল ম্যাপ লিংক', 'Location, Live GPS & Google Maps Link')}
                </div>
                <MapPinPicker
                  lang={lang}
                  lat={lat}
                  lng={lng}
                  hasCoords={hasCoords}
                  loc={loc}
                  mapUrl={mapUrl}
                  onChange={(patch) => {
                    setLat(patch.lat);
                    setLng(patch.lng);
                    setHasCoords(patch.hasCoords);
                    setLoc(patch.loc);
                    setShortLoc(patch.shortLoc);
                    setMapUrl(patch.mapUrl);
                  }}
                />
              </div>

              {/* Media Capture */}
              <MediaCaptureVault
                uid={uid}
                recordId={proofId}
                items={mediaItems}
                onChange={setMediaItems}
                defaultWatermark
                watermarkLines={[
                  new Date().toLocaleString(),
                  shortLoc.trim() || loc.trim() || (hasCoords ? `GPS: ${lat.toFixed(4)}, ${lng.toFixed(4)}` : 'Field Market Visit'),
                  `${profile.name} · ${brands.shortTag}`,
                ]}
              />

              {/* Optional Test Drive + Field TA/DA Expense */}
              <div className={`grid grid-cols-1 ${visitType === 'Customer' ? 'sm:grid-cols-2' : ''} gap-3 text-xs pt-1 border-t border-slate-100 dark:border-slate-800`}>
                {visitType === 'Customer' && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
                    <label className="flex items-center gap-2 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bookTestDrive}
                        onChange={(e) => setBookTestDrive(e.target.checked)}
                      />
                      <CalendarClock className="w-4 h-4 text-sky-600" />
                      <span>{tr(lang, 'টেস্ট ড্রাইভ বুক করুন', 'Schedule Test Drive')}</span>
                    </label>
                    {bookTestDrive && (
                      <input
                        type="datetime-local"
                        value={testDriveDt}
                        onChange={(e) => setTestDriveDt(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      />
                    )}
                  </div>
                )}

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-amber-600" />
                    <span>{tr(lang, 'ফিল্ড যাতায়াত খরচ (TA/DA ৳)', 'Field TA/DA Expense (৳)')}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={expenseAmt}
                      onChange={(e) => setExpenseAmt(e.target.value)}
                      placeholder="৳ 0"
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                    />
                    <input
                      value={expenseNote}
                      onChange={(e) => setExpenseNote(e.target.value)}
                      placeholder={tr(lang, 'খরচের বিবরণ (যেমন: রিকশা/লাঞ্চ)', 'CNG / Fuel / Lunch')}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  {tr(lang, 'ভিজিট নোট ও মন্তব্য', 'Visit Notes & Feedback')}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={tr(
                    lang,
                    'কাস্টমারের চাহিদা, কিস্তি/ক্যাশ আলোচনা, পরবর্তী পদক্ষেপ...',
                    'Client needs, cash/installment preference, next follow-up...'
                  )}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              {(profile.sheetId || profile.appsScriptUrl) && (
                <label className="flex items-center gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncSheet}
                    onChange={(e) => setSyncSheet(e.target.checked)}
                  />
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                  <span>
                    {tr(
                      lang,
                      'সেভের সাথে সাথে Google Sheets-এও অটো-রো যোগ করুন',
                      'Also append this visit row automatically to Google Sheets'
                    )}
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting
                  ? tr(lang, 'আপলোড ও সেভ হচ্ছে...', 'Uploading & Syncing...')
                  : tr(lang, 'সেভ ও ল্যাপটপ + Google Sheet-এ সিঙ্ক করুন', 'Save & Sync to Laptop + Sheet')}
              </button>
            </form>

            {/* Right Desktop Context Panel: Instant Post-Save Actions & Quick Spot Jump */}
            <aside className="lg:col-span-4 space-y-4">
              {lastSavedLead && (
                <div className="bg-white dark:bg-slate-900 border border-emerald-500 rounded-2xl p-4 space-y-3 shadow-sm">
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    {tr(lang, 'সর্বশেষ সেভকৃত কাস্টমার', 'Just Saved to Cloud')}
                  </div>
                  <div className="text-sm font-extrabold">
                    {lastSavedLead.name}{' '}
                    <span className="text-xs font-mono text-slate-500">{lastSavedLead.phone}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">{lastSavedLead.veh}</div>
                  <div className="grid grid-cols-1 gap-2 text-xs">
                    <a
                      href={`https://wa.me/${waDigits(lastSavedLead.phone)}?text=${encodeURIComponent(
                        `আসসালামু আলাইকুম ${lastSavedLead.name}, আমি ${brands.combined} থেকে ${profile.name} বলছি। আজ আমাদের ${lastSavedLead.veh} নিয়ে আলোচনা করার জন্য ধন্যবাদ!${
                          lastSavedLead.missingDocs.length
                            ? `\n\nবুকিং প্রসেসের জন্য অনুগ্রহ করে এই কাগজপত্রগুলো পাঠাবেন:\n• ${lastSavedLead.missingDocs.join('\n• ')}`
                            : ''
                        }`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 text-white font-semibold flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4" />
                      {tr(lang, 'WhatsApp গ্রিটিং ও ডকুমেন্টস চাই', 'Send WhatsApp Docs List')}
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setName(lastSavedLead.name);
                        setPhone(lastSavedLead.phone);
                        setFieldTab('quote');
                      }}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Calculator className="w-4 h-4 text-rose-600" />
                      {tr(lang, 'এই কাস্টমারকে স্পট কোটেশন দিন', 'Make Spot Quotation')}
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {tr(lang, 'আজকের দ্রুত অ্যাকশন', 'Field Shortcuts')}
                  </h3>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {submittedCount} {tr(lang, 'নতুন', 'new')}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setFieldTab('quote')}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between font-semibold"
                  >
                    <span className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-emerald-700" />
                      {tr(lang, 'স্পট দাম ও কিস্তি দেখুন', 'Spot Price & EMI')}
                    </span>
                    <span className="text-slate-400">→</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCompetitorPpt(activeComp?.id)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-between font-bold"
                  >
                    <span className="flex items-center gap-2">
                      <Presentation className="w-4 h-4" />
                      {tr(lang, '১-ক্লিক কম্পিটিটর PPT দেখান', '1-Click Competitor PPT')}
                    </span>
                    <span>→</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFieldTab('tasks')}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between font-semibold"
                  >
                    <span className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-amber-600" />
                      {tr(lang, 'ক্লায়েন্টকে QR কার্ড দেখান', 'Show Visiting Card QR')}
                    </span>
                    <span className="text-slate-400">→</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* ================= TAB 2: FIELD SPOT QUOTATION & ROI ================= */}
        {fieldTab === 'quote' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-emerald-700" />
                {tr(lang, 'ফিল্ড স্পট প্রাইস, EMI ও ROI হিসাব', 'Field Spot Quotation & Client ROI')}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {tr(lang, 'গাড়ির মডেল বাছাই করুন', 'Select Model')}
                  </label>
                  <select
                    value={spotVehId}
                    onChange={(e) => setSpotVehId(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} {v.model} ({v.cat}) — Cash {bdt(v.cashPrice)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {tr(lang, 'পেমেন্ট মোড', 'Payment Mode')}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { k: 'cash' as const, label: tr(lang, 'নগদ / ডিলার', 'Cash') },
                      { k: 'hybrid0' as const, label: tr(lang, '০% হাইব্রিড', '0% Hybrid') },
                      { k: 'installment' as const, label: tr(lang, 'কিস্তি (EMI)', 'Installment') },
                    ].map((m) => (
                      <button
                        key={m.k}
                        type="button"
                        onClick={() => setSpotMode(m.k)}
                        className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-colors ${
                          spotMode === m.k
                            ? 'bg-emerald-700 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {spotMode !== 'cash' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {tr(lang, 'ডাউন পেমেন্ট (%)', 'Down Payment %')}
                      </label>
                      <input
                        type="number"
                        min={20}
                        max={85}
                        value={spotDpPct}
                        onChange={(e) => setSpotDpPct(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {tr(lang, 'মেয়াদ (মাস)', 'Tenure (Months)')}
                      </label>
                      <select
                        value={spotMonths}
                        onChange={(e) => setSpotMonths(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                      >
                        {[12, 18, 24, 30, 36].map((m) => (
                          <option key={m} value={m}>
                            {m} Months
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        {tr(lang, 'সুদের হার (%)', 'Interest Rate %')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        disabled={spotMode === 'hybrid0'}
                        value={spotMode === 'hybrid0' ? 0 : spotRate}
                        onChange={(e) => setSpotRate(Number(e.target.value))}
                        className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums disabled:opacity-50"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {tr(lang, 'ডিসকাউন্ট (৳)', 'Discount (৳)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    value={spotDisc}
                    onChange={(e) => setSpotDisc(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Client Profit / ROI */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {tr(lang, 'কাস্টমারের মাসিক আয় ও লাভের হিসাব (ROI)', 'Client Monthly Earning & Profit (ROI)')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      {tr(lang, 'মাসিক ট্রিপ / ভাড়া আয় (৳)', 'Monthly Trip Revenue (৳)')}
                    </label>
                    <input
                      type="number"
                      step={5000}
                      value={tripIncome}
                      onChange={(e) => setTripIncome(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      {tr(lang, 'মাসিক তেল + ড্রাইভার খরচ (৳)', 'Fuel + Driver Cost (৳)')}
                    </label>
                    <input
                      type="number"
                      step={2500}
                      value={fuelDriverCost}
                      onChange={(e) => setFuelDriverCost(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Spot Quotation Summary Output */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-500">
                    {spotVehicle?.name} {spotVehicle?.model}
                  </div>
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    Ref: {spotAutoRefNo}
                  </span>
                </div>
                <div className="text-2xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {bdt(spotCalc.priceAfterDisc)}
                </div>
                <div className="text-[11px] text-slate-500">
                  {spotVehicle?.warranty || '1 Year / 35,000 km Warranty'}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <div className="text-[11px] text-slate-500">
                    {tr(lang, 'ডাউন পেমেন্ট', 'Down Payment')} ({spotCalc.effectiveDpPct}%)
                  </div>
                  <div className="text-base font-extrabold font-mono tabular-nums">
                    {bdt(spotCalc.dpAmt)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <div className="text-[11px] text-slate-500">
                    {tr(lang, 'মাসিক কিস্তি (EMI)', 'Monthly EMI')}
                  </div>
                  <div className="text-base font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                    {spotCalc.emiAmt > 0 ? bdt(spotCalc.emiAmt) : tr(lang, 'নগদ ক্যাশ', 'Cash Deal')}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    {tr(lang, 'ক্লায়েন্টের মাসিক নিট লাভ', 'Client Net Profit/mo')}
                  </div>
                  <div className="text-base font-extrabold font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                    {bdt(spotCalc.netMonthlyProfit)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <div className="text-[11px] text-slate-500">
                    {tr(lang, 'পুঁজি উঠবে (Break-even)', 'DP Break-even')}
                  </div>
                  <div className="text-base font-extrabold font-mono tabular-nums">
                    {spotCalc.breakEvenMonths
                      ? `${spotCalc.breakEvenMonths} ${tr(lang, 'মাস', 'mo')}`
                      : '—'}
                  </div>
                </div>
              </div>

              {spotCalc.matchedPolicy && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-[11px]">
                  <b>OPUS Policy Ref:</b> {spotCalc.matchedPolicy.name} · {spotCalc.matchedPolicy.modeName} (DP {bdt(spotCalc.matchedPolicy.dp)}
                  {spotCalc.matchedPolicy.emi > 0 ? ` · EMI ${bdt(spotCalc.matchedPolicy.emi)}` : ''})
                </div>
              )}

              <div className="space-y-2 text-xs pt-1">
                <button
                  type="button"
                  disabled={savingQuote}
                  onClick={handleSaveSpotQuotation}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0b1f3b] hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  {savingQuote
                    ? tr(lang, 'সেভ হচ্ছে...', 'Saving...')
                    : tr(lang, 'অফিশিয়াল কোটেশন ল্যাপটপে সেভ করুন', 'Save Official Quote to Laptop')}
                </button>
                <a
                  href={`https://wa.me/${phone ? waDigits(phone) : ''}?text=${encodeURIComponent(spotQuoteText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  {tr(lang, 'WhatsApp-এ স্পট কোটেশন পাঠান', 'Send Spot Quote on WhatsApp')}
                </a>
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: COMPETITOR BATTLECARDS & AI REPLY ================= */}
        {fieldTab === 'competitor' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-rose-600" />
                  {tr(lang, 'ফিল্ড কম্পিটিটর ব্যাটলকার্ড', 'Field Competitor Comparison')}
                </h2>
                <button
                  type="button"
                  onClick={() => onOpenCompetitorPpt(activeComp?.id)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  <Presentation className="w-3.5 h-3.5" />
                  {tr(lang, 'ফুলস্ক্রিন PPT স্লাইড', 'Fullscreen PPT Slide')}
                </button>
              </div>

              <select
                value={activeComp?.id || ''}
                onChange={(e) => setSelectedCompId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {competitors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.ourVehName} vs {c.compBrand} {c.compModel}
                  </option>
                ))}
              </select>

              {activeComp && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                      <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        {brands.shortTag}
                      </div>
                      <div className="font-extrabold text-sm mt-0.5">{activeComp.ourVehName}</div>
                      <div className="font-mono tabular-nums font-bold text-emerald-800 dark:text-emerald-200 mt-1">
                        {bdt(matchedOurVehicle?.cashPrice || 0)}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                        {matchedOurVehicle?.engine || '—'} · {matchedOurVehicle?.warranty || '1 Yr / 35k km'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] font-bold text-rose-600">{activeComp.compBrand}</div>
                      <div className="font-extrabold text-sm mt-0.5">{activeComp.compModel}</div>
                      <div className="font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200 mt-1">
                        {bdt(activeComp.compPrice)}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {activeComp.compEngine || '—'} · {activeComp.compWarranty || '—'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">
                        {tr(lang, 'কেন আমাদের গাড়ি সেরা:', 'Why OPUS Wins:')}
                      </div>
                      <ul className="space-y-1 list-disc pl-4 text-slate-700 dark:text-slate-300">
                        {activeComp.ourAdvantage.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="font-bold text-rose-600 dark:text-rose-400">
                        {tr(lang, 'কম্পিটিটরের সীমাবদ্ধতা:', 'Competitor Gaps:')}
                      </div>
                      <ul className="space-y-1 list-disc pl-4 text-slate-700 dark:text-slate-300">
                        {activeComp.compWeaknesses.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {activeComp.bossSummaryPoint && (
                    <div className="p-3 rounded-xl bg-slate-900 text-white text-xs">
                      <span className="text-amber-300 font-bold">1-Line Pitch: </span>
                      {activeComp.bossSummaryPoint}
                    </div>
                  )}

                  <a
                    href={`https://wa.me/${phone ? waDigits(phone) : ''}?text=${encodeURIComponent(
                      `*${activeComp.ourVehName} vs ${activeComp.compBrand} ${activeComp.compModel}*\n\n*আমাদের মূল সুবিধা:*\n• ${activeComp.ourAdvantage.join('\n• ')}\n\n${activeComp.bossSummaryPoint}\n- ${profile.name} (${profile.phone})`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    {tr(lang, 'এই তুলনা WhatsApp-এ শেয়ার করুন', 'Share Comparison via WhatsApp')}
                  </a>
                </div>
              )}
            </div>

            {/* AI Client Objection Reply Helper */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                {tr(lang, 'তাৎক্ষণিক AI কাস্টমার উত্তর', 'Instant AI Objection Reply')}
              </h3>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {[
                  'দাম একটু বেশি মনে হচ্ছে',
                  'পার্টস ও সার্ভিস কোথায় পাবো?',
                  'কম ডাউন পেমেন্টে কিস্তি হবে?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setClientObjection(q)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-medium"
                  >
                    {q}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={clientObjection}
                onChange={(e) => setClientObjection(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                placeholder={tr(lang, 'কাস্টমারের প্রশ্ন লিখুন...', 'Enter client question...')}
              />
              <button
                type="button"
                disabled={aiReplyBusy}
                onClick={handleGenerateFieldReply}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white text-xs font-bold"
              >
                {aiReplyBusy
                  ? tr(lang, 'উত্তর তৈরি হচ্ছে...', 'Generating...')
                  : tr(lang, 'AI স্মার্ট উত্তর তৈরি করুন', 'Generate Smart Pitch')}
              </button>
              {aiReply && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                  <div className="whitespace-pre-wrap leading-relaxed">{aiReply}</div>
                  <div className="flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(aiReply);
                        onToast(tr(lang, 'উত্তর কপি হয়েছে!', 'Reply copied!'));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-semibold"
                    >
                      <Copy className="w-3 h-3" /> {tr(lang, 'কপি', 'Copy')}
                    </button>
                    <a
                      href={`https://wa.me/${phone ? waDigits(phone) : ''}?text=${encodeURIComponent(aiReply)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      <Send className="w-3 h-3" /> WhatsApp
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 4: TODAY'S FOLLOW-UPS, QR CARD & SYNC LOG ================= */}
        {fieldTab === 'tasks' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Due Follow-up Queue */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <ListChecks className="w-4 h-4 text-emerald-700" />
                  {tr(lang, 'ফলো-আপ কাস্টমার তালিকা (ট্যাপ করে ফর্মে লোড করুন)', 'Field Follow-Up Queue')}
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {dueFollowUps.length}
                </span>
              </div>

              {dueFollowUps.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  {tr(lang, 'কোনো ফলো-আপ লিড বাকি নেই।', 'No pending follow-ups.')}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dueFollowUps.map((c) => {
                    const isOverdue = Boolean(c.fdate && c.fdate <= todayIso);
                    return (
                      <div
                        key={c.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold truncate">
                            {c.name}{' '}
                            <span className="font-mono text-slate-500 font-normal">{c.phone}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {c.veh || '—'} · {c.loc || 'Bangladesh'} · {c.status}
                            {c.fdate && (
                              <>
                                {' '}
                                ·{' '}
                                <span className={isOverdue ? 'text-rose-600 font-semibold' : ''}>
                                  {c.fdate}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={`tel:${c.phone}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700"
                            title="Call"
                          >
                            <Phone className="w-3.5 h-3.5 text-emerald-700" />
                          </a>
                          <a
                            href={`https://wa.me/${waDigits(c.phone)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg bg-emerald-600 text-white"
                            title="WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => loadCustomerIntoForm(c)}
                            className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white font-semibold"
                          >
                            {tr(lang, 'ভিজিট আপডেট', 'Log Visit')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Client Visiting Card QR + Sync Log & Boss Report */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl bg-gradient-to-br from-[#0b1f3b] via-emerald-900 to-[#991b1b] text-white p-4 space-y-3 shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-amber-200">{brands.combined}</div>
                    <div className="text-base font-extrabold mt-0.5">{profile.name}</div>
                    <div className="text-xs text-emerald-200">{profile.role}</div>
                    <div className="text-xs font-mono mt-1">{profile.phone}</div>
                  </div>
                  <QrCodeCanvas value={vcardUrl} size={92} alt="Digital Visiting Card QR" />
                </div>
                <div className="text-[11px] text-slate-200 pt-2 border-t border-white/15">
                  {tr(
                    lang,
                    'ক্লায়েন্টকে ফোনের এই QR কোড স্ক্যান করতে বললে সাথে সাথেই আপনার নম্বর সেভ হয়ে যাবে।',
                    'Show this QR on your phone so clients can scan and save your contact instantly.'
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold">
                    {tr(lang, 'ক্লাউড ও Google Sheet সিঙ্ক স্ট্যাটাস', 'Cloud & Google Sheet Sync')}
                  </span>
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold">
                    {proofs.length} {tr(lang, 'ভিজিট সেভড', 'saved')}
                  </span>
                </div>
                {profile.sheetUrl && (
                  <a
                    href={profile.sheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4 text-emerald-700" />
                    {tr(lang, 'Google Sheet সরাসরি খুলুন', 'Open Google Sheet')}
                  </a>
                )}
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(todayEodWhatsapp)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center gap-1.5"
                >
                  <Send className="w-4 h-4" />
                  {tr(lang, '১-ক্লিক আজকের ফিল্ড রিপোর্ট বসকে পাঠান', 'Send Field EOD to Boss')}
                </a>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Thumb-Zone Bottom Navigation Bar */}
      <nav
        aria-label="Field Form Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-4 h-16">
          {[
            {
              key: 'intake' as const,
              icon: <Truck className="w-5 h-5" />,
              label: tr(lang, 'ভিজিট ফর্ম', 'Visit Form'),
            },
            {
              key: 'quote' as const,
              icon: <Calculator className="w-5 h-5" />,
              label: tr(lang, 'কোট ও ROI', 'Quote & ROI'),
            },
            {
              key: 'competitor' as const,
              icon: <Award className="w-5 h-5" />,
              label: tr(lang, 'কম্পিটিটর', 'Competitors'),
            },
            {
              key: 'tasks' as const,
              icon: <ListChecks className="w-5 h-5" />,
              label: tr(lang, 'ফলো-আপ ও QR', 'Tasks & QR'),
            },
          ].map((item) => {
            const active = fieldTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFieldTab(item.key)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
