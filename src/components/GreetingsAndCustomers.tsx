import React, { useMemo, useState } from 'react';
import {
  Camera,
  ClipboardList,
  Contact,
  Edit3,
  FileSpreadsheet,
  FileText,
  Mail,
  MessageCircle,
  Mic,
  Phone,
  Plus,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { DOC_NAMES, PROFESSION_OPTIONS } from '../data/defaults';
import {
  downloadVCard,
  exportCustomersCsv,
  exportCustomersExcel,
  leadScore,
  parseCSVLine,
  waDigits,
} from '../lib/utils';
import { Customer, CustomerStatus, DealStage, UserProfile, Vehicle, VisitProof } from '../types';

interface SmartGreetingTabProps {
  profile: UserProfile;
  customers: Customer[];
  initialCustomMsg?: string;
  onSaveCustomer: (c: Customer, isNew: boolean) => Promise<void>;
  onOpenNewCustomer: () => void;
  onToast: (msg: string) => void;
}

export const SmartGreetingTab: React.FC<SmartGreetingTabProps> = ({
  profile,
  customers,
  initialCustomMsg,
  onSaveCustomer,
  onOpenNewCustomer,
  onToast,
}) => {
  const [areaFilter, setAreaFilter] = useState('');
  const [profFilter, setProfFilter] = useState('');
  const [tplKey, setTplKey] = useState<'greet' | 'offer' | 'emi' | 'winback'>('greet');

  const buildMsg = (type: string) => {
    if (type === 'offer') {
      return `আসসালামু আলাইকুম {name}, আমি ${profile.company} থেকে ${profile.name} বলছিলাম। আমাদের FAW ও Changan গাড়িতে চলছে ১,০০,০০০ টাকা পর্যন্ত ক্যাশ ডিসকাউন্ট এবং ১৮-২৪ মাস ০% সুদে বা ২০% ডাউন পেমেন্টে সহজ কিস্তি! জানতে হোয়াটসঅ্যাপে (${profile.phone}) নক দিন।`;
    }
    if (type === 'emi') {
      return `আসসালামু আলাইকুম {name}, আমি ${profile.name} (${profile.company})। আপনার পছন্দের {model} গাড়িটি ২০% ডাউন পেমেন্ট ও ১২% সহজ কিস্তিতে অথবা ০% হাইব্রিড কিস্তিতে নিতে পারবেন। বিস্তারিত জানতে নক দিন: ${profile.phone}`;
    }
    if (type === 'winback') {
      return `আসসালামু আলাইকুম {name}, আমাদের FAW ও Changan-এ এখন বিশেষ ডিসকাউন্ট অফার চলছে। আপনার {model} গাড়ির প্রয়োজন হলে জানালে সেরা দাম দিয়ে সহযোগিতা করবো। — ${profile.name} (${profile.phone})`;
    }
    return `আসসালামু আলাইকুম {name}, আমি ${profile.company} থেকে ${profile.name} বলছিলাম। আজ আপনার সাথে আমাদের {model} গাড়ি নিয়ে কথা হয়েছিল। আমি গাড়ির স্পেসিফিকেশন ও অফিশিয়াল কোটেশন আপনার হোয়াটসঅ্যাপে পাঠিয়ে দিতে চাই। অনুগ্রহ করে এই নম্বরে (${profile.phone}) নক দিন। ধন্যবাদ!`;
  };

  const [msgText, setMsgText] = useState(initialCustomMsg || buildMsg('greet'));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [queueRunning, setQueueRunning] = useState(false);
  const [queueIdx, setQueueIdx] = useState(0);

  React.useEffect(() => {
    if (initialCustomMsg) setMsgText(initialCustomMsg);
  }, [initialCustomMsg]);

  const filtered = useMemo(() => {
    const q = areaFilter.toLowerCase().trim();
    return customers.filter(
      (c) =>
        (!q || (c.loc || '').toLowerCase().includes(q) || c.name.toLowerCase().includes(q)) &&
        (!profFilter || c.comp === profFilter)
    );
  }, [customers, areaFilter, profFilter]);

  const allSelected = filtered.length > 0 && filtered.every((c) => selectedIds.includes(c.id));

  const toggleAll = (checked: boolean) => {
    if (checked) {
      const merged = new Set([...selectedIds, ...filtered.map((c) => c.id)]);
      setSelectedIds(Array.from(merged));
    } else {
      const fIds = new Set(filtered.map((c) => c.id));
      setSelectedIds(selectedIds.filter((id) => !fIds.has(id)));
    }
  };

  const detectChannel = (c: Customer) => {
    if (c.comp === 'কর্পোরেট' && c.email) return 'mail';
    if (c.noWa) return 'sms';
    return 'wa';
  };

  const formatForCustomer = (c: Customer) =>
    msgText.replace(/\{name\}/g, c.name || 'স্যার').replace(/\{model\}/g, c.veh || 'FAW / Changan গাড়ি');

  const queueCustomers = useMemo(
    () => customers.filter((c) => selectedIds.includes(c.id)),
    [customers, selectedIds]
  );

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const txt = String(ev.target?.result || '');
      let added = 0;
      const toAdd: Customer[] = [];
      if (txt.includes('<table') || txt.includes('<tr')) {
        const doc = new DOMParser().parseFromString(txt, 'text/html');
        Array.from(doc.querySelectorAll('tr'))
          .slice(1)
          .forEach((tr) => {
            const cells = Array.from(tr.querySelectorAll('td')).map((td) => td.textContent?.trim() || '');
            if (cells.length >= 2) {
              const hasSL = !Number.isNaN(Number(cells[0])) && cells.length >= 5;
              const name = hasSL ? cells[1] : cells[0];
              const phone = hasSL ? cells[2] : cells[1];
              const email = hasSL ? cells[3] || '' : '';
              const comp = hasSL ? cells[4] || '' : cells[2] || '';
              const loc = hasSL ? cells[5] || '' : cells[3] || '';
              const veh = hasSL ? cells[6] || '' : cells[4] || '';
              if (name && phone && !customers.some((c) => c.phone === phone)) {
                toAdd.push({
                  id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  name,
                  phone,
                  email,
                  comp,
                  loc,
                  veh,
                  bud: '',
                  status: 'New',
                  fdate: new Date().toISOString().slice(0, 10),
                  docs: [false, false, false, false, false, false],
                  notes: '',
                  timeline: [],
                });
              }
            }
          });
      } else {
        txt
          .split(/\r?\n/)
          .filter(Boolean)
          .slice(1)
          .forEach((ln) => {
            const cols = parseCSVLine(ln);
            if (cols.length >= 2 && cols[0] && cols[1] && !customers.some((c) => c.phone === cols[1])) {
              toAdd.push({
                id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: cols[0],
                phone: cols[1],
                email: cols[2] || '',
                comp: cols[3] || '',
                loc: cols[4] || '',
                veh: cols[5] || '',
                bud: '',
                status: 'New',
                fdate: new Date().toISOString().slice(0, 10),
                docs: [false, false, false, false, false, false],
                notes: cols[6] || '',
                timeline: [],
              });
            }
          });
      }
      for (const item of toAdd) {
        await onSaveCustomer(item, true);
        added++;
      }
      e.target.value = '';
      onToast(added ? `${added} জন কাস্টমার লোড হয়েছে!` : 'নতুন কোনো কাস্টমার পাওয়া যায়নি।');
    };
    reader.readAsText(file);
  };

  const currentQ = queueCustomers[queueIdx];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-emerald-800 dark:text-emerald-400">
            ১-বাই-১ স্মার্ট শুভেচ্ছা ও অফার সেন্ডার
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            কাস্টমার লিস্ট বা CSV/Excel থেকে সিলেক্ট করে একজনের পর একজনকে WhatsApp / SMS / Email পাঠান।
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> CSV/Excel লোড
            <input type="file" accept=".csv,.xls" className="hidden" onChange={handleImportFile} />
          </label>
          <button
            type="button"
            onClick={onOpenNewCustomer}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white"
          >
            <Plus className="w-3.5 h-3.5" /> কাস্টমার
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">এলাকা ফিল্টার (খালি = সবাই)</label>
          <input
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            placeholder="যেমন: তেজগাঁও / সাভার"
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">পেশা ফিল্টার</label>
          <select
            value={profFilter}
            onChange={(e) => setProfFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">সব পেশা</option>
            {PROFESSION_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">বার্তা টেমপ্লেট</label>
          <select
            value={tplKey}
            onChange={(e) => {
              const v = e.target.value as 'greet' | 'offer' | 'emi' | 'winback';
              setTplKey(v);
              setMsgText(buildMsg(v));
            }}
            className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="greet">সাক্ষাৎকার পরবর্তী শুভেচ্ছা ও পিডিএফ/হোয়াটসঅ্যাপ অনুরোধ</option>
            <option value="offer">১ লক্ষ টাকা ডিসকাউন্ট ও ০% সুদে অফার</option>
            <option value="emi">২০% ডাউন পেমেন্ট ও ১২% কিস্তি ফলোআপ</option>
            <option value="winback">পুরনো/লস্ট কাস্টমার রিকভারি অফার</option>
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            বার্তা প্রিভিউ ({`{name}`} ও {`{model}`} অটো বসবে)
          </label>
          <textarea
            rows={3}
            value={msgText}
            onChange={(e) => setMsgText(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={allSelected} onChange={(e) => toggleAll(e.target.checked)} />
          সবাইকে সিলেক্ট করুন (Select All)
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              if (!queueCustomers.length) {
                onToast('আগে অন্তত একজন কাস্টমার সিলেক্ট করুন।');
                return;
              }
              setQueueIdx(0);
              setQueueRunning(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Send className="w-3.5 h-3.5" /> ১-বাই-১ স্মার্ট সেন্ডার ({selectedIds.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (!queueCustomers.length) return onToast('কাস্টমার সিলেক্ট করুন');
              const nums = queueCustomers.map((c) => c.phone).join(',');
              const body = msgText.replace(/\{name\}/g, 'স্যার').replace(/\{model\}/g, 'FAW / Changan');
              window.location.href = `sms:${nums}?body=${encodeURIComponent(body)}`;
            }}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-800 text-white"
          >
            Bulk SMS
          </button>
          <button
            type="button"
            onClick={() => {
              const withEmail = queueCustomers.filter((c) => c.email);
              if (!withEmail.length) return onToast('ইমেইলসহ কাস্টমার সিলেক্ট নেই');
              const bcc = withEmail.map((c) => c.email).join(',');
              const body = msgText.replace(/\{name\}/g, 'Sir/Madam').replace(/\{model\}/g, 'FAW / Changan');
              window.location.href = `mailto:?bcc=${encodeURIComponent(bcc)}&subject=${encodeURIComponent(
                `Offer — ${profile.company}`
              )}&body=${encodeURIComponent(body)}`;
            }}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white"
          >
            Bulk Email
          </button>
        </div>
      </div>

      {/* Sequential Queue Runner */}
      {queueRunning && currentQ && (
        <div className="p-4 rounded-xl border-2 border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2.5">
          <div className="flex justify-between items-center gap-2">
            <div className="text-sm font-bold">
              স্মার্ট সেন্ডার ({queueIdx + 1}/{queueCustomers.length}): {currentQ.name} ({currentQ.phone})
            </div>
            <button
              type="button"
              onClick={() => setQueueRunning(false)}
              className="text-xs px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
            >
              বন্ধ
            </button>
          </div>
          <div className="text-xs bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
            {formatForCustomer(currentQ)}
          </div>
          <div className="flex flex-wrap gap-2">
            {(() => {
              const ch = detectChannel(currentQ);
              const txt = formatForCustomer(currentQ);
              const waHref = `https://wa.me/${waDigits(currentQ.phone)}?text=${encodeURIComponent(txt)}`;
              const smsHref = `sms:${currentQ.phone}?body=${encodeURIComponent(txt)}`;
              const mailHref = `mailto:${encodeURIComponent(currentQ.email || '')}?subject=${encodeURIComponent(
                `Information — ${profile.company}`
              )}&body=${encodeURIComponent(txt)}`;
              const primaryHref = ch === 'mail' ? mailHref : ch === 'sms' ? smsHref : waHref;
              const primaryLabel =
                ch === 'mail'
                  ? 'Email পাঠান ও পরের জনে যান'
                  : ch === 'sms'
                    ? 'SMS পাঠান ও পরের জনে যান'
                    : 'WhatsApp পাঠান ও পরের জনে যান';
              return (
                <>
                  <a
                    href={primaryHref}
                    target={ch === 'wa' ? '_blank' : undefined}
                    rel="noreferrer"
                    onClick={async () => {
                      await onSaveCustomer({ ...currentQ, sentMark: true }, false);
                      if (queueIdx + 1 >= queueCustomers.length) {
                        setQueueRunning(false);
                        onToast('সব সিলেক্টেড কাস্টমারকে পাঠানো সম্পন্ন!');
                      } else {
                        setQueueIdx(queueIdx + 1);
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
                  >
                    {primaryLabel}
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      if (queueIdx + 1 >= queueCustomers.length) setQueueRunning(false);
                      else setQueueIdx(queueIdx + 1);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    স্কিপ
                  </button>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Customer List */}
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="text-xs text-slate-500 py-4 text-center">
            কাস্টমার তালিকা খালি—উপরের &quot;+ কাস্টমার&quot; বা &quot;CSV/Excel লোড&quot; ব্যবহার করুন।
          </div>
        ) : (
          filtered.map((c) => {
            const ch = detectChannel(c);
            const chText = ch === 'mail' ? 'Email' : ch === 'sms' ? 'SMS' : 'WhatsApp';
            return (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40"
              >
                <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-[220px]">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(c.id)}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedIds([...selectedIds, c.id]);
                      else setSelectedIds(selectedIds.filter((id) => id !== c.id));
                    }}
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100">{c.name}</span>{' '}
                    <span className="text-slate-600 dark:text-slate-400">({c.phone})</span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">{chText}</span>
                    {c.sentMark && <span className="ml-2 text-emerald-600 font-semibold">· Sent</span>}
                    <div className="text-[11px] text-slate-500">
                      {c.comp || '—'} · {c.loc || '—'} · {c.veh || '—'}
                    </div>
                  </div>
                </label>
                <label className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(c.noWa)}
                    onChange={(e) => onSaveCustomer({ ...c, noWa: e.target.checked }, false)}
                  />
                  WA নেই
                </label>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

interface CustomersTabProps {
  profile: UserProfile;
  customers: Customer[];
  proofs: VisitProof[];
  vehicles: Vehicle[];
  onSaveCustomer: (c: Customer, isNew: boolean) => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
  onOpenQuoteForCustomer: (c: Customer) => void;
  onOpenGreetForCustomer: (c: Customer) => void;
  onToast: (msg: string) => void;
}

export const CustomersTab: React.FC<CustomersTabProps> = ({
  profile,
  customers,
  proofs,
  vehicles,
  onSaveCustomer,
  onDeleteCustomer,
  onOpenQuoteForCustomer,
  onOpenGreetForCustomer,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [c360, setC360] = useState<Customer | null>(null);
  const [tlInput, setTlInput] = useState('');

  // Form states
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [desig, setDesig] = useState('');
  const [org, setOrg] = useState('');
  const [comp, setComp] = useState('');
  const [loc, setLoc] = useState('');
  const [veh, setVeh] = useState('');
  const [bud, setBud] = useState('');
  const [status, setStatus] = useState<CustomerStatus>('New');
  const [dealStage, setDealStage] = useState<DealStage>('Inquiry');
  const [referredBy, setReferredBy] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [noWa, setNoWa] = useState(false);
  const [fdate, setFdate] = useState(new Date().toISOString().slice(0, 10));
  const [docs, setDocs] = useState<boolean[]>([false, false, false, false, false, false]);
  const [notes, setNotes] = useState('');
  const [aiScanBusy, setAiScanBusy] = useState(false);
  const [savingCust, setSavingCust] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const voiceRecorderRef = React.useRef<MediaRecorder | null>(null);

  const openModal = (c?: Customer) => {
    setEditing(c || null);
    setName(c?.name || '');
    setPhone(c?.phone || '');
    setEmail(c?.email || '');
    setDesig(c?.desig || '');
    setOrg(c?.org || '');
    setComp(c?.comp || '');
    setLoc(c?.loc || '');
    setVeh(c?.veh || '');
    setBud(c?.bud || '');
    setStatus(c?.status || 'New');
    setDealStage(c?.dealStage || 'Inquiry');
    setReferredBy(c?.referredBy || '');
    setLostReason(c?.lostReason || '');
    setNoWa(Boolean(c?.noWa));
    setFdate(c?.fdate || new Date().toISOString().slice(0, 10));
    setDocs(c?.docs?.length === 6 ? [...c.docs] : [false, false, false, false, false, false]);
    setNotes(c?.notes || '');
    setModalOpen(true);
  };

  const handleScanCardPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAiScanBusy(true);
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
      if (data.email) setEmail(String(data.email));
      if (data.desig) setDesig(String(data.desig));
      if (data.org) setOrg(String(data.org));
      if (data.loc) setLoc(String(data.loc));
      if (data.notes) setNotes((prev) => (prev ? `${prev}\n${data.notes}` : String(data.notes)));
      onToast('ভিজিটিং কার্ড থেকে তথ্য অটো-ফিল হয়েছে!');
    } catch (err) {
      onToast(`Scan Error: ${err instanceof Error ? err.message : 'Failed'}`);
    } finally {
      e.target.value = '';
      setAiScanBusy(false);
    }
  };

  const handleVoiceToForm = async () => {
    if (recordingVoice && voiceRecorderRef.current) {
      voiceRecorderRef.current.stop();
      setRecordingVoice(false);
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
        setAiScanBusy(true);
        try {
          const dataUrl = await new Promise<string>((res, rej) => {
            const reader = new FileReader();
            reader.onload = () => res(String(reader.result || ''));
            reader.onerror = () => rej(new Error('Audio read error'));
            reader.readAsDataURL(blob);
          });
          const base64 = dataUrl.split(',')[1] || '';
          const resp = await fetch('/api/ai/voice-to-form', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64, mimeType: 'audio/webm' }),
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Voice parse failed');
          if (data.name) setName(String(data.name));
          if (data.phone) setPhone(String(data.phone));
          if (data.loc) setLoc(String(data.loc));
          if (data.veh) setVeh(String(data.veh));
          if (data.notes || data.transcript) {
            setNotes((prev) => [prev, data.notes || data.transcript].filter(Boolean).join('\n'));
          }
          onToast('ভয়েস নোট থেকে কাস্টমার ফর্ম পূরণ হয়েছে!');
        } catch (err) {
          onToast(`Voice AI Error: ${err instanceof Error ? err.message : 'Failed'}`);
        } finally {
          setAiScanBusy(false);
        }
      };
      voiceRecorderRef.current = rec;
      rec.start();
      setRecordingVoice(true);
    } catch {
      onToast('মাইক্রোফোন অনুমতি পাওয়া যায়নি।');
    }
  };

  const handleSave = async () => {
    if (savingCust) return;
    if (!name.trim() || !phone.trim()) {
      onToast('নাম ও মোবাইল নম্বর দিন');
      return;
    }
    setSavingCust(true);
    try {
      const isNew = !editing;
      const obj: Customer = {
        id: editing?.id || `c_${Date.now()}`,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        desig: desig.trim(),
        org: org.trim(),
        comp: comp.trim(),
        loc: loc.trim(),
        veh: veh.trim(),
        bud: bud.trim(),
        status,
        dealStage,
        referredBy: referredBy.trim(),
        lostReason: status === 'Lost' ? lostReason : '',
        noWa,
        fdate,
        docs,
        notes: notes.trim(),
        sentMark: editing?.sentMark || false,
        timeline: editing?.timeline || [],
      };
      await onSaveCustomer(obj, isNew);
      setModalOpen(false);
      onToast(`✅ কাস্টমার "${obj.name}" সফলভাবে সেভ হয়েছে!`);
      if (isNew) {
        onOpenGreetForCustomer(obj);
      }
    } finally {
      setSavingCust(false);
    }
  };

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const duplicateCustomer = React.useMemo(() => {
    const clean = waDigits(phone);
    if (clean.length < 8) return null;
    return customers.find((c) => c.id !== editing?.id && waDigits(c.phone) === clean) || null;
  }, [phone, customers, editing]);

  const today = new Date().toISOString().slice(0, 10);
  const filtered = customers.filter((c) => {
    const q = search.toLowerCase();
    const matchQ =
      !q ||
      [c.name, c.phone, c.comp, c.veh, c.loc, c.org].some((x) =>
        (x || '').toLowerCase().includes(q)
      );
    const matchS = !statusFilter || c.status === statusFilter;
    return matchQ && matchS;
  });

  const handleCsvImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const txt = String(ev.target?.result || '');
      let count = 0;
      for (const ln of txt.split(/\r?\n/).filter(Boolean).slice(1)) {
        const cols = parseCSVLine(ln);
        if (cols.length >= 2 && cols[0] && cols[1]) {
          await onSaveCustomer(
            {
              id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: cols[0],
              phone: cols[1],
              email: cols[2] || '',
              comp: cols[3] || '',
              loc: cols[4] || '',
              veh: cols[5] || '',
              bud: '',
              status: 'New',
              fdate: today,
              docs: [false, false, false, false, false, false],
              notes: cols[6] || '',
              timeline: [],
            },
            true
          );
          count++;
        }
      }
      e.target.value = '';
      onToast(`${count} জন কাস্টমার ইম্পোর্ট হয়েছে!`);
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-3">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-2 flex-1">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="নাম, মোবাইল, এলাকা, গাড়ি খুঁজুন..."
            className="w-full sm:w-56 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">সব স্ট্যাটাস</option>
            <option value="New">New</option>
            <option value="Hot">Hot</option>
            <option value="Warm">Warm</option>
            <option value="Follow-up">Follow-up</option>
            <option value="Closed-Won">Closed-Won</option>
            <option value="Lost">Lost</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleCsvImport} />
          </label>
          <button
            type="button"
            onClick={() => exportCustomersExcel(profile.company, customers, proofs)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={() => exportCustomersCsv(customers)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
          >
            CSV ডাউনলোড
          </button>
          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white"
          >
            <Plus className="w-3.5 h-3.5" /> নতুন কাস্টমার
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            কোনো কাস্টমার নেই। &quot;+ নতুন কাস্টমার&quot; বাটনে ক্লিক করে শুরু করুন।
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-slate-500">
                <th className="py-2.5 px-3 text-left">কাস্টমার ও লিড স্কোর</th>
                <th className="py-2.5 px-3 text-left">যোগাযোগ</th>
                <th className="py-2.5 px-3 text-left">গাড়ি ও কাগজ</th>
                <th className="py-2.5 px-3 text-left">স্ট্যাটাস</th>
                <th className="py-2.5 px-3 text-left">ফলোআপ</th>
                <th className="py-2.5 px-3 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const sc = leadScore(c, proofs);
                const docsOk = (c.docs || []).filter(Boolean).length;
                const due = c.fdate && c.fdate <= today && !['Closed-Won', 'Lost'].includes(c.status);
                return (
                  <tr
                    key={c.id}
                    className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => setC360(c)}
                        className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline text-left"
                      >
                        {c.name}
                      </button>{' '}
                      <span className="text-[11px] font-mono-num text-slate-500">({sc}/100)</span>
                      <div className="text-[11px] text-slate-500">
                        {c.org || c.comp || '—'} {c.loc ? `· ${c.loc}` : ''}
                      </div>
                      {c.lostReason && <div className="text-[11px] text-rose-600">কারণ: {c.lostReason}</div>}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold tabular-nums">{c.phone}</div>
                      <div className="flex gap-1 mt-1">
                        <a
                          href={`tel:${c.phone}`}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700"
                          title="কল করুন"
                        >
                          <Phone className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onOpenGreetForCustomer(c)}
                          className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-semibold inline-flex items-center gap-0.5"
                        >
                          <MessageCircle className="w-3 h-3" /> শুভেচ্ছা
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            downloadVCard(c);
                            onToast('ফোন কন্টাক্ট (.vcf) ডাউনলোড!');
                          }}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700"
                          title="ফোনে সেভ (.vcf)"
                        >
                          <Contact className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div>{c.veh || '—'}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">কাগজ: {docsOk}/6</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={c.status}
                        onChange={(e) =>
                          onSaveCustomer({ ...c, status: e.target.value as CustomerStatus }, false)
                        }
                        className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {['New', 'Hot', 'Warm', 'Follow-up', 'Closed-Won', 'Lost'].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className={`py-2.5 px-3 tabular-nums ${due ? 'text-rose-600 font-bold' : ''}`}>
                      {c.fdate || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenQuoteForCustomer(c)}
                          className="px-2 py-1 rounded bg-blue-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          title="Quote তৈরি করুন"
                        >
                          <FileText className="w-3 h-3" /> Quote
                        </button>
                        <a
                          href={`https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(
                            `আসসালামু আলাইকুম ${c.name}, আপনার গাড়ি বুকিং/লোনের জন্য নিচের বাকি ডকুমেন্টগুলো অনুগ্রহ করে পাঠাবেন:\n${(DOC_NAMES.filter((_, i) => !c.docs?.[i]).length ? DOC_NAMES.filter((_, i) => !c.docs?.[i]) : DOC_NAMES).map((d, i) => `${i + 1}. ${d}`).join('\n')}\n\n— ${profile.name} (${profile.phone})`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded border border-emerald-300 text-emerald-700"
                          title="বাকি ডকুমেন্ট লিস্ট পাঠান"
                        >
                          <ClipboardList className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => openModal(c)}
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-700"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        {confirmDeleteId === c.id ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteCustomer(c.id);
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
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(c.id)}
                            className="p-1.5 rounded bg-rose-600 text-white"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Add/Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="font-bold text-base">{editing ? 'কাস্টমার আপডেট' : 'নতুন কাস্টমার'}</h3>
              <div className="flex items-center gap-1.5">
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-bold cursor-pointer">
                  <Camera className="w-3.5 h-3.5" /> {aiScanBusy ? 'স্ক্যান হচ্ছে...' : 'কার্ড স্ক্যান (AI)'}
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleScanCardPhoto} />
                </label>
                <button
                  type="button"
                  onClick={handleVoiceToForm}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-white text-[11px] font-bold ${
                    recordingVoice ? 'bg-rose-600' : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {recordingVoice ? <Square className="w-3 h-3" /> : <Mic className="w-3.5 h-3.5" />}
                  {recordingVoice ? 'থামুন' : 'ভয়েস-টু-ফর্ম'}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">নাম *</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">মোবাইল *</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                {duplicateCustomer && (
                  <div className="mt-1 px-2 py-1 rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-[11px] text-amber-800 dark:text-amber-300">
                    ⚠️ এই নম্বরটি আগেই সেভ করা আছে: <b>{duplicateCustomer.name}</b> ({duplicateCustomer.status})
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">পদবি (Designation)</label>
                <input
                  value={desig}
                  onChange={(e) => setDesig(e.target.value)}
                  placeholder="MD / Chairman / Owner"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">প্রতিষ্ঠান (Organization)</label>
                <input
                  value={org}
                  onChange={(e) => setOrg(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">ইমেইল</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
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
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">স্থান / এলাকা</label>
                <input
                  value={loc}
                  onChange={(e) => setLoc(e.target.value)}
                  placeholder="তেজগাঁও / সাভার"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">গাড়ির মডেল</label>
                <select
                  value={veh}
                  onChange={(e) => setVeh(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="">-- গাড়ির মডেল --</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={`${v.name} ${v.model}`}>
                      {v.name} {v.model}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">বাজেট</label>
                <input
                  value={bud}
                  onChange={(e) => setBud(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">স্ট্যাটাস</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CustomerStatus)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {['New', 'Hot', 'Warm', 'Follow-up', 'Closed-Won', 'Lost'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">ডিল স্টেজ (Pipeline)</label>
                <select
                  value={dealStage}
                  onChange={(e) => setDealStage(e.target.value as DealStage)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {['Inquiry', 'Test Drive', 'Quotation', 'Docs Ready', 'Booking', 'Delivery'].map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">রেফারেল / ব্রোকার নাম</label>
                <input
                  value={referredBy}
                  onChange={(e) => setReferredBy(e.target.value)}
                  placeholder="Optional broker or referrer name"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">ফলোআপ তারিখ</label>
                <input
                  type="date"
                  value={fdate}
                  onChange={(e) => setFdate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {status === 'Lost' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">না কেনার কারণ</label>
                  <select
                    value={lostReason}
                    onChange={(e) => setLostReason(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">-- বাছাই --</option>
                    <option value="দাম বেশি">দাম বেশি</option>
                    <option value="অন্য ব্র্যান্ড নিয়েছে">অন্য ব্র্যান্ড নিয়েছে</option>
                    <option value="লোন হয়নি">লোন হয়নি</option>
                    <option value="পরে নিবে">পরে নিবে</option>
                  </select>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={noWa} onChange={(e) => setNoWa(e.target.checked)} />
                  এই নম্বরে WhatsApp নেই (SMS অটো-ডিটেক্ট করবে)
                </label>
              </div>

              <div className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3">
                <div className="font-bold text-slate-600 dark:text-slate-300 mb-2">লোনের কাগজপত্র (৬টি):</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {DOC_NAMES.map((dn, idx) => (
                    <label key={dn} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(docs[idx])}
                        onChange={(e) => {
                          const next = [...docs];
                          next[idx] = e.target.checked;
                          setDocs(next);
                        }}
                      />
                      {dn}
                    </label>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">আলোচনা / নোট</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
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
                disabled={savingCust}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white"
              >
                {savingCust ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer 360° Timeline Modal */}
      {c360 && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-3">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm">
                {c360.name} — ৩৬০° প্রোফাইল (স্কোর: {leadScore(c360, proofs)}/100)
              </h3>
              <button
                type="button"
                onClick={() => setC360(null)}
                className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <div>
                <div><b>মোবাইল:</b> {c360.phone}</div>
                {c360.email && <div><b>ইমেইল:</b> {c360.email}</div>}
                <div><b>এলাকা:</b> {c360.loc || '—'}</div>
              </div>
              <div>
                <div><b>মডেল:</b> {c360.veh || '—'}</div>
                <div><b>স্ট্যাটাস:</b> {c360.status}</div>
                <div><b>কাগজ:</b> {(c360.docs || []).filter(Boolean).length}/6</div>
              </div>
            </div>
            <div className="flex gap-2">
              <input
                value={tlInput}
                onChange={(e) => setTlInput(e.target.value)}
                placeholder="নতুন কল বা আলোচনার লগ লিখুন..."
                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!tlInput.trim()) return;
                  const updated: Customer = {
                    ...c360,
                    timeline: [
                      { t: new Date().toLocaleString('bn-BD'), msg: tlInput.trim() },
                      ...(c360.timeline || []),
                    ],
                  };
                  await onSaveCustomer(updated, false);
                  setC360(updated);
                  setTlInput('');
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                + লগ
              </button>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {(c360.timeline || []).length === 0 ? (
                <div className="text-xs text-slate-500">কোনো টাইমলাইন লগ নেই।</div>
              ) : (
                (c360.timeline || []).map((t, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 text-xs border border-slate-200 dark:border-slate-700"
                  >
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">{t.t}</span> — {t.msg}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
