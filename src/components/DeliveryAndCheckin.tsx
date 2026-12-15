import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  Printer,
  Trash2,
  Truck,
} from 'lucide-react';
import { DELIVERY_CHECKLIST_ITEMS } from '../data/defaults';
import { getBrandNames, tr } from '../lib/i18n';
import {
  buildDeliveryChallanRef,
  downloadElementAsPdf,
  downloadWordDoc,
} from '../lib/utils';
import {
  Customer,
  DeliveryChallan,
  FieldCheckin,
  Lang,
  RegistrationEntry,
  UserProfile,
  Vehicle,
  VisitProof,
} from '../types';

interface DeliveryChallanPanelProps {
  profile: UserProfile;
  vehicles: Vehicle[];
  customers: Customer[];
  registrations: RegistrationEntry[];
  deliveries: DeliveryChallan[];
  onSaveDelivery: (d: DeliveryChallan, isNew: boolean) => Promise<void>;
  onDeleteDelivery: (id: string) => Promise<void>;
  onPrintPaper: (elementId: string) => void;
  onToast: (msg: string) => void;
}

export const DeliveryChallanPanel: React.FC<DeliveryChallanPanelProps> = ({
  profile,
  vehicles,
  customers,
  registrations,
  deliveries,
  onSaveDelivery,
  onDeleteDelivery,
  onPrintPaper,
  onToast,
}) => {
  const brands = getBrandNames(profile);
  const today = new Date().toISOString().slice(0, 10);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [challanNo, setChallanNo] = useState(() => buildDeliveryChallanRef(deliveries.length));
  const [date, setDate] = useState(today);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddr, setCustAddr] = useState('');
  const [vehTitle, setVehTitle] = useState(
    vehicles[0] ? `${vehicles[0].name} ${vehicles[0].model}` : 'FAW Tiger VR 28'
  );
  const [chassisNo, setChassisNo] = useState('');
  const [engineNo, setEngineNo] = useState('');
  const [color, setColor] = useState('White');
  const [regNo, setRegNo] = useState('Applied For (On-Test)');
  const [checklist, setChecklist] = useState<boolean[]>(() =>
    DELIVERY_CHECKLIST_ITEMS.map(() => true)
  );
  const [notes, setNotes] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const populateFromCustomer = (custId: string) => {
    const c = customers.find((x) => x.id === custId);
    if (!c) return;
    setCustName(c.name);
    setCustPhone(c.phone);
    setCustAddr(c.loc || c.org || '');
    if (c.veh) setVehTitle(c.veh);
    const matchedReg = registrations.find(
      (r) =>
        (r.phone && c.phone && r.phone.replace(/\D/g, '') === c.phone.replace(/\D/g, '')) ||
        r.cust.toLowerCase() === c.name.toLowerCase()
    );
    if (matchedReg) {
      if (matchedReg.chassis) setChassisNo(matchedReg.chassis);
      if (matchedReg.regNo) setRegNo(matchedReg.regNo);
      if (matchedReg.model) setVehTitle(matchedReg.model);
    }
    onToast(`${c.name}-এর তথ্য লোড হয়েছে!`);
  };

  const resetForm = () => {
    setEditingId(null);
    setChallanNo(buildDeliveryChallanRef(deliveries.length));
    setDate(today);
    setCustName('');
    setCustPhone('');
    setCustAddr('');
    setChassisNo('');
    setEngineNo('');
    setColor('White');
    setRegNo('Applied For (On-Test)');
    setChecklist(DELIVERY_CHECKLIST_ITEMS.map(() => true));
    setNotes('');
  };

  const loadDelivery = (d: DeliveryChallan) => {
    setEditingId(d.id);
    setChallanNo(d.challanNo);
    setDate(d.date);
    setCustName(d.custName);
    setCustPhone(d.custPhone);
    setCustAddr(d.custAddr);
    setVehTitle(d.vehTitle);
    setChassisNo(d.chassisNo);
    setEngineNo(d.engineNo);
    setColor(d.color);
    setRegNo(d.regNo);
    setChecklist(
      DELIVERY_CHECKLIST_ITEMS.map((_, idx) => Boolean(d.checklist?.[idx] ?? true))
    );
    setNotes(d.notes);
    onToast(`Challan ${d.challanNo} এডিটরের লোড হয়েছে!`);
  };

  const handleSave = async () => {
    if (!custName.trim() || !vehTitle.trim()) {
      onToast('কাস্টমারের নাম ও গাড়ির মডেল দিন।');
      return;
    }
    setSaving(true);
    try {
      const isNew = !editingId;
      const entry: DeliveryChallan = {
        id: editingId || `dc_${Date.now()}`,
        challanNo: challanNo.trim() || buildDeliveryChallanRef(deliveries.length),
        date: date || today,
        custName: custName.trim(),
        custPhone: custPhone.trim(),
        custAddr: custAddr.trim() || 'Bangladesh',
        vehTitle: vehTitle.trim(),
        chassisNo: chassisNo.trim() || 'TBA',
        engineNo: engineNo.trim() || 'TBA',
        color: color.trim() || 'White',
        regNo: regNo.trim() || 'Applied For',
        checklist,
        notes: notes.trim(),
      };
      await onSaveDelivery(entry, isNew);
      setEditingId(entry.id);
      onToast(`ডেলিভারি চালান (${entry.challanNo}) সেভ হয়েছে!`);
    } finally {
      setSaving(false);
    }
  };

  const paperId = 'deliveryChallanPaper';
  const getPaperHtml = () => document.getElementById(paperId)?.innerHTML || '';
  const passedCount = checklist.filter(Boolean).length;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            গাড়ি ডেলিভারি চালান, গেট পাস ও ১০-পয়েন্ট হ্যান্ডওভার চেকলিস্ট
          </h3>
          <p className="text-[11px] text-slate-500">
            গাড়ি ডেলিভারির সময় চ্যাসিস/ইঞ্জিন নম্বর ও চাবি-টুলস হ্যান্ডওভার স্লিপ প্রিন্ট ও সংরক্ষণ করুন।
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          <button
            type="button"
            onClick={resetForm}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
          >
            + নতুন চালান
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
          >
            {saving ? 'সেভ হচ্ছে...' : 'চালান সেভ'}
          </button>
          <button
            type="button"
            onClick={() => void downloadElementAsPdf(paperId, `OPUS_Delivery_${challanNo}`)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> PDF ফাইল
          </button>
          <button
            type="button"
            onClick={() => onPrintPaper(paperId)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold"
          >
            <Printer className="w-3.5 h-3.5" /> PDF প্রিন্ট
          </button>
          <button
            type="button"
            onClick={() => downloadWordDoc(getPaperHtml(), 'OPUS_Delivery_Challan')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#103e85] text-white font-semibold"
          >
            <FileText className="w-3.5 h-3.5" /> Word
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Form + Checklist */}
        <div className="lg:col-span-5 space-y-3 text-xs">
          {customers.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                কাস্টমার থেকে দ্রুত তথ্য লোড করুন
              </label>
              <select
                value=""
                onChange={(e) => populateFromCustomer(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="">-- CRM থেকে কাস্টমার বাছাই করুন --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) — {c.veh || 'Vehicle'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">চালান / গেট পাস নং</label>
              <input
                value={challanNo}
                onChange={(e) => setChallanNo(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">ডেলিভারি তারিখ</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">ক্রেতা / প্রতিষ্ঠানের নাম *</label>
              <input
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="Customer / Transport Name"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">মোবাইল</label>
              <input
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">ঠিকানা</label>
              <input
                value={custAddr}
                onChange={(e) => setCustAddr(e.target.value)}
                placeholder="Delivery Address"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">গাড়ির মডেল *</label>
              <select
                value={vehTitle}
                onChange={(e) => setVehTitle(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                {vehicles.map((v) => {
                  const full = `${v.name} ${v.model}`;
                  return (
                    <option key={v.id} value={full}>
                      {full}
                    </option>
                  );
                })}
                {!vehicles.some((v) => `${v.name} ${v.model}` === vehTitle) && vehTitle && (
                  <option value={vehTitle}>{vehTitle}</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">চ্যাসিস নম্বর</label>
              <input
                value={chassisNo}
                onChange={(e) => setChassisNo(e.target.value)}
                placeholder="LFW / LS5..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">ইঞ্জিন নম্বর</label>
              <input
                value={engineNo}
                onChange={(e) => setEngineNo(e.target.value)}
                placeholder="Engine No."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">গাড়ির রঙ</label>
              <input
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">BRTA / রেজি. নম্বর</label>
              <input
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-200">
              <span className="flex items-center gap-1">
                <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700" />
                ১০-পয়েন্ট হ্যান্ডওভার চেকলিস্ট
              </span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                {passedCount}/{DELIVERY_CHECKLIST_ITEMS.length}
              </span>
            </div>
            <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
              {DELIVERY_CHECKLIST_ITEMS.map((item, idx) => (
                <label
                  key={idx}
                  className="flex items-start gap-2 text-[11px] cursor-pointer py-0.5"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(checklist[idx])}
                    onChange={(e) =>
                      setChecklist((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.checked : v))
                      )
                    }
                    className="mt-0.5"
                  />
                  <span>{item}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">অতিরিক্ত শর্ত / মন্তব্য</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Gate pass remarks, showroom handover note..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          {deliveries.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="font-bold text-slate-600 dark:text-slate-300">
                সংরক্ষিত ডেলিভারি চালানসমূহ ({deliveries.length})
              </div>
              <div className="space-y-1 max-h-44 overflow-y-auto">
                {deliveries.map((d) => (
                  <div
                    key={d.id}
                    className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => loadDelivery(d)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="font-bold truncate">
                        {d.challanNo} — {d.custName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {d.vehTitle} · {d.date} · Chassis: {d.chassisNo}
                      </div>
                    </button>
                    {confirmDeleteId === d.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteDelivery(d.id);
                            setConfirmDeleteId(null);
                            if (editingId === d.id) resetForm();
                          }}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold"
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded border border-slate-300 text-[11px]"
                        >
                          না
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(d.id)}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded shrink-0"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Live Printable A4 Delivery Challan */}
        <div className="lg:col-span-7 overflow-x-auto">
          <div id={paperId} className="opus-paper">
            <div className="opus-hd">
              <div>
                <div className="opus-logo" style={{ fontSize: '22px', fontStyle: 'normal' }}>
                  {brands.primary}
                </div>
                <div className="opus-sub" style={{ fontSize: '12px', color: '#047857' }}>
                  {brands.secondary}
                </div>
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px' }}>
                  Showroom: {profile.address} · Workshop: {profile.workshop}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div
                  style={{
                    background: '#103e85',
                    color: '#fff',
                    padding: '4px 10px',
                    borderRadius: '5px',
                    fontWeight: 800,
                    fontSize: '12px',
                    display: 'inline-block',
                  }}
                >
                  VEHICLE DELIVERY CHALLAN &amp; GATE PASS
                </div>
                <div style={{ marginTop: '4px', fontSize: '11.5px' }}>
                  <b>Challan No:</b> {challanNo}
                  <br />
                  <b>Date:</b> {date}
                </div>
              </div>
            </div>

            <table className="opus-tbl">
              <tbody>
                <tr>
                  <th style={{ width: '20%' }}>Customer Name</th>
                  <td style={{ width: '30%' }}><b>{custName || '—'}</b></td>
                  <th style={{ width: '20%' }}>Vehicle Model</th>
                  <td style={{ width: '30%' }}><b>{vehTitle}</b></td>
                </tr>
                <tr>
                  <th>Mobile</th>
                  <td>{custPhone || '—'}</td>
                  <th>Chassis No.</th>
                  <td><b>{chassisNo || 'TBA'}</b></td>
                </tr>
                <tr>
                  <th>Address</th>
                  <td>{custAddr || 'Bangladesh'}</td>
                  <th>Engine No.</th>
                  <td><b>{engineNo || 'TBA'}</b></td>
                </tr>
                <tr>
                  <th>Color</th>
                  <td>{color || 'White'}</td>
                  <th>BRTA / Reg No.</th>
                  <td>{regNo || 'Applied For'}</td>
                </tr>
              </tbody>
            </table>

            <div className="report-paper-ttl">
              Pre-Delivery Inspection (PDI) &amp; Physical Handover Checklist ({passedCount}/10 Verified)
            </div>
            <table className="opus-tbl">
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>SL</th>
                  <th>Handover Item / Verification Point</th>
                  <th style={{ width: '18%', textAlign: 'center' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {DELIVERY_CHECKLIST_ITEMS.map((item, idx) => (
                  <tr key={idx}>
                    <td>{idx + 1}</td>
                    <td>{item}</td>
                    <td style={{ textAlign: 'center', fontWeight: 700, color: checklist[idx] ? '#047857' : '#b91c1c' }}>
                      {checklist[idx] ? '✓ Checked & OK' : 'Pending'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {notes && (
              <div style={{ padding: '7px 10px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', marginBottom: '10px', fontSize: '11px' }}>
                <b>Gate Pass &amp; Delivery Notes:</b> {notes}
              </div>
            )}

            <div
              style={{
                padding: '7px 10px',
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '6px',
                fontSize: '10.5px',
                color: '#065f46',
              }}
            >
              <b>Customer Declaration:</b> Received the above-mentioned commercial vehicle in good running
              condition with keys, toolkit, spare tyre, and handover documents checked above.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginTop: '34px', fontSize: '11px', textAlign: 'center' }}>
              <div style={{ borderTop: '1px solid #475569', paddingTop: '5px' }}>
                <b>Customer / Driver Signature</b>
                <br />
                <span>{custName || 'Receiver'}</span>
              </div>
              <div style={{ borderTop: '1px solid #475569', paddingTop: '5px' }}>
                <b>Prepared By ({profile.name})</b>
                <br />
                <span>{profile.role}</span>
              </div>
              <div style={{ borderTop: '1px solid #475569', paddingTop: '5px' }}>
                <b>Showroom / Security Gate Pass</b>
                <br />
                <span>{profile.sigName || 'Authorized Signatory'}</span>
              </div>
            </div>

            <div className="opus-footer">
              {brands.combined} · Sales Hotline: {profile.phone} · BIN: {profile.bin} · TIN: {profile.tin}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface FieldCheckinTimelinePanelProps {
  lang: Lang;
  checkins: FieldCheckin[];
  proofs: VisitProof[];
  onSaveCheckin: (c: FieldCheckin, isNew: boolean) => Promise<void>;
  onDeleteCheckin: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const FieldCheckinTimelinePanel: React.FC<FieldCheckinTimelinePanelProps> = ({
  lang,
  checkins,
  proofs,
  onSaveCheckin,
  onDeleteCheckin,
  onToast,
}) => {
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [area, setArea] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleTapCheck = async (checkType: 'Check-In' | 'Check-Out') => {
    setBusy(true);
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 5);

    const finishSave = async (lat?: number, lng?: number) => {
      const hasCoords = typeof lat === 'number' && typeof lng === 'number';
      const entry: FieldCheckin = {
        id: `chk_${Date.now()}`,
        date: dateStr,
        checkType,
        time: timeStr,
        area:
          area.trim() ||
          (hasCoords
            ? `GPS (${lat!.toFixed(4)}, ${lng!.toFixed(4)})`
            : checkType === 'Check-In'
              ? 'Field Duty Start'
              : 'Field Duty End'),
        ...(hasCoords ? { lat, lng, hasCoords: true } : { hasCoords: false }),
        notes: notes.trim(),
      };
      await onSaveCheckin(entry, true);
      setSelectedDate(dateStr);
      setNotes('');
      setBusy(false);
      onToast(
        tr(
          lang,
          `${checkType} (${timeStr}) GPS ও সময়সহ সেভ হয়েছে!`,
          `${checkType} recorded at ${timeStr}!`
        )
      );
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => void finishSave(pos.coords.latitude, pos.coords.longitude),
        () => void finishSave(),
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      await finishSave();
    }
  };

  const timeline = useMemo(() => {
    const dayCheckins = checkins
      .filter((c) => c.date === selectedDate)
      .map((c) => ({
        kind: 'checkin' as const,
        id: c.id,
        time: c.time || '09:00',
        title: `${c.checkType}: ${c.area}`,
        sub: c.notes || (c.hasCoords ? `GPS ${c.lat?.toFixed(4)}, ${c.lng?.toFixed(4)}` : 'Manual'),
        lat: c.lat,
        lng: c.lng,
        hasCoords: c.hasCoords,
        checkType: c.checkType,
      }));

    const dayProofs = proofs
      .filter((p) => (p.date || '') === selectedDate)
      .map((p) => {
        const tm = (p.dt || '').includes('T')
          ? p.dt.split('T')[1].slice(0, 5)
          : (p.dt || '').slice(11, 16) || '12:00';
        return {
          kind: 'proof' as const,
          id: p.id,
          time: tm,
          title: `${p.visitType === 'Official / Others' ? `[${p.activityCategory || 'Official'}] ` : ''}${p.name}`,
          sub: `${p.shortLoc || p.loc || '—'}${p.veh ? ` · ${p.veh}` : ''}${p.notes ? ` — ${p.notes}` : ''}`,
          lat: p.lat,
          lng: p.lng,
          hasCoords: p.hasCoords,
          mapUrl: p.mapUrl,
        };
      });

    return [...dayCheckins, ...dayProofs].sort((a, b) => a.time.localeCompare(b.time));
  }, [checkins, proofs, selectedDate]);

  const firstIn = checkins
    .filter((c) => c.date === selectedDate && c.checkType === 'Check-In')
    .sort((a, b) => a.time.localeCompare(b.time))[0];
  const lastOut = checkins
    .filter((c) => c.date === selectedDate && c.checkType === 'Check-Out')
    .sort((a, b) => b.time.localeCompare(a.time))[0];

  const durationLabel = useMemo(() => {
    if (!firstIn?.time || !lastOut?.time) return null;
    const [h1, m1] = firstIn.time.split(':').map(Number);
    const [h2, m2] = lastOut.time.split(':').map(Number);
    const mins = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (Number.isNaN(mins) || mins < 0) return null;
    return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  }, [firstIn, lastOut]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <Navigation className="w-4 h-4 text-emerald-700" />
            {tr(lang, 'ডেইলি ফিল্ড Check-In / Check-Out ও GPS রুট টাইমলাইন', 'Daily Field Check-In / Check-Out & GPS Route')}
          </h3>
          <p className="text-[11px] text-slate-500">
            {tr(
              lang,
              'সকাল-বিকেল ১-ট্যাপ হাজিরা এবং সারাদিনের ভিজিট রুটের সময়ানুক্রমিক হিসাব।',
              '1-tap field attendance with live GPS and chronological route timeline.'
            )}
          </p>
        </div>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
        />
      </div>

      {/* Quick Check-In / Check-Out Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 text-xs">
        <input
          value={area}
          onChange={(e) => setArea(e.target.value)}
          placeholder={tr(lang, 'বর্তমান এলাকা (যেমন: গাবতলী / তেজগাঁও / প্ল্যান্ট)', 'Current Area / Zone')}
          className="md:col-span-4 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={tr(lang, 'রুট নোট (ঐচ্ছিক)', 'Route note (optional)')}
          className="md:col-span-4 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        />
        <div className="md:col-span-4 flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleTapCheck('Check-In')}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
          >
            <LogIn className="w-3.5 h-3.5" /> Check-In
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleTapCheck('Check-Out')}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold"
          >
            <LogOut className="w-3.5 h-3.5" /> Check-Out
          </button>
        </div>
      </div>

      {/* Day Summary Chips */}
      <div className="flex flex-wrap gap-2 text-[11px]">
        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold inline-flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" /> Check-In: {firstIn?.time || '—'}
        </span>
        <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold inline-flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" /> Check-Out: {lastOut?.time || '—'}
        </span>
        {durationLabel && (
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold">
            Total Field Duty: {durationLabel}
          </span>
        )}
      </div>

      {/* Timeline */}
      {timeline.length === 0 ? (
        <div className="text-xs text-slate-500 py-3">
          {tr(lang, `${selectedDate} তারিখে কোনো Check-In বা ভিজিট নেই।`, `No Check-In or visit logs on ${selectedDate}.`)}
        </div>
      ) : (
        <div className="space-y-2 border-l-2 border-emerald-600/40 pl-3 ml-1.5">
          {timeline.map((item) => {
            const mapHref =
              item.kind === 'proof' && item.mapUrl
                ? item.mapUrl
                : item.hasCoords && item.lat && item.lng
                  ? `https://www.google.com/maps?q=${item.lat},${item.lng}`
                  : '';
            return (
              <div
                key={`${item.kind}_${item.id}`}
                className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                      {item.time}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        item.kind === 'checkin'
                          ? item.checkType === 'Check-In'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-rose-600 text-white'
                          : 'bg-[#0b1f3b] text-white'
                      }`}
                    >
                      {item.kind === 'checkin' ? item.checkType : 'Visit Stop'}
                    </span>
                    <b className="truncate">{item.title}</b>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">{item.sub}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {mapHref && (
                    <a
                      href={mapHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                    >
                      <MapPin className="w-3 h-3" /> Map
                    </a>
                  )}
                  {item.kind === 'checkin' && (
                    confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteCheckin(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold"
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1 rounded border border-slate-300 text-[10px]"
                        >
                          না
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
