import React, { useEffect, useState } from 'react';
import { Printer, Save, FileText, MessageCircle, Mail, Calculator, ShieldCheck, CheckCircle2, Download, Trash2, RotateCcw, Search } from 'lucide-react';
import { OPUS_POLICY_ROWS } from '../data/defaults';
import { getBrandNames, tr } from '../lib/i18n';
import { amountWords, bdt, buildAutoQuotationRef, deriveOfficerCode, downloadElementAsPdf, downloadWordDoc, formatBdt, waDigits } from '../lib/utils';
import { Customer, Lang, PolicyRow, Quotation, UserProfile, Vehicle } from '../types';
import { QrCodeCanvas } from './QrCodeCanvas';

interface QuotationTabProps {
  lang: Lang;
  profile: UserProfile;
  vehicles: Vehicle[];
  customers: Customer[];
  quotations: Quotation[];
  preselectedVehId?: string;
  preselectedPolicy?: { key: PolicyRow['key']; mode: string } | null;
  preselectedCustomer?: Customer | null;
  onSaveQuotation: (q: Quotation) => Promise<void>;
  onDeleteQuotation?: (id: string) => Promise<void>;
  onPrintHtml: (html: string) => void;
  onToast: (msg: string) => void;
}

export const QuotationTab: React.FC<QuotationTabProps> = ({
  lang,
  profile,
  vehicles,
  customers,
  quotations,
  preselectedVehId,
  preselectedPolicy,
  preselectedCustomer,
  onSaveQuotation,
  onDeleteQuotation,
  onPrintHtml,
  onToast,
}) => {
  const defaultVeh = vehicles[1] || vehicles[0];
  const [selectedCustId, setSelectedCustId] = useState('');
  const [refPrefix, setRefPrefix] = useState<'FC' | 'FB'>(() => {
    try {
      const saved = localStorage.getItem('opus_ref_prefix');
      return saved === 'FB' ? 'FB' : 'FC';
    } catch {
      return 'FC';
    }
  });
  const [officerCode, setOfficerCode] = useState<string>(() => {
    try {
      return localStorage.getItem('opus_ref_officer') || deriveOfficerCode(profile);
    } catch {
      return deriveOfficerCode(profile);
    }
  });
  const [manualRefEdited, setManualRefEdited] = useState(false);
  const [refNo, setRefNo] = useState(() =>
    buildAutoQuotationRef({
      vehicle: defaultVeh,
      quotations,
      profile,
      prefix: refPrefix,
      officerCode,
    })
  );
  const [qDate, setQDate] = useState(() =>
    new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  );
  const [validUntil, setValidUntil] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  );
  const [qty, setQty] = useState(1);
  const [custDesig, setCustDesig] = useState('');
  const [custName, setCustName] = useState('');
  const [custOrg, setCustOrg] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custAddr, setCustAddr] = useState('');

  const [vehId, setVehId] = useState(defaultVeh?.id || '');
  const [mode, setMode] = useState('HP_36');
  const [price, setPrice] = useState(defaultVeh?.askPrice || 2650000);
  const [disc, setDisc] = useState(0);
  const [dpPct, setDpPct] = useState(20);
  const [months, setMonths] = useState(36);
  const [rate, setRate] = useState(12);
  const [extra, setExtra] = useState(0);
  const [vts, setVts] = useState(false);

  const [roiIncome, setRoiIncome] = useState(110000);
  const [roiExp, setRoiExp] = useState(35000);

  const brands = getBrandNames(profile);
  const activeVeh = vehicles.find((v) => v.id === vehId) || vehicles[0];

  useEffect(() => {
    if (!manualRefEdited) {
      setRefNo(
        buildAutoQuotationRef({
          vehicle: activeVeh,
          quotations,
          profile,
          prefix: refPrefix,
          officerCode,
        })
      );
    }
  }, [activeVeh, quotations, profile, refPrefix, officerCode, manualRefEdited]);

  const applyModeDefaults = (nextMode: string, veh: Vehicle | undefined) => {
    setMode(nextMode);
    if (!veh) return;
    const matchPolicy = OPUS_POLICY_ROWS.find(
      (r) =>
        (veh.name + ' ' + veh.model).toLowerCase().includes(r.name.split(' ')[1].toLowerCase()) &&
        r.mode === nextMode
    );
    if (matchPolicy) {
      setPrice(matchPolicy.price);
      setDisc(0);
      setDpPct(matchPolicy.dpPct);
      setMonths(matchPolicy.mo || 1);
      setRate(matchPolicy.rate.includes('12') ? 12 : 0);
      return;
    }

    if (nextMode === 'CASH') {
      setPrice(veh.askPrice || veh.cashPrice);
      setDisc(veh.disc || 0);
      setDpPct(100);
      setMonths(1);
      setRate(0);
    } else if (nextMode === 'HB_12') {
      setPrice(veh.instPrice || veh.askPrice);
      setDisc(0);
      setDpPct(35);
      setMonths(12);
      setRate(0);
    } else if (nextMode === 'HB_18') {
      setPrice(veh.instPrice || veh.askPrice);
      setDisc(0);
      setDpPct(40);
      setMonths(18);
      setRate(0);
    } else if (nextMode === 'HB_24') {
      setPrice(veh.instPrice || veh.askPrice);
      setDisc(0);
      setDpPct(40);
      setMonths(24);
      setRate(0);
    } else if (nextMode === 'HB_24_SPECIAL') {
      setPrice((veh.instPrice || veh.askPrice) + 100000);
      setDisc(0);
      setDpPct(30);
      setMonths(24);
      setRate(0);
    } else if (nextMode === 'HP_36') {
      setPrice(veh.instPrice || veh.askPrice);
      setDisc(0);
      setDpPct(20);
      setMonths(36);
      setRate(12);
    } else if (nextMode === 'HP_48') {
      setPrice(veh.instPrice || veh.askPrice);
      setDisc(0);
      setDpPct(20);
      setMonths(48);
      setRate(12);
    }
  };

  useEffect(() => {
    if (preselectedVehId) {
      const found = vehicles.find((v) => v.id === preselectedVehId);
      if (found) {
        setVehId(found.id);
        applyModeDefaults(mode, found);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedVehId]);

  useEffect(() => {
    if (preselectedPolicy) {
      const row = OPUS_POLICY_ROWS.find(
        (r) => r.key === preselectedPolicy.key && r.mode === preselectedPolicy.mode
      );
      if (row) {
        const keyword = row.name.split(' ')[1]?.toLowerCase() || '';
        const found = vehicles.find((v) =>
          `${v.name} ${v.model}`.toLowerCase().includes(keyword)
        );
        if (found) setVehId(found.id);
        setMode(row.mode);
        setPrice(row.price);
        setDisc(0);
        setDpPct(row.dpPct);
        setMonths(row.mo || 1);
        setRate(row.rate.includes('12') ? 12 : 0);
      }
    }
  }, [preselectedPolicy, vehicles]);

  useEffect(() => {
    if (preselectedCustomer) {
      handlePickCustomer(preselectedCustomer.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedCustomer]);

  const handlePickCustomer = (cid: string) => {
    setSelectedCustId(cid);
    const c = customers.find((x) => x.id === cid);
    if (!c) return;
    setCustName(c.name || '');
    setCustDesig(c.desig || c.name || '');
    setCustOrg(c.org || c.comp || '');
    setCustPhone(c.phone || '');
    setCustEmail(c.email || '');
    setCustAddr(c.loc || '');
    if (c.veh) {
      const mv = vehicles.find(
        (v) =>
          `${v.name} ${v.model}`.toLowerCase().includes(c.veh.toLowerCase()) ||
          c.veh.toLowerCase().includes(v.model.toLowerCase())
      );
      if (mv) {
        setVehId(mv.id);
        applyModeDefaults(mode, mv);
      }
    }
    onToast('কাস্টমার তথ্য কোটেশনে অটো-ফিল হয়েছে!');
  };

  const safeQty = Math.max(1, qty || 1);
  const regTotal = Math.max(0, price) * safeQty;
  const discTotal = Math.max(0, disc) * safeQty;
  const netVehicleTotal = Math.max(0, regTotal - discTotal);
  const grandTotal = netVehicleTotal + Math.max(0, extra);

  const isCash = mode === 'CASH';
  const dpAmt = isCash ? grandTotal : Math.round((netVehicleTotal * dpPct) / 100);
  const loanAmt = isCash ? 0 : Math.max(0, netVehicleTotal - dpAmt);
  const interestAmt = isCash ? 0 : Math.round(loanAmt * (rate / 100) * (months / 12));
  const vtsFee = !isCash && vts ? 500 : 0;
  const emiAmt = isCash ? 0 : Math.round((loanAmt + interestAmt) / Math.max(1, months)) + vtsFee;

  const netRoiProfit = roiIncome - roiExp - emiAmt;
  const vehTitle = activeVeh ? `${activeVeh.name} ${activeVeh.model}` : 'Vehicle';
  const paperId = 'opusQuotationPaper';

  const [savingQuote, setSavingQuote] = useState(false);
  const [quoteSearch, setQuoteSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadQuotation = (q: Quotation, asRevision = false) => {
    setSelectedCustId('');
    setCustDesig(q.custDesig || '');
    setCustName(q.custName || '');
    setCustOrg(q.custOrg || '');
    setCustPhone(q.custPhone || '');
    setCustEmail(q.custEmail || '');
    setCustAddr(q.custAddr || '');
    setQty(q.qty || 1);
    if (q.vehId) setVehId(q.vehId);
    setMode(q.mode || 'HP_36');
    setPrice(Number(q.price) || 0);
    setDisc(Number(q.disc) || 0);
    setDpPct(Number(q.dpPct) ?? 20);
    setMonths(Number(q.months) ?? 36);
    setRate(Number(q.rate) ?? 12);
    setExtra(Number(q.extra) || 0);
    setVts(Boolean(q.vts));
    setValidUntil(q.validUntil || validUntil);

    if (asRevision) {
      const baseRef = (q.refNo || refNo).replace(/-R\d+$/i, '');
      const revMatch = /-R(\d+)$/i.exec(q.refNo || '');
      const nextNum = revMatch ? Number(revMatch[1]) + 1 : 1;
      setManualRefEdited(true);
      setRefNo(`${baseRef}-R${nextNum}`);
      onToast(`রিভিশন (${baseRef}-R${nextNum}) লোড হয়েছে — এডিট করে সেভ করুন!`);
    } else {
      setManualRefEdited(true);
      setRefNo(q.refNo);
      if (q.date) setQDate(q.date);
      onToast(`কোটেশন (${q.refNo}) লোড হয়েছে!`);
    }
  };

  const handleSave = async () => {
    if (savingQuote) return;
    setSavingQuote(true);
    try {
      const finalRef =
        refNo.trim() ||
        buildAutoQuotationRef({
          vehicle: activeVeh,
          quotations,
          profile,
          prefix: refPrefix,
          officerCode,
        });
      await onSaveQuotation({
        id: `q_${Date.now()}`,
        refNo: finalRef,
        date: qDate,
        validUntil,
        qty: safeQty,
        custDesig: custDesig || custName || 'Valued Customer',
        custName: custName || 'Valued Customer',
        custOrg,
        custPhone,
        custEmail,
        custAddr,
        vehId: activeVeh?.id || '',
        vehTitle,
        mode,
        price,
        disc,
        dpPct,
        months,
        rate,
        extra,
        vts,
        dpAmt,
        emiAmt,
        finalTotal: grandTotal,
      });
      setManualRefEdited(false);
      onToast(`✅ কোটেশন (${finalRef}) সফলভাবে সেভ হয়েছে!`);
    } finally {
      setSavingQuote(false);
    }
  };

  const shareText = `*OFFICIAL PRICE QUOTATION — ${profile.company}*\nRef: ${refNo}\nTo: ${
    custName || custDesig || 'Valued Customer'
  }\nVehicle: ${vehTitle} (Qty: ${safeQty})\nFinal Price: BDT ${formatBdt(grandTotal)}\n${
    isCash
      ? 'Payment: Cash Sale'
      : `Down Payment (${dpPct}%): BDT ${formatBdt(dpAmt)}\nTenor: ${months} Months (${rate}% Flat)\nMonthly EMI: BDT ${formatBdt(emiAmt)}`
  }\n\nPrepared by: ${profile.name} (${profile.phone})`;

  const getPaperHtml = () => {
    const src = document.getElementById(paperId);
    if (!src) return '';
    const clone = src.cloneNode(true) as HTMLElement;
    const srcCanvases = src.querySelectorAll('canvas');
    const clonedCanvases = clone.querySelectorAll('canvas');
    srcCanvases.forEach((sc, idx) => {
      const tc = clonedCanvases[idx];
      if (!tc) return;
      try {
        const img = document.createElement('img');
        img.src = sc.toDataURL('image/png');
        img.width = sc.width;
        img.height = sc.height;
        img.alt = sc.getAttribute('aria-label') || 'QR Code';
        tc.replaceWith(img);
      } catch {
        // ignore
      }
    });
    return clone.innerHTML;
  };

  return (
    <div className="space-y-4">
      {/* Customer Auto-Fill Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center gap-3">
        <span className="text-xs font-bold text-blue-900 dark:text-blue-300">
          {lang === 'bn'
            ? 'কাস্টমার সিলেক্ট করে কোটেশনে অটো-ফিল করুন:'
            : 'Select Customer to Auto-Fill Quotation:'}
        </span>
        <select
          value={selectedCustId}
          onChange={(e) => handlePickCustomer(e.target.value)}
          className="flex-1 min-w-[220px] max-w-sm px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="">-- কাস্টমার বাছাই করুন --</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} {c.org || c.comp ? `(${c.org || c.comp})` : ''} — {c.phone}
            </option>
          ))}
        </select>
        {selectedCustId && (
          <button
            type="button"
            onClick={() => {
              setSelectedCustId('');
              setCustName('');
              setCustDesig('');
              setCustOrg('');
              setCustPhone('');
              setCustEmail('');
              setCustAddr('');
            }}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            ক্লিয়ার
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Smart EMI & Quotation Form */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Calculator className="w-4 h-4 text-emerald-700" />
            {lang === 'bn'
              ? 'স্মার্ট EMI, ROI ও অফিশিয়াল কোটেশন ফর্ম'
              : 'Smart EMI, ROI & Official Quotation Form'}
          </h3>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="block text-[11px] font-semibold text-slate-500">
                  Ref. No. <span className="text-emerald-700 dark:text-emerald-400">(Auto)</span>
                </label>
                <div className="flex items-center gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      const next = refPrefix === 'FC' ? 'FB' : 'FC';
                      setRefPrefix(next);
                      setManualRefEdited(false);
                      try {
                        localStorage.setItem('opus_ref_prefix', next);
                      } catch {
                        // ignore
                      }
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold"
                    title="Toggle FC / FB Prefix"
                  >
                    {refPrefix}
                  </button>
                  <input
                    value={officerCode}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
                      setOfficerCode(val);
                      setManualRefEdited(false);
                      try {
                        localStorage.setItem('opus_ref_officer', val);
                      } catch {
                        // ignore
                      }
                    }}
                    title="Officer Short Code (e.g. FAY)"
                    className="w-11 px-1 py-0.5 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono font-bold uppercase"
                  />
                  {manualRefEdited && (
                    <button
                      type="button"
                      onClick={() => setManualRefEdited(false)}
                      className="px-1.5 py-0.5 rounded bg-emerald-700 text-white font-semibold"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
              <input
                value={refNo}
                onChange={(e) => {
                  setRefNo(e.target.value);
                  setManualRefEdited(true);
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Qty</label>
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value) || 1)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date</label>
              <input
                value={qDate}
                onChange={(e) => setQDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Valid Until</label>
              <input
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">গাড়ির মডেল</label>
              <select
                value={vehId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setVehId(nextId);
                  const found = vehicles.find((v) => v.id === nextId);
                  applyModeDefaults(mode, found);
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} {v.model} ({bdt(v.cashPrice)})
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                OPUS সেলস পলিসি / পেমেন্ট মোড
              </label>
              <select
                value={mode}
                onChange={(e) => applyModeDefaults(e.target.value, activeVeh)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="CASH">Cash Sale (নগদ + ডিসকাউন্ট)</option>
                <option value="HB_12">HB 12 Months (35% DP, 0% Interest)</option>
                <option value="HB_18">HB 18 Months (40% DP, 0% Interest)</option>
                <option value="HB_24">HB 24 Months (40% DP, 0% Interest)</option>
                <option value="HB_24_SPECIAL">HB Special 24m (30% DP, +1L)</option>
                <option value="HP_36">HP 36 Months (20% DP, 12% Flat)</option>
                <option value="HP_48">HP 48 Months (20% DP, 12% Flat)</option>
                <option value="CUSTOM">Custom Installment (স্লাইডার)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">মূল্য (৳)</label>
              <input
                type="number"
                value={price}
                onChange={(e) => setPrice(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">ডিসকাউন্ট (৳)</label>
              <input
                type="number"
                value={disc}
                onChange={(e) => setDisc(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>

            {!isCash && (
              <div className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-2.5 space-y-2">
                <div className="flex justify-between text-xs">
                  <span>
                    ডাউন পেমেন্ট: <strong className="tabular-nums">{dpPct}%</strong>
                  </span>
                  <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {bdt(dpAmt)}
                  </strong>
                </div>
                <input
                  type="range"
                  min={10}
                  max={80}
                  step={5}
                  value={dpPct}
                  onChange={(e) => setDpPct(Number(e.target.value))}
                  className="w-full accent-rose-600"
                />

                <div className="flex justify-between text-xs pt-1">
                  <span>
                    মেয়াদ: <strong className="tabular-nums">{months} মাস</strong>
                  </span>
                  <span>
                    সুদ: <strong className="tabular-nums">{rate}%</strong>
                  </span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={60}
                  step={6}
                  value={months}
                  onChange={(e) => setMonths(Number(e.target.value))}
                  className="w-full accent-emerald-700"
                />

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] text-slate-500">ইন্টারেস্ট (%)</label>
                    <input
                      type="number"
                      step={0.5}
                      value={rate}
                      onChange={(e) => setRate(Number(e.target.value) || 0)}
                      className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">রেজি./অন্যান্য (৳)</label>
                    <input
                      type="number"
                      value={extra}
                      onChange={(e) => setExtra(Number(e.target.value) || 0)}
                      className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-1 text-[11px] font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={vts}
                        onChange={(e) => setVts(e.target.checked)}
                      />
                      +৳500 VTS
                    </label>
                  </div>
                </div>
              </div>
            )}

            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">To (Designation)</label>
              <input
                value={custDesig}
                onChange={(e) => setCustDesig(e.target.value)}
                placeholder="Founding Chairman & Managing Director"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">কাস্টমার নাম</label>
              <input
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="মো. রহিম"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">প্রতিষ্ঠান</label>
              <input
                value={custOrg}
                onChange={(e) => setCustOrg(e.target.value)}
                placeholder="Averroes International"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">মোবাইল</label>
              <input
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">ইমেইল</label>
              <input
                value={custEmail}
                onChange={(e) => setCustEmail(e.target.value)}
                placeholder="client@gmail.com"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">ঠিকানা</label>
              <input
                value={custAddr}
                onChange={(e) => setCustAddr(e.target.value)}
                placeholder="House No - 7/16, Block - B, Lalmatia, Dhaka"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* ROI Calculator */}
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 space-y-2">
            <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
              কাস্টমারের মাসিক আয়-লাভ হিসাব (ROI)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500">মাসিক আয় (৳)</label>
                <input
                  type="number"
                  value={roiIncome}
                  onChange={(e) => setRoiIncome(Number(e.target.value) || 0)}
                  className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500">মাসিক খরচ (৳)</label>
                <input
                  type="number"
                  value={roiExp}
                  onChange={(e) => setRoiExp(Number(e.target.value) || 0)}
                  className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </div>
            </div>
            <div className="text-xs font-bold tabular-nums">
              নিট আয়: {bdt(roiIncome - roiExp)} − কিস্তি: {bdt(emiAmt)} ={' '}
              <span className={netRoiProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}>
                লাভ: {bdt(netRoiProfit)}/মাস
              </span>
            </div>
          </div>

          {/* Secret Margin Cheat Sheet */}
          {activeVeh && (
            <div className="rounded-lg border border-dashed border-rose-300 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20 px-3 py-2 text-[11px] text-slate-700 dark:text-slate-300 tabular-nums">
              <span className="font-bold text-rose-700 dark:text-rose-400">গোপন চিট-শিট:</span>{' '}
              চাওয়া: <b>{bdt(activeVeh.askPrice)}</b> · ক্যাশ: <b>{bdt(activeVeh.cashPrice)}</b> · কিস্তি:{' '}
              <b>{bdt(activeVeh.instPrice)}</b> · ব্রোকার কমিশন: <b className="text-rose-600">{bdt(activeVeh.comm)}</b>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleSave}
              disabled={savingQuote}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white"
            >
              <Save className="w-3.5 h-3.5" /> {savingQuote ? tr(lang, 'সেভ হচ্ছে...', 'Saving...') : tr(lang, 'সেভ হিস্ট্রি', 'Save History')}
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await downloadElementAsPdf(
                  'opusQuotationPaper',
                  `OPUS_Quotation_${refNo.replace(/[^a-zA-Z0-9_-]/g, '_')}`
                );
                onToast(
                  ok
                    ? tr(lang, 'PDF ফাইল ডাউনলোড হয়েছে!', 'PDF file downloaded!')
                    : tr(lang, 'PDF তৈরিতে সমস্যা হয়েছে, PDF প্রিন্ট ব্যবহার করুন।', 'Could not export PDF.')
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white"
            >
              <Download className="w-3.5 h-3.5" /> {tr(lang, 'PDF ফাইল', 'PDF File')}
            </button>
            <button
              type="button"
              onClick={() => onPrintHtml(getPaperHtml())}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-800 hover:bg-blue-900 text-white"
            >
              <Printer className="w-3.5 h-3.5" /> {tr(lang, 'PDF প্রিন্ট', 'Print PDF')}
            </button>
            <button
              type="button"
              onClick={() => downloadWordDoc(getPaperHtml(), 'OPUS_Quotation')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              <FileText className="w-3.5 h-3.5" /> Word (.doc)
            </button>
            <a
              href={`https://wa.me/${custPhone ? waDigits(custPhone) : ''}?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
            </a>
            <button
              type="button"
              onClick={() =>
                (window.location.href = `mailto:${encodeURIComponent(
                  custEmail
                )}?subject=${encodeURIComponent(`${brands.shortTag} Price Quotation (${refNo})`)}&body=${encodeURIComponent(
                  shareText
                )}`)
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
            >
              <Mail className="w-3.5 h-3.5" /> Email
            </button>
          </div>

          {quotations.length > 0 && (
            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold text-slate-500">
                  সেভ করা কোটেশন হিস্ট্রি ({quotations.length})
                </div>
                <div className="relative flex-1 max-w-[170px]">
                  <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    value={quoteSearch}
                    onChange={(e) => setQuoteSearch(e.target.value)}
                    placeholder="Ref / নাম..."
                    className="w-full pl-6 pr-2 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                {quotations
                  .filter((q) => {
                    const s = quoteSearch.trim().toLowerCase();
                    if (!s) return true;
                    return [q.refNo, q.custName, q.vehTitle, q.custPhone].some((v) =>
                      (v || '').toLowerCase().includes(s)
                    );
                  })
                  .map((q) => (
                    <div
                      key={q.id}
                      className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1 text-xs"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <div className="font-bold truncate">
                            {q.custName} <span className="font-normal text-slate-500">({q.vehTitle})</span>
                          </div>
                          <div className="text-[10px] font-mono-num text-slate-500">
                            {q.refNo} · {bdt(q.finalTotal)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => loadQuotation(q, false)}
                            className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-semibold"
                            title="কোটেশন লোড করুন"
                          >
                            Load
                          </button>
                          <button
                            type="button"
                            onClick={() => loadQuotation(q, true)}
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-sky-700 hover:bg-sky-800 text-white text-[10px] font-semibold"
                            title="নতুন রিভিশন (-R1/-R2)"
                          >
                            <RotateCcw className="w-2.5 h-2.5" /> Revise
                          </button>
                          {onDeleteQuotation &&
                            (confirmDeleteId === q.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteQuotation(q.id);
                                    setConfirmDeleteId(null);
                                    onToast('কোটেশন মুছে ফেলা হয়েছে।');
                                  }}
                                  className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold"
                                >
                                  হ্যাঁ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 rounded border text-[10px]"
                                >
                                  না
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(q.id)}
                                className="p-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50"
                                title="Delete"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Live OPUS Official Quotation Paper */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-xl bg-gradient-to-r from-emerald-800 via-teal-700 to-blue-900 text-white p-4 text-center">
            <div className="text-xs opacity-90">
              {isCash ? 'নগদ মূল্যে মোট পরিশোধ (Net Cash)' : `প্রতি মাসের কিস্তি (${months} মাস)`}
            </div>
            <div className="text-3xl font-extrabold font-mono-num mt-0.5">
              BDT {formatBdt(isCash ? grandTotal : emiAmt)}
            </div>
            <div className="text-xs opacity-90 mt-1 tabular-nums">
              {isCash
                ? amountWords(grandTotal)
                : `ডাউন পেমেন্ট (${dpPct}%): BDT ${formatBdt(dpAmt)} · মোট মূল্য: BDT ${formatBdt(grandTotal)}`}
            </div>
          </div>

          <div className="overflow-x-auto">
            <div id={paperId} className="opus-paper">
              <div className="opus-hd">
                <div>
                  <div className="opus-logo" style={{ fontSize: '26px' }}>{brands.primary}</div>
                  <div className="opus-sub" style={{ color: '#047857', fontSize: '12px' }}>{brands.secondary}</div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '11px' }}>
                  <div>📞 {profile.phone}</div>
                  <div>✉️ {profile.email}</div>
                  <div>📍 {profile.address}</div>
                </div>
              </div>

              <div style={{ textAlign: 'center', fontWeight: 800, fontSize: '14px', marginBottom: '10px' }}>
                PRICE QUOTATION
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: '10px' }}>
                <span>Date: {qDate}</span>
                <span>Ref. No.: {refNo}</span>
              </div>

              <div style={{ marginBottom: '10px' }}>
                <div><b>To,</b></div>
                <div><b>{custDesig || custName || 'Valued Customer'}</b></div>
                {custName && custDesig && custName !== custDesig && <div>{custName}</div>}
                {custOrg && <div>{custOrg}</div>}
                {custAddr && <div>{custAddr}</div>}
                {custPhone && <div>Phone: {custPhone}</div>}
              </div>

              <div style={{ fontWeight: 800, textDecoration: 'underline', marginBottom: '8px' }}>
                Subject: Price Quotation for Brand-New {vehTitle}
              </div>
              <p style={{ marginBottom: '10px' }}>
                <b>Dear Sir,</b>
                <br />
                With reference to your requirement for the supply of <b>{String(safeQty).padStart(2, '0')}</b> unit of
                Brand-New {vehTitle}, we are pleased to submit our price quotation for your kind consideration. The
                vehicle will be supplied as per the standard specification and terms stated below, subject to vehicle
                availability at the time of order confirmation.
              </p>

              <b>1. VEHICLE DETAILS</b>
              <table className="opus-tbl">
                <tbody>
                  <tr>
                    <th>Parameter</th>
                    <th>Specification</th>
                    <th>Key Detail</th>
                    <th>Specification</th>
                  </tr>
                  <tr>
                    <td><b>Brand / Model</b></td>
                    <td>{vehTitle}</td>
                    <td><b>Seating Capacity</b></td>
                    <td>{activeVeh?.seat || 'Standard'}</td>
                  </tr>
                  <tr>
                    <td><b>Engine</b></td>
                    <td>{activeVeh?.engine || activeVeh?.specs || 'Standard'}</td>
                    <td><b>Max. Power / Torque</b></td>
                    <td>{activeVeh?.power || '—'}</td>
                  </tr>
                  <tr>
                    <td><b>Transmission</b></td>
                    <td>{activeVeh?.trans || 'Manual'}</td>
                    <td><b>Air Conditioning</b></td>
                    <td>{activeVeh?.ac || 'Standard'}</td>
                  </tr>
                  <tr>
                    <td><b>Tyre Size</b></td>
                    <td>{activeVeh?.tyre || '—'}</td>
                    <td><b>Fuel Tank</b></td>
                    <td>{activeVeh?.tank || '—'}</td>
                  </tr>
                  <tr>
                    <td><b>Wheelbase</b></td>
                    <td>{activeVeh?.wb || '—'}</td>
                    <td><b>Ground Clearance</b></td>
                    <td>{activeVeh?.gc || '—'}</td>
                  </tr>
                  <tr>
                    <td><b>Dimensions</b></td>
                    <td>{activeVeh?.dim || '—'}</td>
                    <td><b>Braking</b></td>
                    <td>{activeVeh?.brake || '—'}</td>
                  </tr>
                </tbody>
              </table>

              <b>2. PRICE OFFER</b>
              <table className="opus-tbl">
                <tbody>
                  <tr>
                    <th>Description</th>
                    <th style={{ width: '56px' }}>Qty.</th>
                    <th style={{ width: '150px', textAlign: 'right' }}>Amount (BDT)</th>
                  </tr>
                  <tr>
                    <td>{vehTitle} (Regular Price)</td>
                    <td>{String(safeQty).padStart(2, '0')}</td>
                    <td style={{ textAlign: 'right' }}>{formatBdt(regTotal)}.00</td>
                  </tr>
                  {discTotal > 0 && (
                    <tr>
                      <td>Special Discount</td>
                      <td>—</td>
                      <td style={{ textAlign: 'right' }}>- {formatBdt(discTotal)}.00</td>
                    </tr>
                  )}
                  {extra > 0 && (
                    <tr>
                      <td>Registration / Other Charges</td>
                      <td>—</td>
                      <td style={{ textAlign: 'right' }}>{formatBdt(extra)}.00</td>
                    </tr>
                  )}
                  <tr>
                    <td><b>Final Vehicle Price</b></td>
                    <td />
                    <td className="hl-yellow" style={{ textAlign: 'right' }}>{formatBdt(grandTotal)}.00</td>
                  </tr>
                  {!isCash && months > 0 && (
                    <tr>
                      <td colSpan={2}>
                        <b>Plan:</b> {mode} ({dpPct}% DP: BDT {formatBdt(dpAmt)} · {rate}% Flat{vts ? ' + VTS' : ''})
                      </td>
                      <td style={{ textAlign: 'right' }}><b>EMI: {formatBdt(emiAmt)}/mo</b></td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div style={{ fontWeight: 700, marginBottom: '2px' }}>
                Total Quoted Price: BDT {formatBdt(grandTotal)}.00 ({amountWords(grandTotal)})
              </div>
              <div style={{ fontWeight: 700, marginBottom: '10px' }}>
                Quoted price is INCLUSIVE of applicable VAT & TAX.
              </div>

              <b>3. WARRANTY & FREE SERVICE</b>
              <div style={{ margin: '5px 0 10px 0' }}>
                <div className="hl-yellow" style={{ padding: '3px 6px', marginBottom: '3px' }}>
                  Warranty: {activeVeh?.warranty || 'Standard Manufacturer Warranty'}
                </div>
                <div className="hl-yellow" style={{ padding: '3px 6px' }}>
                  Free Service: {activeVeh?.service || 'Scheduled Free Services Included'}
                </div>
              </div>

              <b>4. COMMERCIAL TERMS & CONDITIONS</b>
              <ol style={{ paddingLeft: '18px', margin: '4px 0 10px 0' }}>
                <li>Delivery: Within 7–15 working days upon receipt of full payment or approved PO and required payment clearance.</li>
                <li>Registration, comprehensive insurance and statutory charges are excluded unless agreed under HB/HP terms. Outside Dhaka Metropolitan Area may attract BDT 10,000.</li>
                <li>Additional accessories or customization will be quoted separately.</li>
                <li>Government taxes, duties or statutory charges changed after quotation date shall apply accordingly.</li>
                <li>Offer validity: {validUntil}, subject to vehicle availability.</li>
              </ol>

              <b>5. PAYMENT</b>
              <p>Payment should be made in favor of <b>{brands.combined}</b> as per agreed payment terms.</p>
              <p style={{ textAlign: 'center', fontStyle: 'italic', margin: '12px 0' }}>
                We look forward to your valued confirmation.
              </p>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <QrCodeCanvas
                    size={62}
                    value={`OPUS QUOTATION\nRef: ${refNo}\nClient: ${custName || 'Customer'}\nModel: ${vehTitle}\nPrice: BDT ${formatBdt(grandTotal)}\nExec: ${profile.name} (${profile.phone})`}
                    alt="Quotation QR"
                  />
                  <div style={{ fontSize: '9px', color: '#475569' }}>
                    <b>Verified Quote QR</b>
                    <br />
                    Scan for summary &amp; sales contact
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <b>{profile.sigName}</b>
                  <br />
                  {profile.sigTitle}
                  <br />
                  <b>{brands.combined}</b>
                </div>
              </div>

              <div className="opus-footer">
                Workshop: {profile.workshop}
                <br />
                VAT Registration Number (BIN): {profile.bin} | Tax Identification Number (TIN): {profile.tin}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface SalesPolicyTabProps {
  onUsePolicyRow: (row: PolicyRow) => void;
}

export const SalesPolicyTab: React.FC<SalesPolicyTabProps> = ({ onUsePolicyRow }) => {
  const [selectedKey, setSelectedKey] = useState<PolicyRow['key']>('star_1t');
  const [esRun, setEsRun] = useState(46844);
  const [esDue, setEsDue] = useState(0);
  const [esPrin, setEsPrin] = useState(950000);

  const filtered = OPUS_POLICY_ROWS.filter((r) => r.key === selectedKey);
  const earlyFee = Math.round(esPrin * 0.02);
  const earlyTotal = esRun + esDue + esPrin + earlyFee;

  const tabs: { key: PolicyRow['key']; label: string }[] = [
    { key: 'star_1t', label: 'Changan Star (1 Ton)' },
    { key: 'vr_28', label: 'FAW Tiger VR-28' },
    { key: 'vr_33', label: 'FAW Tiger VR-33' },
    { key: 'vh_33', label: 'FAW Tiger VH-33' },
  ];

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-blue-900 dark:text-blue-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              OPUS ফাইনাল সেলস পলিসি সার্কুলার (২৫.১১.২৬)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              যেকোনো রো-এর &quot;Use Quote&quot; চাপলে অটোমেটিক কোটেশন ফর্মে মূল্য ও কিস্তি সেট হয়ে যাবে।
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSelectedKey(t.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  selectedKey === t.key
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-2 text-left">সেলস মোড</th>
                <th className="py-2.5 px-2 text-left">ইন্টারেস্ট</th>
                <th className="py-2.5 px-2 text-right">মেয়াদ</th>
                <th className="py-2.5 px-2 text-right">বিক্রয় মূল্য</th>
                <th className="py-2.5 px-2 text-right">ডাউন পেমেন্ট</th>
                <th className="py-2.5 px-2 text-right">মাসিক EMI</th>
                <th className="py-2.5 px-2 text-right">ডিলার / ব্রোকার</th>
                <th className="py-2.5 px-2 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.mode} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-2.5 px-2 font-semibold text-slate-900 dark:text-slate-100">{r.modeName}</td>
                  <td className="py-2.5 px-2">{r.rate}</td>
                  <td className="py-2.5 px-2 text-right tabular-nums">{r.mo}</td>
                  <td className="py-2.5 px-2 text-right tabular-nums">{bdt(r.price)}</td>
                  <td className="py-2.5 px-2 text-right tabular-nums">
                    {bdt(r.dp)} ({r.dpPct}%)
                  </td>
                  <td className="py-2.5 px-2 text-right font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {r.emi ? bdt(r.emi) : 'One-time'}
                  </td>
                  <td className="py-2.5 px-2 text-right tabular-nums">
                    {bdt(r.dealer)} / {bdt(r.broker)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    <button
                      type="button"
                      onClick={() => onUsePolicyRow(r)}
                      className="px-2.5 py-1 text-xs font-semibold rounded-md bg-blue-800 hover:bg-blue-900 text-white whitespace-nowrap"
                    >
                      Use Quote
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <h4 className="text-sm font-bold text-blue-900 dark:text-blue-300">
            Early Settlement 2% Calculator (HP)
          </h4>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Running Month EMI</label>
              <input
                type="number"
                value={esRun}
                onChange={(e) => setEsRun(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Overdue Amount</label>
              <input
                type="number"
                value={esDue}
                onChange={(e) => setEsDue(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Outstanding Principal</label>
              <input
                type="number"
                value={esPrin}
                onChange={(e) => setEsPrin(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
              />
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 p-3 text-xs font-bold tabular-nums space-y-1">
            <div>2% Early Settlement Fee: {bdt(earlyFee)}</div>
            <div className="text-emerald-700 dark:text-emerald-400 text-sm">
              Total Settlement Payable: {bdt(earlyTotal)}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <h4 className="text-sm font-bold text-emerald-800 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            Common Terms & Required Docs (6 Cheques)
          </h4>
          <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed list-disc pl-4">
            <li>
              <b>1st Installment:</b> ডেলিভারির তারিখ থেকে ৪৫ দিন পর প্রথম কিস্তি শুরু হবে।
            </li>
            <li>
              <b>HB / HP সুবিধা:</b> OPUS বহন করবে BRTA রেজিস্ট্রেশন (OPUS নামে), ১ম পক্ষ ইন্স্যুরেন্স, VTS ইনস্টল + ১ম মাসের ফি (২য় মাস থেকে +৳৫০০/মাস)।
            </li>
            <li>
              <b>আবশ্যক:</b> স্বাক্ষরিত MOU + <b>৬টি চেক (৫টি কিস্তির + ১টি সিকিউরিটি চেক)</b>।
            </li>
            <li>
              <b>কাস্টমার ও ২ জন গ্যারান্টার:</b> NID, ছবি, ব্যাংক স্টেটমেন্ট, ট্রেড লাইসেন্স, TIN/BIN ও গ্যারান্টি MOU।
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};
