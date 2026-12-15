import React, { useState } from 'react';
import {
  Calculator,
  Camera,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  GitCompare,
  MapPin,
  Mic,
  Plus,
  Smartphone,
  Square,
  Store,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { BRAND_MODELS, OFFICIAL_ACTIVITY_TYPES, PROFESSION_OPTIONS } from '../data/defaults';
import { uploadMediaFile } from '../lib/firebaseSync';
import { tr } from '../lib/i18n';
import { bdt } from '../lib/utils';
import { Customer, Lang, MediaItem, UserProfile, Vehicle, VisitProof } from '../types';
import { MapPinPicker } from './MapPinPicker';
import { MediaCaptureVault, MediaPreviewCard } from './MediaCaptureVault';

interface ProofsTabProps {
  uid: string | null;
  lang: Lang;
  proofs: VisitProof[];
  vehicles: Vehicle[];
  customers: Customer[];
  openTrigger?: number;
  onSaveProof: (p: VisitProof, isNew: boolean) => Promise<void>;
  onDeleteProof: (id: string) => Promise<void>;
  onAutoSaveCustomer: (c: Customer) => Promise<void>;
  onOpenMadam: () => void;
  onOpenMobileVisitMode?: () => void;
  onOpenGreetForCustomer: (c: { name: string; phone: string; email?: string; veh?: string }) => void;
  onToast: (msg: string) => void;
}

export const ProofsTab: React.FC<ProofsTabProps> = ({
  uid,
  lang,
  proofs,
  vehicles,
  customers,
  openTrigger,
  onSaveProof,
  onDeleteProof,
  onAutoSaveCustomer,
  onOpenMadam,
  onOpenMobileVisitMode,
  onOpenGreetForCustomer,
  onToast,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VisitProof | null>(null);
  const [visitFilter, setVisitFilter] = useState<'all' | 'Customer' | 'Official / Others'>('all');
  const [visitType, setVisitType] = useState<'Customer' | 'Official / Others'>('Customer');
  const [activityCategory, setActivityCategory] = useState<string>(OFFICIAL_ACTIVITY_TYPES[0]);
  const [recordId, setRecordId] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [comp, setComp] = useState('');
  const [veh, setVeh] = useState('');
  const [dt, setDt] = useState('');
  const [loc, setLoc] = useState('');
  const [shortLoc, setShortLoc] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [lat, setLat] = useState<number>(23.8295);
  const [lng, setLng] = useState<number>(90.4176);
  const [hasCoords, setHasCoords] = useState(false);
  const [notes, setNotes] = useState('');
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [autoCust, setAutoCust] = useState(true);
  const [aiProofBusy, setAiProofBusy] = useState(false);
  const [savingProof, setSavingProof] = useState(false);
  const [proofSearch, setProofSearch] = useState('');
  const [proofDate, setProofDate] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [recVoiceProof, setRecVoiceProof] = useState(false);
  const voiceProofRecRef = React.useRef<MediaRecorder | null>(null);

  const handleScanProofCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiProofBusy(true);
    try {
      const dataUrl = await new Promise<string>((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(String(reader.result || ''));
        reader.onerror = () => rej(new Error('File read error'));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.split(',')[1] || '';
      const resp = await fetch('/api/ai/scan-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType: file.type || 'image/jpeg' }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Card scan failed');
      if (data.name) setName(String(data.name));
      if (data.phone) setPhone(String(data.phone));
      if (data.loc) {
        setShortLoc(String(data.loc));
        setLoc(String(data.loc));
      }
      if (data.notes) setNotes((p) => [p, data.notes].filter(Boolean).join('\n'));
      onToast('ভিজিটিং কার্ড থেকে তথ্য অটো-ফিল হয়েছে!');
    } catch (err) {
      onToast(`Scan Error: ${err instanceof Error ? err.message : 'Failed'}`);
    } finally {
      e.target.value = '';
      setAiProofBusy(false);
    }
  };

  const handleVoiceProofForm = async () => {
    if (recVoiceProof && voiceProofRecRef.current) {
      voiceProofRecRef.current.stop();
      setRecVoiceProof(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        setAiProofBusy(true);
        try {
          const dataUrl = await new Promise<string>((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(String(r.result || ''));
            r.onerror = () => rej(new Error('Read error'));
            r.readAsDataURL(blob);
          });
          const resp = await fetch('/api/ai/voice-to-form', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: dataUrl.split(',')[1] || '', mimeType: 'audio/webm' }),
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Voice error');
          if (data.name) setName(String(data.name));
          if (data.phone) setPhone(String(data.phone));
          if (data.loc) {
            setShortLoc(String(data.loc));
            setLoc((prev) => prev || String(data.loc));
          }
          if (data.veh) setVeh(String(data.veh));
          if (data.notes || data.transcript) {
            setNotes((p) => [p, data.notes || data.transcript].filter(Boolean).join('\n'));
          }
          onToast('ভয়েস নোট থেকে ভিজিট তথ্য পূরণ হয়েছে!');
        } catch (err) {
          onToast(`Voice AI Error: ${err instanceof Error ? err.message : 'Failed'}`);
        } finally {
          setAiProofBusy(false);
        }
      };
      voiceProofRecRef.current = rec;
      rec.start();
      setRecVoiceProof(true);
    } catch {
      onToast('মাইক্রোফোন অনুমতি পাওয়া যায়নি।');
    }
  };

  const openModal = (pr?: VisitProof) => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    const id = pr?.id || `p_${Date.now()}`;
    setEditing(pr || null);
    setRecordId(id);
    setVisitType(pr?.visitType === 'Official / Others' ? 'Official / Others' : 'Customer');
    setActivityCategory(pr?.activityCategory || OFFICIAL_ACTIVITY_TYPES[0]);
    setName(pr?.name || '');
    setPhone(pr?.phone || '');
    setComp(pr?.comp || '');
    setVeh(pr?.veh || '');
    setDt(pr?.dt || d.toISOString().slice(0, 16));
    setLoc(pr?.loc || '');
    setShortLoc(pr?.shortLoc || '');
    setMapUrl(pr?.mapUrl || '');
    setLat(pr?.lat || 23.8295);
    setLng(pr?.lng || 90.4176);
    setHasCoords(Boolean(pr?.hasCoords));
    setNotes(pr?.notes || '');
    setMediaItems(pr?.mediaItems ? [...pr.mediaItems] : []);
    setAutoCust(!pr);
    setModalOpen(true);
  };

  React.useEffect(() => {
    if (openTrigger && openTrigger > 0) {
      openModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTrigger]);

  const handleSave = async () => {
    if (savingProof) return;
    if (!name.trim()) {
      onToast(
        visitType === 'Official / Others'
          ? 'কাজের জায়গা বা কার্যক্রমের নাম দিন'
          : 'কাস্টমারের নাম দিন'
      );
      return;
    }
    setSavingProof(true);
    try {
      const isNew = !editing;
      const finalDt = dt || new Date().toISOString().slice(0, 16);
      const obj: VisitProof = {
        id: recordId,
        visitType,
        activityCategory: visitType === 'Official / Others' ? activityCategory : '',
        name: name.trim(),
        phone: phone.trim(),
        comp: visitType === 'Official / Others' ? 'Official / Others' : comp.trim(),
        veh: veh.trim(),
        dt: finalDt,
        date: finalDt.slice(0, 10),
        loc: loc.trim(),
        shortLoc: shortLoc.trim() || loc.split('|')[0].trim(),
        mapUrl: mapUrl.trim(),
        lat,
        lng,
        hasCoords,
        notes: notes.trim(),
        mediaItems,
      };

      await onSaveProof(obj, isNew);

      if (
        visitType === 'Customer' &&
        isNew &&
        autoCust &&
        obj.phone &&
        !customers.some((c) => c.phone === obj.phone)
      ) {
        await onAutoSaveCustomer({
          id: `c_${Date.now()}`,
          name: obj.name,
          phone: obj.phone,
          email: '',
          comp: obj.comp,
          loc: obj.shortLoc.startsWith('http') ? '' : obj.shortLoc,
          veh: obj.veh,
          bud: '',
          status: 'Hot',
          fdate: obj.date,
          docs: [false, false, false, false, false, false],
          notes: obj.notes,
          timeline: [],
        });
      }

      setModalOpen(false);
      onToast(
        visitType === 'Official / Others'
          ? '✅ অফিসিয়াল / আদার্স ভিজিট প্রুফ সফলভাবে সেভ হয়েছে!'
          : '✅ ভিজিট প্রুফ সফলভাবে সেভ হয়েছে!'
      );
      if (visitType === 'Customer' && isNew && obj.phone) {
        onOpenGreetForCustomer({ name: obj.name, phone: obj.phone, veh: obj.veh });
      }
    } finally {
      setSavingProof(false);
    }
  };

  const filteredProofs = proofs.filter((p) => {
    const t = p.visitType === 'Official / Others' ? 'Official / Others' : 'Customer';
    const matchType = visitFilter === 'all' ? true : t === visitFilter;
    const q = proofSearch.trim().toLowerCase();
    const matchQuery =
      !q ||
      [p.name, p.phone, p.veh, p.shortLoc, p.loc, p.activityCategory, p.notes].some((val) =>
        (val || '').toLowerCase().includes(q)
      );
    const matchDate = !proofDate || (p.date || '').includes(proofDate);
    return matchType && matchQuery && matchDate;
  });
  const officialCount = proofs.filter((p) => p.visitType === 'Official / Others').length;
  const customerCount = proofs.length - officialCount;

  return (
    <div className="space-y-3">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap justify-between items-center gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {tr(
              lang,
              'ভিজিট প্রুফ ভল্ট (গ্যালারি ছবি, ভিডিও, অডিও, ভয়েস রেকর্ড ও স্মার্ট ম্যাপ পিন)',
              'Field Visit Proof Vault (Photos, Video, Audio, Voice Note & Map Pin)'
            )}
          </h3>
          <p className="text-[11px] text-slate-500">
            {tr(
              lang,
              'ফিল্ড ভিজিটের সমস্ত প্রমাণ, ছবি ও অডিও-ভিডিও সরাসরি Firebase ফোল্ডারে সংরক্ষিত থাকে।',
              'All field visit proofs, photos, audio & videos sync automatically to Firebase folders.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onOpenMobileVisitMode && (
            <button
              type="button"
              onClick={onOpenMobileVisitMode}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-white"
            >
              <Smartphone className="w-3.5 h-3.5 text-emerald-300" /> {tr(lang, 'মোবাইল ফর্ম', 'Mobile Visit Form')}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMadam}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
          >
            <UserCheck className="w-3.5 h-3.5" /> {tr(lang, 'ম্যাডাম শোকেস', 'Madam Showcase')}
          </button>
          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white"
          >
            <Plus className="w-3.5 h-3.5" /> {tr(lang, 'নতুন প্রুফ', 'New Proof')}
          </button>
        </div>
      </div>

      {/* Filter Pills + Search & Date Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap gap-2">
          {[
            { k: 'all' as const, label: tr(lang, `সব ভিজিট (${proofs.length})`, `All Visits (${proofs.length})`) },
            { k: 'Customer' as const, label: tr(lang, `কাস্টমার ভিজিট (${customerCount})`, `Customer Visits (${customerCount})`) },
            { k: 'Official / Others' as const, label: tr(lang, `অফিসিয়াল / প্ল্যান্ট / আদার্স (${officialCount})`, `Official / Plant / Others (${officialCount})`) },
          ].map((f) => (
            <button
              key={f.k}
              type="button"
              onClick={() => setVisitFilter(f.k)}
              className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors ${
                visitFilter === f.k
                  ? 'bg-[#0b1f3b] text-white border-[#0b1f3b]'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <input
            value={proofSearch}
            onChange={(e) => setProofSearch(e.target.value)}
            placeholder={tr(lang, 'নাম / এলাকা / গাড়ি খুঁজুন...', 'Search name / area...')}
            className="w-44 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <input
            type="date"
            value={proofDate}
            onChange={(e) => setProofDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          {(proofSearch || proofDate) && (
            <button
              type="button"
              onClick={() => {
                setProofSearch('');
                setProofDate('');
              }}
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {filteredProofs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
          {tr(lang, 'কোনো ভিজিট প্রুফ নেই। "+ নতুন প্রুফ" চাপুন।', 'No visit proofs in this category. Click "+ New Proof" or use the Mobile Visit Form.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredProofs.map((p) => {
            const gHref = p.hasCoords && p.lat && p.lng
              ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`
              : p.mapUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.loc || p.shortLoc)}`;
            const isOfficial = p.visitType === 'Official / Others';
            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col gap-2"
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          isOfficial
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {isOfficial ? (p.activityCategory || 'Official / Others') : 'Customer Visit'}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      {p.name} {p.phone ? `(${p.phone})` : ''}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {p.comp || '—'} {p.veh ? `· ${p.veh}` : ''}
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openModal(p)}
                      className="p-1.5 rounded border border-slate-200 dark:border-slate-700"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    {confirmDeleteId === p.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProof(p.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1 rounded border text-[10px]"
                        >
                          না
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        className="p-1.5 rounded bg-rose-600 text-white"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-[11px] text-slate-500 tabular-nums">
                  {p.dt.replace('T', ' ')}
                </div>

                {(p.loc || p.hasCoords) && (
                  <div className="flex items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-slate-800/50 px-2.5 py-1.5 rounded-lg">
                    <span className="truncate flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      {p.shortLoc || p.loc}
                    </span>
                    <a
                      href={gHref}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-700 dark:text-blue-400 font-semibold inline-flex items-center gap-0.5 shrink-0"
                    >
                      ম্যাপ <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}

                {p.mediaItems && p.mediaItems.length > 0 && (
                  <div className="space-y-1.5">
                    {p.mediaItems.map((m) => (
                      <MediaPreviewCard key={m.id} item={m} compact />
                    ))}
                  </div>
                )}

                {p.notes && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {p.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Proof Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-3.5">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-base">
                {editing ? 'ভিজিট প্রুফ আপডেট' : 'নতুন ভিজিট প্রুফ ও কাস্টমার তথ্য'}
              </h3>
              <div className="flex items-center gap-1.5">
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold cursor-pointer">
                  <Camera className="w-3.5 h-3.5" /> {aiProofBusy ? 'স্ক্যান হচ্ছে...' : 'কার্ড স্ক্যান (AI)'}
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleScanProofCard} />
                </label>
                <button
                  type="button"
                  onClick={handleVoiceProofForm}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-white text-[11px] font-bold ${
                    recVoiceProof ? 'bg-rose-600' : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {recVoiceProof ? <Square className="w-3 h-3" /> : <Mic className="w-3.5 h-3.5" />}
                  {recVoiceProof ? 'থামুন' : 'ভয়েস-টু-ফর্ম'}
                </button>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Visit Type Switcher: Customer vs Official / Assembly Plant / Others */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setVisitType('Customer')}
                className={`py-2 px-3 rounded-xl font-bold border transition-colors ${
                  visitType === 'Customer'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                কাস্টমার ভিজিট (Customer)
              </button>
              <button
                type="button"
                onClick={() => setVisitType('Official / Others')}
                className={`py-2 px-3 rounded-xl font-bold border transition-colors ${
                  visitType === 'Official / Others'
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                অফিসিয়াল / অ্যাসেম্বলি প্ল্যান্ট / আদার্স
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {visitType === 'Official / Others' && (
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-amber-700 dark:text-amber-400 mb-1">
                    কাজের ধরন / ক্যাটাগরি *
                  </label>
                  <select
                    value={activityCategory}
                    onChange={(e) => setActivityCategory(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-slate-950 font-semibold"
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
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {visitType === 'Official / Others'
                    ? 'জায়গা / কাজের শিরোনাম * (যেমন: উত্তরা প্ল্যান্ট)'
                    : 'নাম *'}
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    visitType === 'Official / Others'
                      ? 'উদাহরণ: অ্যাসেম্বলি প্ল্যান্ট / BRTA / ওয়ার্কশপ'
                      : 'কাস্টমারের নাম'
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {visitType === 'Official / Others' ? 'যোগাযোগ নম্বর (ঐচ্ছিক)' : 'মোবাইল'}
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {visitType === 'Customer' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">পেশা</label>
                  <select
                    value={comp}
                    onChange={(e) => setComp(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">-- বাছাই --</option>
                    {PROFESSION_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value="অন্যান্য">অন্যান্য</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {visitType === 'Official / Others' ? 'সংশ্লিষ্ট গাড়ি (ঐচ্ছিক)' : 'গাড়ি'}
                </label>
                <select
                  value={veh}
                  onChange={(e) => setVeh(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">
                    {visitType === 'Official / Others' ? '-- প্রযোজ্য নয় --' : '-- গাড়ির মডেল --'}
                  </option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={`${v.name} ${v.model}`}>
                      {v.name} {v.model}
                    </option>
                  ))}
                </select>
              </div>
              <div className={visitType === 'Official / Others' ? '' : 'sm:col-span-2'}>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">ভিজিটের সময়</label>
                <input
                  type="datetime-local"
                  value={dt}
                  onChange={(e) => setDt(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <MapPinPicker
              lat={lat}
              lng={lng}
              loc={loc}
              mapUrl={mapUrl}
              hasCoords={hasCoords}
              lang={lang}
              onChange={(next) => {
                setLat(next.lat);
                setLng(next.lng);
                setLoc(next.loc);
                setShortLoc(next.shortLoc);
                setMapUrl(next.mapUrl);
                setHasCoords(next.hasCoords);
              }}
            />

            <MediaCaptureVault
              uid={uid}
              recordId={recordId}
              items={mediaItems}
              defaultWatermark
              watermarkLines={[
                name || 'OPUS Field Proof',
                shortLoc || loc || 'Bangladesh',
                (dt || new Date().toISOString().slice(0, 16)).replace('T', ' '),
              ]}
              onChange={setMediaItems}
            />

            <div className="text-xs space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">আলোচনা ও নোট</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {!editing && visitType === 'Customer' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCust}
                    onChange={(e) => setAutoCust(e.target.checked)}
                  />
                  অটো কাস্টমার লিস্টে সেভ করুন
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={savingProof}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white"
              >
                {savingProof ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface VehiclesTabProps {
  uid: string | null;
  profile: UserProfile;
  vehicles: Vehicle[];
  onSaveVehicle: (v: Vehicle, isNew: boolean) => Promise<void>;
  onDeleteVehicle: (id: string) => Promise<void>;
  onGoToEmi: (vehId: string) => void;
  onOpenShowroom?: () => void;
  onToast: (msg: string) => void;
}

export const VehiclesTab: React.FC<VehiclesTabProps> = ({
  uid,
  profile,
  vehicles,
  onSaveVehicle,
  onDeleteVehicle,
  onGoToEmi,
  onOpenShowroom,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [brochureVeh, setBrochureVeh] = useState<Vehicle | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [cmpA, setCmpA] = useState(vehicles[0]?.id || '');
  const [cmpB, setCmpB] = useState(vehicles[1]?.id || vehicles[0]?.id || '');

  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [vId, setVId] = useState('');
  const [brand, setBrand] = useState('FAW');
  const [model, setModel] = useState('Tiger VR 28');
  const [cat, setCat] = useState('ট্রাক');
  const [cashPrice, setCashPrice] = useState(2650000);
  const [askPrice, setAskPrice] = useState(2750000);
  const [instPrice, setInstPrice] = useState(2750000);
  const [disc, setDisc] = useState(100000);
  const [comm, setComm] = useState(50000);
  const [img, setImg] = useState('');
  const [galleryImgs, setGalleryImgs] = useState<string[]>([]);
  const [brochImg, setBrochImg] = useState('');
  const [url, setUrl] = useState('');
  const [specs, setSpecs] = useState('');
  const [engine, setEngine] = useState('');
  const [power, setPower] = useState('');
  const [dim, setDim] = useState('');
  const [warranty, setWarranty] = useState('');
  const [showInShowroom, setShowInShowroom] = useState(true);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [confirmDeleteVehId, setConfirmDeleteVehId] = useState<string | null>(null);

  const showroomShareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin.replace('://ais-dev-', '://ais-pre-')}/?mode=showroom${
          uid ? `&owner=${encodeURIComponent(uid)}` : ''
        }#showroom`
      : '/?mode=showroom#showroom';

  const openModal = (v?: Vehicle) => {
    const id = v?.id || `v_${Date.now()}`;
    setEditing(v || null);
    setVId(id);
    setBrand(v?.name || 'FAW');
    setModel(v?.model || BRAND_MODELS.FAW[0]);
    setCat(v?.cat || 'ট্রাক');
    setCashPrice(v?.cashPrice || 0);
    setAskPrice(v?.askPrice || 0);
    setInstPrice(v?.instPrice || 0);
    setDisc(v?.disc || 0);
    setComm(v?.comm || 0);
    setImg(v?.img || '');
    setGalleryImgs(Array.isArray(v?.galleryImgs) ? v.galleryImgs : []);
    setBrochImg(v?.brochImg || '');
    setUrl(v?.url || '');
    setSpecs(v?.specs || '');
    setEngine(v?.engine || '');
    setPower(v?.power || '');
    setDim(v?.dim || '');
    setWarranty(v?.warranty || '');
    setShowInShowroom(v?.showInShowroom !== false);
    setModalOpen(true);
  };

  const handleUploadImage = async (file: File | undefined, target: 'img' | 'broch' | 'gallery') => {
    if (!file) return;
    setUploadingImg(true);
    try {
      const res = await uploadMediaFile(uid, 'vehicles', vId, file, file.name, 'image');
      if (target === 'img') setImg(res.url);
      else if (target === 'broch') setBrochImg(res.url);
      else setGalleryImgs((prev) => [...prev, res.url].slice(0, 3));
      onToast('গাড়ির আসল ছবি আপলোড সম্পন্ন!');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSave = async () => {
    if (!brand.trim() || !model.trim() || cashPrice <= 0) {
      onToast('ব্র্যান্ড, মডেল ও ক্যাশ দাম দিন');
      return;
    }
    const obj: Vehicle = {
      ...(editing || {}),
      id: vId,
      name: brand.trim(),
      model: model.trim(),
      cat,
      cashPrice,
      askPrice: askPrice || cashPrice,
      instPrice: instPrice || cashPrice,
      disc,
      comm,
      img,
      galleryImgs,
      brochImg,
      url: url.trim(),
      specs: specs.trim(),
      engine: engine.trim(),
      power: power.trim(),
      dim: dim.trim(),
      warranty: warranty.trim(),
      showInShowroom,
    };
    await onSaveVehicle(obj, !editing);
    setModalOpen(false);
    onToast('গাড়ি সেভ ও অনলাইন শোরুমে আপডেট হয়েছে!');
  };

  const filtered = vehicles.filter(
    (v) => !search || `${v.name} ${v.model} ${v.cat}`.toLowerCase().includes(search.toLowerCase())
  );

  const vehA = vehicles.find((v) => v.id === cmpA) || vehicles[0];
  const vehB = vehicles.find((v) => v.id === cmpB) || vehicles[1] || vehicles[0];
  const calc36Emi = (v: Vehicle) => {
    const l = (v.instPrice || v.cashPrice) * 0.8;
    return bdt((l + l * 0.12 * 3) / 36);
  };

  return (
    <div className="space-y-3">
      {/* Admin Showroom Manager Top Bar */}
      <div className="bg-[#0b1f3b] text-white rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold flex items-center gap-1.5 text-emerald-300">
            <Store className="w-4 h-4" /> AI অনলাইন শোরুম — অ্যাডমিন কন্ট্রোল (গাড়ির আসল ছবি, তথ্য ও দাম এডিট)
          </div>
          <p className="text-[11px] text-slate-300">
            এখান থেকে প্রতিটি গাড়ির আসল ছবি, গ্যালারি, দাম ও স্পেসিফিকেশন এডিট করলে সরাসরি কাস্টমার শোরুম লিংকে আপডেট হবে। কাস্টমার শুধু দেখতে ও পড়তে পারবে।
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(showroomShareUrl);
              onToast('কাস্টমার AI শোরুম লিংক কপি হয়েছে!');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold"
          >
            <Copy className="w-3.5 h-3.5" /> কাস্টমার লিংক কপি
          </button>
          {onOpenShowroom && (
            <button
              type="button"
              onClick={onOpenShowroom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 font-bold"
            >
              <Eye className="w-3.5 h-3.5" /> শোরুম প্রিভিউ দেখুন
            </button>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap justify-between items-center gap-2">
        <div className="flex flex-wrap gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="গাড়ি বা ব্র্যান্ড খুঁজুন..."
            className="w-52 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button
            type="button"
            onClick={() => {
              setCmpA(vehicles[0]?.id || '');
              setCmpB(vehicles[1]?.id || vehicles[0]?.id || '');
              setCompareOpen(true);
            }}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
          >
            <GitCompare className="w-3.5 h-3.5" /> ২টি গাড়ি তুলনা
          </button>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white"
        >
          <Plus className="w-3.5 h-3.5" /> নতুন গাড়ি যোগ
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((v) => (
          <div
            key={v.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
          >
            <div className="h-40 bg-slate-900 flex items-center justify-center relative text-white overflow-hidden">
              {v.img ? (
                <img
                  src={v.img}
                  alt={`${v.name} ${v.model}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center px-3">
                  <div className="text-xs uppercase tracking-wider opacity-80">{v.cat}</div>
                  <div className="text-lg font-extrabold">{v.name} {v.model}</div>
                  <div className="text-[10px] text-amber-300 mt-1">আসল ছবি আপলোড করুন</div>
                </div>
              )}
              <span className="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-bold bg-white/95 text-slate-900 rounded">
                {v.cat}
              </span>
              {v.showInShowroom === false && (
                <span className="absolute top-2 right-2 px-2 py-0.5 text-[10px] font-bold bg-rose-600 text-white rounded inline-flex items-center gap-1">
                  <EyeOff className="w-3 h-3" /> শোরুমে লুকানো
                </span>
              )}
            </div>
            <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2">
              <div>
                <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                  {v.name} — {v.model}
                </div>
                <div className="text-base font-extrabold text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                  ক্যাশ: {bdt(v.cashPrice)}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  কিস্তি: {bdt(v.instPrice)} {v.comm > 0 ? `· কমিশন: ${bdt(v.comm)}` : ''}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">{v.specs}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-2">
                <button
                  type="button"
                  onClick={() => onGoToEmi(v.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
                >
                  <Calculator className="w-3.5 h-3.5" /> EMI / Quote
                </button>
                <button
                  type="button"
                  onClick={() => setBrochureVeh(v)}
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5" /> ব্রোশিউর
                </button>
                <button
                  type="button"
                  onClick={() => openModal(v)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                {confirmDeleteVehId === v.id ? (
                  <span className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteVehicle(v.id);
                        setConfirmDeleteVehId(null);
                      }}
                      className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold"
                    >
                      মুছুন
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteVehId(null)}
                      className="px-1.5 py-1 rounded-lg border text-[10px]"
                    >
                      না
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteVehId(v.id)}
                    className="p-1.5 rounded-lg bg-rose-600 text-white"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add/Edit Vehicle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-3">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-base">{editing ? 'গাড়ি এডিট' : 'নতুন গাড়ি যোগ'}</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ব্র্যান্ড *</label>
                <input
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">মডেল *</label>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ক্যাটাগরি</label>
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="পিকআপ">পিকআপ</option>
                  <option value="ট্রাক">ট্রাক</option>
                  <option value="প্যাসেঞ্জার ভেহিকল">প্যাসেঞ্জার ভেহিকল</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ক্যাশ দাম (৳) *</label>
                <input
                  type="number"
                  value={cashPrice}
                  onChange={(e) => setCashPrice(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">চাওয়া দাম (৳)</label>
                <input
                  type="number"
                  value={askPrice}
                  onChange={(e) => setAskPrice(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">কিস্তি দাম (৳)</label>
                <input
                  type="number"
                  value={instPrice}
                  onChange={(e) => setInstPrice(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ডিসকাউন্ট (৳)</label>
                <input
                  type="number"
                  value={disc}
                  onChange={(e) => setDisc(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ব্রোকার কমিশন (৳)</label>
                <input
                  type="number"
                  value={comm}
                  onChange={(e) => setComm(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                <span className="font-semibold text-emerald-900 dark:text-emerald-300">
                  কাস্টমার AI অনলাইন শোরুমে এই গাড়ি দেখান
                </span>
                <label className="inline-flex items-center gap-2 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={showInShowroom}
                    onChange={(e) => setShowInShowroom(e.target.checked)}
                  />
                  {showInShowroom ? 'দৃশ্যমান (Public)' : 'লুকানো (Hidden)'}
                </label>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  গাড়ির আসল মূল ছবি (Showroom Cover)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadImage(e.target.files?.[0], 'img')}
                  className="w-full text-[11px]"
                />
                {img && (
                  <div className="mt-1.5 relative inline-block">
                    <img src={img} alt="Cover" className="h-16 rounded border border-slate-200 object-cover" />
                    <button
                      type="button"
                      onClick={() => setImg('')}
                      className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white rounded-full p-0.5"
                      title="মুছুন"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  ব্রোশিউর ছবি (আসল স্পেক শিট)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadImage(e.target.files?.[0], 'broch')}
                  className="w-full text-[11px]"
                />
                {brochImg && (
                  <div className="mt-1.5 relative inline-block">
                    <img src={brochImg} alt="Brochure" className="h-16 rounded border border-slate-200 object-cover" />
                    <button
                      type="button"
                      onClick={() => setBrochImg('')}
                      className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white rounded-full p-0.5"
                      title="মুছুন"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
              <div className="sm:col-span-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    অতিরিক্ত আসল ছবি গ্যালারি (সর্বোচ্চ ৩টি — ইন্টেরিয়র / কার্গো বডি)
                  </span>
                  {galleryImgs.length < 3 && (
                    <label className="text-[11px] px-2.5 py-1 rounded bg-[#0b1f3b] text-white font-semibold cursor-pointer">
                      + ছবি যোগ
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadImage(e.target.files?.[0], 'gallery')}
                      />
                    </label>
                  )}
                </div>
                {galleryImgs.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {galleryImgs.map((g, gi) => (
                      <div key={gi} className="relative">
                        <img src={g} alt={`Gallery ${gi + 1}`} className="h-16 w-24 object-cover rounded border border-slate-200" />
                        <button
                          type="button"
                          onClick={() => setGalleryImgs((p) => p.filter((_, i) => i !== gi))}
                          className="absolute -top-1.5 -right-1.5 bg-rose-600 text-white rounded-full p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Engine</label>
                <input
                  value={engine}
                  onChange={(e) => setEngine(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Power</label>
                <input
                  value={power}
                  onChange={(e) => setPower(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Dimensions / Capacity</label>
                <input
                  value={dim}
                  onChange={(e) => setDim(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Warranty</label>
                <input
                  value={warranty}
                  onChange={(e) => setWarranty(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">Drive Link / URL</label>
                <input
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">স্পেসিফিকেশন (কাস্টমার শোরুমে দেখাবে)</label>
                <textarea
                  rows={2}
                  value={specs}
                  onChange={(e) => setSpecs(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={uploadingImg}
                onClick={handleSave}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                {uploadingImg ? 'আপলোড হচ্ছে...' : 'সেভ করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Brochure Modal */}
      {brochureVeh && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-3">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm">
                FAW CHANGAN ব্রোশিউর — {brochureVeh.name} {brochureVeh.model}
              </h3>
              <button
                type="button"
                onClick={() => setBrochureVeh(null)}
                className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="report-paper">
              <div className="report-paper-hd">
                <div>
                  <h3 className="font-bold text-base text-emerald-800">FAW CHANGAN — Technical Specification</h3>
                  <small>
                    {brochureVeh.name} {brochureVeh.model} ({brochureVeh.cat})
                  </small>
                </div>
                <div className="font-extrabold text-rose-600 text-base tabular-nums">
                  {bdt(brochureVeh.cashPrice)}
                </div>
              </div>
              {brochureVeh.img && (
                <img
                  src={brochureVeh.img}
                  alt={brochureVeh.model}
                  referrerPolicy="no-referrer"
                  className="max-h-48 rounded-lg mb-3"
                />
              )}
              {brochureVeh.brochureTable && brochureVeh.brochureTable.length > 0 ? (
                <table className="opus-tbl">
                  <tbody>
                    {brochureVeh.brochureTable.map((r, i) => (
                      <tr key={i}>
                        <th style={{ width: '36%' }}>{r.label}</th>
                        <td>{r.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-xs my-2">{brochureVeh.specs}</p>
              )}
              {brochureVeh.brochImg && (
                <img
                  src={brochureVeh.brochImg}
                  alt="Brochure"
                  referrerPolicy="no-referrer"
                  className="w-full rounded-lg border border-slate-200 mt-3"
                />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {(() => {
                const txt = `*FAW CHANGAN — ${brochureVeh.name} ${brochureVeh.model}*\nCash Price: ${bdt(
                  brochureVeh.cashPrice
                )}\n${brochureVeh.specs}\nContact: ${profile.name} (${profile.phone})`;
                return (
                  <>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(txt)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white"
                    >
                      WhatsApp শেয়ার
                    </a>
                    <a
                      href={`mailto:?subject=${encodeURIComponent(
                        `Brochure: ${brochureVeh.name} ${brochureVeh.model}`
                      )}&body=${encodeURIComponent(txt)}`}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-800 text-white"
                    >
                      Email শেয়ার
                    </a>
                    {brochureVeh.url && (
                      <a
                        href={brochureVeh.url}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
                      >
                        Drive Link
                      </a>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Compare Modal */}
      {compareOpen && vehA && vehB && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-3">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm">২টি গাড়ির তুলনা</h3>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">গাড়ি ১</label>
                <select
                  value={cmpA}
                  onChange={(e) => setCmpA(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.model}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">গাড়ি ২</label>
                <select
                  value={cmpB}
                  onChange={(e) => setCmpB(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.model}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                  <th className="p-2 text-left">বিষয়</th>
                  <th className="p-2 text-left">
                    {vehA.name} {vehA.model}
                  </th>
                  <th className="p-2 text-left">
                    {vehB.name} {vehB.model}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <td className="p-2 font-semibold">ক্যাশ দাম</td>
                  <td className="p-2 font-bold tabular-nums">{bdt(vehA.cashPrice)}</td>
                  <td className="p-2 font-bold tabular-nums">{bdt(vehB.cashPrice)}</td>
                </tr>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <td className="p-2 font-semibold">কিস্তি দাম</td>
                  <td className="p-2 tabular-nums">{bdt(vehA.instPrice)}</td>
                  <td className="p-2 tabular-nums">{bdt(vehB.instPrice)}</td>
                </tr>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <td className="p-2 font-semibold">২০% DP + ১২% (৩৬ মাস)</td>
                  <td className="p-2 font-bold text-emerald-700 tabular-nums">{calc36Emi(vehA)}/মাস</td>
                  <td className="p-2 font-bold text-emerald-700 tabular-nums">{calc36Emi(vehB)}/মাস</td>
                </tr>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <td className="p-2 font-semibold">ক্যাটাগরি</td>
                  <td className="p-2">{vehA.cat}</td>
                  <td className="p-2">{vehB.cat}</td>
                </tr>
                <tr>
                  <td className="p-2 font-semibold">স্পেসিফিকেশন</td>
                  <td className="p-2">{vehA.specs}</td>
                  <td className="p-2">{vehB.specs}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
