import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Layers,
  MessageCircle,
  Plus,
  Presentation,
  Printer,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { OPUS_POLICY_ROWS, PROFESSION_OPTIONS } from '../data/defaults';
import { getBrandNames, tr } from '../lib/i18n';
import { bdt, downloadElementAsPdf, downloadWordDoc, waDigits } from '../lib/utils';
import { CompetitorEntry, Customer, Lang, UserProfile, Vehicle } from '../types';

interface SalesIntelligenceTabProps {
  lang: Lang;
  profile: UserProfile;
  vehicles: Vehicle[];
  competitors: CompetitorEntry[];
  customers: Customer[];
  initialSubTab?: 'competitors' | 'roi' | 'eligibility' | 'ai';
  onSaveCompetitor: (c: CompetitorEntry, isNew: boolean) => Promise<void>;
  onDeleteCompetitor: (id: string) => Promise<void>;
  onOpenCompetitorPpt: (competitorId?: string) => void;
  onPrintNodeById: (elementId: string) => void;
  onToast: (msg: string) => void;
}

interface FleetLine {
  id: string;
  vehId: string;
  qty: number;
  unitPrice: number;
  discountPerUnit: number;
}

const OBJECTION_PRESETS = [
  'দাম একটু বেশি মনে হচ্ছে, ক্যাশে আর কত কম হবে?',
  'চায়না গাড়ির পার্টস ও সার্ভিস কোথায় পাবো?',
  'আমার ক্যাশ কম, ৩০% ডাউন পেমেন্টে কি কিস্তি হবে?',
  'রিকন্ডিশন্ড Hiace না নিয়ে Changan V5/V7 কেন নেবো?',
];

export const SalesIntelligenceTab: React.FC<SalesIntelligenceTabProps> = ({
  lang,
  profile,
  vehicles,
  competitors,
  customers,
  initialSubTab = 'competitors',
  onSaveCompetitor,
  onDeleteCompetitor,
  onOpenCompetitorPpt,
  onPrintNodeById,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'competitors' | 'roi' | 'eligibility' | 'ai'>(initialSubTab);
  const brands = getBrandNames(profile);

  // ---------------- 1. COMPETITOR FORM & AI AUTO-FILL ----------------
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [ourVehId, setOurVehId] = useState<string>(vehicles[0]?.id || '');
  const [compBrand, setCompBrand] = useState('');
  const [compModel, setCompModel] = useState('');
  const [compPrice, setCompPrice] = useState('1650000');
  const [compEngine, setCompEngine] = useState('');
  const [compPayload, setCompPayload] = useState('');
  const [compFuel, setCompFuel] = useState('');
  const [compWarranty, setCompWarranty] = useState('');
  const [compEmi, setCompEmi] = useState('Bank Loan 13-15% (No 0% Hybrid)');
  const [compWeaknessesText, setCompWeaknessesText] = useState('');
  const [ourAdvantageText, setOurAdvantageText] = useState('');
  const [bossSummaryPoint, setBossSummaryPoint] = useState('');
  const [aiCompBusy, setAiCompBusy] = useState(false);

  const selectedOurVeh = useMemo(
    () => vehicles.find((v) => v.id === ourVehId) || vehicles[0],
    [vehicles, ourVehId]
  );

  const resetCompForm = () => {
    setEditingCompId(null);
    setCompBrand('');
    setCompModel('');
    setCompPrice('1650000');
    setCompEngine('');
    setCompPayload('');
    setCompFuel('');
    setCompWarranty('');
    setCompEmi('Bank Loan 13-15% (No 0% Hybrid)');
    setCompWeaknessesText('');
    setOurAdvantageText('');
    setBossSummaryPoint('');
  };

  const loadCompIntoForm = (c: CompetitorEntry) => {
    setEditingCompId(c.id);
    setOurVehId(c.ourVehId || vehicles[0]?.id || '');
    setCompBrand(c.compBrand);
    setCompModel(c.compModel);
    setCompPrice(String(c.compPrice || 0));
    setCompEngine(c.compEngine || '');
    setCompPayload(c.compPayload || '');
    setCompFuel(c.compFuel || '');
    setCompWarranty(c.compWarranty || '');
    setCompEmi(c.compEmi || '');
    setCompWeaknessesText((c.compWeaknesses || []).join('\n'));
    setOurAdvantageText((c.ourAdvantage || []).join('\n'));
    setBossSummaryPoint(c.bossSummaryPoint || '');
  };

  const handleAiFillCompetitor = async () => {
    if (!compBrand.trim() || !compModel.trim()) {
      onToast(tr(lang, 'আগে কম্পিটিটর ব্র্যান্ড ও মডেল লিখুন।', 'Enter Competitor Brand & Model first.'));
      return;
    }
    setAiCompBusy(true);
    try {
      const resp = await fetch('/api/ai/competitor-battle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ourVehicle: selectedOurVeh ? `${selectedOurVeh.name} ${selectedOurVeh.model}` : 'FAW / Changan',
          competitorBrand: compBrand.trim(),
          competitorModel: compModel.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI analysis failed');
      const digits = String(data.compPrice || '').replace(/[^\d]/g, '');
      if (digits.length >= 6) setCompPrice(digits.slice(0, 8));
      if (data.compEngine) setCompEngine(String(data.compEngine));
      if (data.compPayload) setCompPayload(String(data.compPayload));
      if (data.compFuel) setCompFuel(String(data.compFuel));
      if (data.compWarranty) setCompWarranty(String(data.compWarranty));
      if (data.compWeaknesses) {
        setCompWeaknessesText(String(data.compWeaknesses).replace(/;\s*/g, '\n'));
      }
      if (data.ourAdvantage) {
        setOurAdvantageText(String(data.ourAdvantage).replace(/;\s*/g, '\n'));
      }
      if (data.bossSummaryPoint) setBossSummaryPoint(String(data.bossSummaryPoint));
      onToast(tr(lang, 'AI কম্পিটিটর ডেটা অটো-ফিল হয়েছে!', 'AI auto-filled competitor comparison!'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI error';
      onToast(`AI Error: ${msg}`);
    } finally {
      setAiCompBusy(false);
    }
  };

  const handleSubmitCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compBrand.trim() || !compModel.trim()) {
      onToast(tr(lang, 'কম্পিটিটর ব্র্যান্ড ও মডেল আবশ্যক।', 'Competitor brand and model required.'));
      return;
    }
    const isNew = !editingCompId;
    const entry: CompetitorEntry = {
      id: editingCompId || `comp_${Date.now()}`,
      ourVehId: selectedOurVeh?.id || ourVehId,
      ourVehName: selectedOurVeh ? `${selectedOurVeh.name} ${selectedOurVeh.model}` : 'FAW / Changan',
      compBrand: compBrand.trim().slice(0, 120),
      compModel: compModel.trim().slice(0, 160),
      compPrice: Number(compPrice) || 0,
      compEngine: compEngine.trim().slice(0, 220),
      compPayload: compPayload.trim().slice(0, 120),
      compFuel: compFuel.trim().slice(0, 180),
      compWarranty: compWarranty.trim().slice(0, 180),
      compEmi: compEmi.trim().slice(0, 180),
      compWeaknesses: compWeaknessesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10),
      ourAdvantage: ourAdvantageText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10),
      bossSummaryPoint: bossSummaryPoint.trim().slice(0, 600),
    };
    await onSaveCompetitor(entry, isNew);
    resetCompForm();
    onToast(
      tr(
        lang,
        'কম্পিটিটর ব্যাটলকার্ড সেভ হয়েছে — PPT স্লাইডে এখন ১ ক্লিকে দেখাতে পারবেন!',
        'Competitor battlecard saved and ready in 1-Click PPT!'
      )
    );
  };

  // ---------------- 2. ROI & COMMISSION CALCULATOR ----------------
  const [roiVehId, setRoiVehId] = useState<string>(vehicles[0]?.id || '');
  const [roiScheme, setRoiScheme] = useState<'CASH' | 'HB_18' | 'HB_24' | 'HP_36'>('HB_24');
  const [dailyTripIncome, setDailyTripIncome] = useState(5500);
  const [workingDays, setWorkingDays] = useState(25);
  const [driverSalary, setDriverSalary] = useState(24000);
  const [dailyFuelMisc, setDailyFuelMisc] = useState(1400);

  const roiVeh = useMemo(
    () => vehicles.find((v) => v.id === roiVehId) || vehicles[0],
    [vehicles, roiVehId]
  );

  const roiCalc = useMemo(() => {
    const price = roiScheme === 'CASH' ? roiVeh?.cashPrice || 0 : roiVeh?.instPrice || roiVeh?.askPrice || 0;
    let dp = price;
    let emi = 0;
    if (roiScheme === 'HB_18') {
      dp = Math.round(price * 0.4);
      emi = Math.round((price - dp) / 18);
    } else if (roiScheme === 'HB_24') {
      dp = Math.round(price * 0.4);
      emi = Math.round((price - dp) / 24);
    } else if (roiScheme === 'HP_36') {
      dp = Math.round(price * 0.2);
      const loan = price - dp;
      emi = Math.round((loan + loan * 0.12 * 3) / 36);
    }
    const monthlyGross = dailyTripIncome * workingDays;
    const monthlyFuel = dailyFuelMisc * workingDays;
    const totalOutflow = emi + driverSalary + monthlyFuel;
    const netProfit = monthlyGross - totalOutflow;
    const cashProfitWithoutEmi = monthlyGross - (driverSalary + monthlyFuel);
    const breakEvenMonths = cashProfitWithoutEmi > 0 ? Math.ceil(dp / cashProfitWithoutEmi) : 0;
    return { price, dp, emi, monthlyGross, monthlyFuel, totalOutflow, netProfit, breakEvenMonths };
  }, [roiVeh, roiScheme, dailyTripIncome, workingDays, driverSalary, dailyFuelMisc]);

  // Commission Estimator
  const [commPolicyIdx, setCommPolicyIdx] = useState(0);
  const [commUnits, setCommUnits] = useState(2);
  const [brokerSharePct, setBrokerSharePct] = useState(30);
  const [bonusPerUnit, setBonusPerUnit] = useState(10000);
  const selectedPolicy = OPUS_POLICY_ROWS[commPolicyIdx] || OPUS_POLICY_ROWS[0];
  const commResult = useMemo(() => {
    const dealerMarginTotal = selectedPolicy.dealer * commUnits;
    const brokerFeeTotal = selectedPolicy.broker * commUnits;
    const execCommission = Math.round((selectedPolicy.broker * (100 - brokerSharePct)) / 100) * commUnits;
    const targetBonus = commUnits >= 2 ? bonusPerUnit * commUnits : 0;
    return {
      dealerMarginTotal,
      brokerFeeTotal,
      execCommission,
      targetBonus,
      totalTakeHome: execCommission + targetBonus,
    };
  }, [selectedPolicy, commUnits, brokerSharePct, bonusPerUnit]);

  // ---------------- 3. LOAN ELIGIBILITY & FLEET PROPOSAL ----------------
  const [eligName, setEligName] = useState('');
  const [eligPhone, setEligPhone] = useState('');
  const [eligProf, setEligProf] = useState(PROFESSION_OPTIONS[2]);
  const [eligIncome, setEligIncome] = useState(140000);
  const [eligDp, setEligDp] = useState(650000);
  const [eligVehId, setEligVehId] = useState(vehicles[0]?.id || '');
  const eligVeh = useMemo(
    () => vehicles.find((v) => v.id === eligVehId) || vehicles[0],
    [vehicles, eligVehId]
  );
  const eligResult = useMemo(() => {
    const price = eligVeh?.instPrice || eligVeh?.askPrice || 1550000;
    const dpPct = price > 0 ? Math.round((eligDp / price) * 100) : 0;
    const estimated24mEmi = Math.round(Math.max(0, price - eligDp) / 24);
    const ratio = eligIncome > 0 ? estimated24mEmi / eligIncome : 1;
    let tier: 'HIGH' | 'MEDIUM' | 'LOW' = 'MEDIUM';
    if (dpPct >= 35 && ratio <= 0.65) tier = 'HIGH';
    else if (dpPct < 20 || ratio > 0.85) tier = 'LOW';

    const docsRequired = [
      'Applicant NID Copy + 2 Passport Photos',
      eligProf === 'কর্পোরেট'
        ? 'Company Trade License, TIN, Bank Solvency & Board Resolution'
        : 'Valid Trade License / Business Proof (or Fleet Ownership Proof)',
      'Last 6 Months Bank Statement',
      'Guarantor NID + Income/Asset Proof (1–2 Guarantors)',
      'Security Cheques & Utility Bill Copy',
    ];
    return { price, dpPct, estimated24mEmi, tier, docsRequired };
  }, [eligVeh, eligDp, eligIncome, eligProf]);

  // Fleet Proposal
  const [fleetClient, setFleetClient] = useState('');
  const [fleetAttn, setFleetAttn] = useState('Head of Logistics / Managing Director');
  const [fleetTerms, setFleetTerms] = useState(
    'Delivery within 3–5 working days from PO/DP. Includes Free Scheduled Services at Mirpur Kalshi Workshop & Priority Corporate Parts Support.'
  );
  const [fleetLines, setFleetLines] = useState<FleetLine[]>([
    {
      id: 'fl_1',
      vehId: vehicles[0]?.id || '',
      qty: 2,
      unitPrice: vehicles[0]?.askPrice || 1550000,
      discountPerUnit: 100000,
    },
  ]);

  const fleetTotals = useMemo(() => {
    let gross = 0;
    let totalDisc = 0;
    let totalUnits = 0;
    for (const ln of fleetLines) {
      gross += ln.unitPrice * ln.qty;
      totalDisc += ln.discountPerUnit * ln.qty;
      totalUnits += ln.qty;
    }
    return { gross, totalDisc, net: gross - totalDisc, totalUnits };
  }, [fleetLines]);

  // ---------------- 4. AI REPLY, MEDIA KIT & CEO APPROVAL MEMO ----------------
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiVehModel, setAiVehModel] = useState(
    vehicles[0] ? `${vehicles[0].name} ${vehicles[0].model}` : 'FAW Tiger VR 28'
  );
  const [aiReplyLang, setAiReplyLang] = useState<'bn' | 'en'>(lang);
  const [aiBudget, setAiBudget] = useState('');
  const [aiReplyText, setAiReplyText] = useState('');
  const [aiReplyBusy, setAiReplyBusy] = useState(false);

  const [memoCust, setMemoCust] = useState('');
  const [memoVehId, setMemoVehId] = useState(vehicles[0]?.id || '');
  const [memoProposedDisc, setMemoProposedDisc] = useState(125000);
  const [memoScheme, setMemoScheme] = useState('Cash Closing / Fleet Special Approval');
  const [memoReason, setMemoReason] = useState(
    'Competitor price match + ready booking cheque today. Seeking Management approval.'
  );
  const memoVeh = useMemo(
    () => vehicles.find((v) => v.id === memoVehId) || vehicles[0],
    [vehicles, memoVehId]
  );
  const memoAsk = memoVeh?.askPrice || 0;
  const memoNetPrice = Math.max(0, memoAsk - memoProposedDisc);

  const handleGenerateAiReply = async () => {
    if (!aiQuestion.trim()) {
      onToast(tr(lang, 'কাস্টমারের প্রশ্ন বা অবজেকশন লিখুন।', 'Enter customer question first.'));
      return;
    }
    setAiReplyBusy(true);
    try {
      const resp = await fetch('/api/ai/sales-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerQuestion: aiQuestion.trim(),
          vehicleModel: aiVehModel,
          language: aiReplyLang,
          brandContext: brands.combined,
          customerBudget: aiBudget,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI reply failed');
      setAiReplyText(data.reply || '');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI error';
      onToast(`AI Reply Error: ${msg}`);
    } finally {
      setAiReplyBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation Header */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            {
              key: 'competitors' as const,
              label: tr(lang, 'কম্পিটিটর ও ব্যাটলকার্ড', 'Competitors & Battlecards'),
              icon: <Award className="w-3.5 h-3.5" />,
            },
            {
              key: 'roi' as const,
              label: tr(lang, 'ROI ও কমিশন ক্যালকুলেটর', 'ROI & Commission'),
              icon: <TrendingUp className="w-3.5 h-3.5" />,
            },
            {
              key: 'eligibility' as const,
              label: tr(lang, 'লোন চেকার ও ফ্লিট প্রপোজাল', 'Loan & Fleet Proposal'),
              icon: <Layers className="w-3.5 h-3.5" />,
            },
            {
              key: 'ai' as const,
              label: tr(lang, 'AI পিচ, মিডিয়া ও বস এপ্রুভাল', 'AI Pitch, Media & Approval'),
              icon: <Sparkles className="w-3.5 h-3.5" />,
            },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                subTab === tab.key
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onOpenCompetitorPpt(competitors[0]?.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm whitespace-nowrap"
        >
          <Presentation className="w-3.5 h-3.5" />
          {tr(lang, '১-ক্লিক কম্পিটিটর PPT', '1-Click Competitor PPT')}
        </button>
      </div>

      {/* ================= SUB-TAB 1: COMPETITOR BATTLECARDS ================= */}
      {subTab === 'competitors' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Battlecards List */}
          <div className="lg:col-span-7 space-y-3">
            {competitors.map((c) => {
              const ourVeh =
                vehicles.find((v) => v.id === c.ourVehId) ||
                vehicles.find((v) =>
                  `${v.name} ${v.model}`.toLowerCase().includes(c.ourVehName.toLowerCase())
                );
              const cashDiff = ourVeh ? c.compPrice - ourVeh.cashPrice : 0;
              return (
                <div
                  key={c.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                        {c.ourVehName}  vs  {c.compBrand}
                      </div>
                      <h3 className="text-sm font-extrabold">{c.compModel}</h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenCompetitorPpt(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold"
                      >
                        <Presentation className="w-3 h-3" /> PPT দেখান
                      </button>
                      <button
                        type="button"
                        onClick={() => loadCompIntoForm(c)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCompetitor(c.id)}
                        className="p-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900">
                      <div className="text-[10px] text-slate-500">Our Cash / Ask</div>
                      <div className="font-bold font-mono-num text-emerald-700 dark:text-emerald-300">
                        {ourVeh ? bdt(ourVeh.cashPrice) : '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                      <div className="text-[10px] text-slate-500">Competitor Price</div>
                      <div className="font-bold font-mono-num text-rose-700 dark:text-rose-300">
                        {bdt(c.compPrice)}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                      <div className="text-[10px] text-slate-500">Client Savings</div>
                      <div className="font-bold font-mono-num text-amber-700 dark:text-amber-300">
                        {cashDiff > 0 ? `+${bdt(cashDiff)}` : 'Better Terms'}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                    <div className="space-y-1">
                      <div className="font-bold text-emerald-700 dark:text-emerald-400">Why OPUS Wins:</div>
                      {c.ourAdvantage.slice(0, 3).map((adv, idx) => (
                        <div key={idx} className="flex items-start gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{adv}</span>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1">
                      <div className="font-bold text-rose-600 dark:text-rose-400">Competitor Gaps:</div>
                      {c.compWeaknesses.slice(0, 3).map((w, idx) => (
                        <div key={idx} className="flex items-start gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {c.bossSummaryPoint && (
                    <div className="text-[11px] px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                      <b>Boss Summary:</b> {c.bossSummaryPoint}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right: Competitor Add / Edit + AI Auto-Fill Form */}
          <form
            onSubmit={handleSubmitCompetitor}
            className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 h-fit lg:sticky lg:top-20"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-emerald-600" />
                {editingCompId
                  ? tr(lang, 'কম্পিটিটর আপডেট করুন', 'Edit Competitor Card')
                  : tr(lang, 'নতুন কম্পিটিটর যোগ করুন', 'Add New Competitor')}
              </h3>
              {editingCompId && (
                <button
                  type="button"
                  onClick={resetCompForm}
                  className="text-[11px] px-2 py-1 rounded border border-slate-200 dark:border-slate-700"
                >
                  New
                </button>
              )}
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold mb-1 text-[11px]">
                  {tr(lang, 'আমাদের গাড়ি নির্বাচন করুন', 'Our FAW / Changan Vehicle')}
                </label>
                <select
                  value={ourVehId}
                  onChange={(e) => setOurVehId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.model} ({bdt(v.cashPrice)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Competitor Brand *</label>
                  <input
                    value={compBrand}
                    onChange={(e) => setCompBrand(e.target.value)}
                    placeholder="e.g. Tata / JAC / Eicher"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Competitor Model *</label>
                  <input
                    value={compModel}
                    onChange={(e) => setCompModel(e.target.value)}
                    placeholder="e.g. Tata LPT 709 EX"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleAiFillCompetitor}
                disabled={aiCompBusy}
                className="w-full py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-bold flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiCompBusy
                  ? tr(lang, 'AI বিশ্লেষণ করছে...', 'Analyzing Competitor...')
                  : tr(lang, 'AI দিয়ে সব তথ্য অটো-ফিল করুন', 'AI Auto-Fill Competitor Specs & Pitches')}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Competitor Price (৳)</label>
                  <input
                    type="number"
                    value={compPrice}
                    onChange={(e) => setCompPrice(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Payload / Seats</label>
                  <input
                    value={compPayload}
                    onChange={(e) => setCompPayload(e.target.value)}
                    placeholder="e.g. 2.5 Ton / 11 Seat"
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Engine &amp; Power</label>
                  <input
                    value={compEngine}
                    onChange={(e) => setCompEngine(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Warranty</label>
                  <input
                    value={compWarranty}
                    onChange={(e) => setCompWarranty(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[11px]">Competitor EMI / Loan Terms</label>
                <input
                  value={compEmi}
                  onChange={(e) => setCompEmi(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[11px]">
                  Competitor Weaknesses (প্রতি লাইনে ১টি পয়েন্ট)
                </label>
                <textarea
                  rows={3}
                  value={compWeaknessesText}
                  onChange={(e) => setCompWeaknessesText(e.target.value)}
                  placeholder="দাম বেশি&#10;০% Hybrid কিস্তি নেই"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[11px]">
                  Why OPUS Wins (প্রতি লাইনে ১টি পয়েন্ট)
                </label>
                <textarea
                  rows={3}
                  value={ourAdvantageText}
                  onChange={(e) => setOurAdvantageText(e.target.value)}
                  placeholder="৳১ লক্ষ ক্যাশ ডিসকাউন্ট&#10;৪-৬টি ফ্রি সার্ভিস"
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[11px]">Boss 1-Line Highlight</label>
                <input
                  value={bossSummaryPoint}
                  onChange={(e) => setBossSummaryPoint(e.target.value)}
                  placeholder="Why Management should back this pitch..."
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
              >
                {tr(lang, 'সেভ করুন এবং PPT-তে যুক্ত করুন', 'Save Battlecard to Cloud & PPT')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= SUB-TAB 2: VEHICLE ROI & COMMISSION ================= */}
      {subTab === 'roi' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Vehicle ROI & Profit Estimator */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  {tr(lang, 'কাস্টমার গাড়ি ROI ও মাসিক নিট লাভ ক্যালকুলেটর', 'Customer Vehicle ROI & Monthly Profit')}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {tr(lang, 'ক্রেতাকে দেখান কিস্তি ও তেল-ড্রাইভার খরচ বাদে কত লাভ থাকে', 'Show buyer monthly net income after EMI & running costs')}
                </p>
              </div>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `*${roiVeh?.name} ${roiVeh?.model} — Monthly Profit Estimate*\nPrice (${roiScheme}): ${bdt(roiCalc.price)}\nDown Payment: ${bdt(roiCalc.dp)} | Monthly EMI: ${bdt(roiCalc.emi)}\nEst. Monthly Gross Trip Income: ${bdt(roiCalc.monthlyGross)}\nDriver + Fuel Expense: ${bdt(driverSalary + roiCalc.monthlyFuel)}\n✅ *Net Monthly Profit: ${bdt(roiCalc.netProfit)}*\nDP Recovery: ~${roiCalc.breakEvenMonths} months`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
              </a>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Vehicle Model</label>
                <select
                  value={roiVehId}
                  onChange={(e) => setRoiVehId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.model}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Purchase Mode</label>
                <select
                  value={roiScheme}
                  onChange={(e) => setRoiScheme(e.target.value as typeof roiScheme)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="HB_24">0% Hybrid 24m (40% DP)</option>
                  <option value="HB_18">0% Hybrid 18m (40% DP)</option>
                  <option value="HP_36">Installment 36m (20% DP, 12%)</option>
                  <option value="CASH">Full Cash (৳1L Disc.)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Daily Gross Trip Income (৳)</label>
                <input
                  type="number"
                  value={dailyTripIncome}
                  onChange={(e) => setDailyTripIncome(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Active Days / Month</label>
                <input
                  type="number"
                  value={workingDays}
                  onChange={(e) => setWorkingDays(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Driver + Helper Salary (৳/mo)</label>
                <input
                  type="number"
                  value={driverSalary}
                  onChange={(e) => setDriverSalary(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Fuel + Toll + Maint (৳/day)</label>
                <input
                  type="number"
                  value={dailyFuelMisc}
                  onChange={(e) => setDailyFuelMisc(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">Gross Income</div>
                <b className="font-mono-num text-sm">{bdt(roiCalc.monthlyGross)}</b>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">Monthly EMI</div>
                <b className="font-mono-num text-sm text-amber-600">{bdt(roiCalc.emi)}</b>
              </div>
              <div
                className={`p-2.5 rounded-lg border ${
                  roiCalc.netProfit >= 0
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 border-rose-200'
                }`}
              >
                <div className="text-[10px] text-slate-500">Net Profit / Mo</div>
                <b
                  className={`font-mono-num text-sm ${
                    roiCalc.netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700'
                  }`}
                >
                  {bdt(roiCalc.netProfit)}
                </b>
              </div>
              <div className="p-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800">
                <div className="text-[10px] text-slate-500">DP Recovery</div>
                <b className="font-mono-num text-sm text-sky-700 dark:text-sky-300">
                  {roiCalc.breakEvenMonths} mo
                </b>
              </div>
            </div>
          </div>

          {/* Sales Commission & Target Bonus Calculator */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-rose-600" />
                {tr(lang, 'সেলস কমিশন, ব্রোকার শেয়ার ও টার্গেট বোনাস হিসাব', 'Commission, Broker Share & Bonus')}
              </h3>
              <p className="text-[11px] text-slate-500">
                OPUS ডিলার/ব্রোকার পলিসি অনুযায়ী আপনার মাসিক কমিশন ও টার্গেট বোনাস হিসাব করুন
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold mb-1">OPUS Policy Scheme</label>
                <select
                  value={commPolicyIdx}
                  onChange={(e) => setCommPolicyIdx(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {OPUS_POLICY_ROWS.map((row, i) => (
                    <option key={`${row.key}_${row.mode}`} value={i}>
                      {row.name} — {row.modeName} (Dealer: {bdt(row.dealer)}, Broker: {bdt(row.broker)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Units Sold (This Month)</label>
                <input
                  type="number"
                  min={1}
                  value={commUnits}
                  onChange={(e) => setCommUnits(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Broker / Media Share (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={brokerSharePct}
                  onChange={(e) => setBrokerSharePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold mb-1">
                  Target Achievement Bonus / Unit (if ≥ 2 units)
                </label>
                <input
                  type="number"
                  value={bonusPerUnit}
                  onChange={(e) => setBonusPerUnit(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">Dealer Margin Pool</div>
                <b className="font-mono-num text-sm">{bdt(commResult.dealerMarginTotal)}</b>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] text-slate-500">Max Broker Budget</div>
                <b className="font-mono-num text-sm">{bdt(commResult.brokerFeeTotal)}</b>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <div className="text-[10px] text-slate-500">Target Bonus</div>
                <b className="font-mono-num text-sm text-amber-700 dark:text-amber-300">
                  {bdt(commResult.targetBonus)}
                </b>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <div className="text-[10px] text-slate-500">Net Take-Home</div>
                <b className="font-mono-num text-sm text-emerald-700 dark:text-emerald-300">
                  {bdt(commResult.totalTakeHome)}
                </b>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 3: LOAN ELIGIBILITY & FLEET PROPOSAL ================= */}
      {subTab === 'eligibility' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Loan / EMI Eligibility Checker */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-600" />
              {tr(lang, 'কিস্তি / লোন যোগ্যতা ও ডকুমেন্টস চেকার', 'Loan Eligibility & Document Checklist')}
            </h3>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <input
                value={eligName}
                onChange={(e) => setEligName(e.target.value)}
                placeholder="Customer Name"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={eligPhone}
                onChange={(e) => setEligPhone(e.target.value)}
                placeholder="WhatsApp Mobile"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <select
                value={eligProf}
                onChange={(e) => setEligProf(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {PROFESSION_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={eligVehId}
                onChange={(e) => setEligVehId(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} {v.model}
                  </option>
                ))}
              </select>
              <div>
                <label className="block text-[10px] font-semibold mb-1">Monthly Income (৳)</label>
                <input
                  type="number"
                  value={eligIncome}
                  onChange={(e) => setEligIncome(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold mb-1">Ready Down Payment (৳)</label>
                <input
                  type="number"
                  value={eligDp}
                  onChange={(e) => setEligDp(Number(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
              </div>
            </div>

            <div
              className={`p-3 rounded-xl border text-xs ${
                eligResult.tier === 'HIGH'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-900 dark:text-emerald-200'
                  : eligResult.tier === 'MEDIUM'
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-900 dark:text-amber-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-900 dark:text-rose-200'
              }`}
            >
              <div className="font-extrabold">
                Eligibility:{' '}
                {eligResult.tier === 'HIGH'
                  ? 'FAST APPROVAL (0% Hybrid Ready)'
                  : eligResult.tier === 'MEDIUM'
                  ? 'ELIGIBLE WITH GUARANTOR'
                  : 'NEEDS HIGHER DOWN PAYMENT (≥20–30%)'}
              </div>
              <div className="text-[11px] mt-0.5 font-mono-num">
                DP: {eligResult.dpPct}% · Est. 24m EMI: {bdt(eligResult.estimated24mEmi)}
              </div>
            </div>

            <div className="space-y-1 text-[11px]">
              <div className="font-bold">Required Document Checklist:</div>
              {eligResult.docsRequired.map((d, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{d}</span>
                </div>
              ))}
            </div>

            <a
              href={`https://wa.me/${waDigits(eligPhone)}?text=${encodeURIComponent(
                `আসসালামু আলাইকুম ${eligName || 'স্যার'}, আপনার *${eligVeh?.name} ${eligVeh?.model}* কিস্তি অনুমোদনের জন্য নিচের ডকুমেন্টসগুলো প্রস্তুত রাখুন:\n${eligResult.docsRequired.map((d, i) => `${i + 1}. ${d}`).join('\n')}\n\n${profile.name} (${profile.phone})`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" /> {tr(lang, 'ডকুমেন্ট লিস্ট WhatsApp পাঠান', 'Send Doc List on WhatsApp')}
            </a>
          </div>

          {/* Corporate Fleet Multi-Vehicle Proposal Generator */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-sky-600" />
                {tr(lang, 'কর্পোরেট ফ্লিট মাল্টি-গাড়ি প্রপোজাল', 'Corporate Fleet Multi-Vehicle Proposal')}
              </h3>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await downloadElementAsPdf('fleetProposalPaper', 'OPUS_Fleet_Proposal');
                    if (ok) onToast(tr(lang, 'PDF ফাইল ডাউনলোড হয়েছে!', 'PDF downloaded!'));
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold"
                >
                  <Download className="w-3 h-3" /> PDF ফাইল
                </button>
                <button
                  type="button"
                  onClick={() => onPrintNodeById('fleetProposalPaper')}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                >
                  <Printer className="w-3 h-3" /> PDF প্রিন্ট
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const html = document.getElementById('fleetProposalPaper')?.innerHTML || '';
                    downloadWordDoc(html, 'OPUS_Fleet_Proposal');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold"
                >
                  <FileText className="w-3 h-3" /> Word (.doc)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <input
                value={fleetClient}
                onChange={(e) => setFleetClient(e.target.value)}
                placeholder="Corporate Client / Group Name"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={fleetAttn}
                onChange={(e) => setFleetAttn(e.target.value)}
                placeholder="Attention / Designation"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="space-y-2">
              {fleetLines.map((ln) => (
                <div key={ln.id} className="grid grid-cols-12 gap-1.5 text-xs items-center">
                  <select
                    value={ln.vehId}
                    onChange={(e) => {
                      const v = vehicles.find((x) => x.id === e.target.value);
                      setFleetLines((prev) =>
                        prev.map((row) =>
                          row.id === ln.id
                            ? { ...row, vehId: e.target.value, unitPrice: v?.askPrice || row.unitPrice }
                            : row
                        )
                      );
                    }}
                    className="col-span-5 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} {v.model}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={ln.qty}
                    onChange={(e) =>
                      setFleetLines((prev) =>
                        prev.map((r) => (r.id === ln.id ? { ...r, qty: Math.max(1, Number(e.target.value) || 1) } : r))
                      )
                    }
                    className="col-span-2 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                    title="Qty"
                  />
                  <input
                    type="number"
                    value={ln.discountPerUnit}
                    onChange={(e) =>
                      setFleetLines((prev) =>
                        prev.map((r) =>
                          r.id === ln.id ? { ...r, discountPerUnit: Number(e.target.value) || 0 } : r
                        )
                      )
                    }
                    className="col-span-4 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                    title="Discount/unit"
                  />
                  <button
                    type="button"
                    onClick={() => setFleetLines((prev) => prev.filter((r) => r.id !== ln.id))}
                    className="col-span-1 p-1.5 text-rose-600"
                    disabled={fleetLines.length <= 1}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setFleetLines((prev) => [
                    ...prev,
                    {
                      id: `fl_${Date.now()}`,
                      vehId: vehicles[0]?.id || '',
                      qty: 1,
                      unitPrice: vehicles[0]?.askPrice || 1550000,
                      discountPerUnit: 100000,
                    },
                  ])
                }
                className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Another Model Line
              </button>
            </div>

            <textarea
              rows={2}
              value={fleetTerms}
              onChange={(e) => setFleetTerms(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />

            {/* Printable Corporate Fleet Proposal Preview */}
            <div
              id="fleetProposalPaper"
              className="report-paper p-4 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs space-y-3"
            >
              <div className="flex justify-between items-start border-b-2 border-[#0b1f3b] pb-2">
                <div>
                  <div className="font-black text-sm text-[#0b1f3b]">{brands.primary}</div>
                  <div className="text-[10px] font-bold text-emerald-700">{brands.secondary}</div>
                </div>
                <div className="text-right text-[11px]">
                  <b>CORPORATE FLEET PROPOSAL</b>
                  <div>Date: {new Date().toLocaleDateString('en-GB')}</div>
                </div>
              </div>
              <div>
                <b>To:</b> {fleetAttn} — <b>{fleetClient || 'Valued Corporate Client'}</b>
              </div>
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 p-1.5 text-left">Vehicle Model</th>
                    <th className="border border-slate-300 p-1.5 text-center">Qty</th>
                    <th className="border border-slate-300 p-1.5 text-right">Unit Price</th>
                    <th className="border border-slate-300 p-1.5 text-right">Corp. Disc/Unit</th>
                    <th className="border border-slate-300 p-1.5 text-right">Net Total</th>
                  </tr>
                </thead>
                <tbody>
                  {fleetLines.map((ln) => {
                    const v = vehicles.find((x) => x.id === ln.vehId);
                    const rowNet = (ln.unitPrice - ln.discountPerUnit) * ln.qty;
                    return (
                      <tr key={ln.id}>
                        <td className="border border-slate-300 p-1.5 font-semibold">
                          {v ? `${v.name} ${v.model}` : 'Vehicle'}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-center font-mono-num">{ln.qty}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono-num">{bdt(ln.unitPrice)}</td>
                        <td className="border border-slate-300 p-1.5 text-right font-mono-num">
                          {bdt(ln.discountPerUnit)}
                        </td>
                        <td className="border border-slate-300 p-1.5 text-right font-bold font-mono-num">
                          {bdt(rowNet)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="flex justify-between items-center font-bold bg-emerald-50 p-2 rounded border border-emerald-200">
                <span>Total Units: {fleetTotals.totalUnits}</span>
                <span>Total Fleet Savings: {bdt(fleetTotals.totalDisc)}</span>
                <span className="text-sm text-emerald-800 font-mono-num">Net Payable: {bdt(fleetTotals.net)}</span>
              </div>
              <div className="text-[11px] text-slate-600">{fleetTerms}</div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 4: AI SALES REPLY, MEDIA KIT & CEO APPROVAL MEMO ================= */}
      {subTab === 'ai' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* AI Sales Reply & Objection Pitch Generator */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-extrabold flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2">
                <Sparkles className="w-4 h-4 text-sky-600" />
                {tr(lang, 'AI কাস্টমার রিপ্লাই ও অবজেকশন উত্তর জেনারেটর', 'AI Customer Objection & Reply Writer')}
              </h3>

              <div className="flex flex-wrap gap-1.5">
                {OBJECTION_PRESETS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setAiQuestion(q)}
                    className="px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 text-[11px] font-medium"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <select
                  value={aiVehModel}
                  onChange={(e) => setAiVehModel(e.target.value)}
                  className="col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={`${v.name} ${v.model}`}>
                      {v.name} {v.model}
                    </option>
                  ))}
                </select>
                <select
                  value={aiReplyLang}
                  onChange={(e) => setAiReplyLang(e.target.value as 'bn' | 'en')}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="bn">বাংলা রিপ্লাই</option>
                  <option value="en">English Reply</option>
                </select>
              </div>

              <input
                value={aiBudget}
                onChange={(e) => setAiBudget(e.target.value)}
                placeholder="Optional: Customer DP / Budget (e.g. DP 5 Lakh)"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <textarea
                rows={2}
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                placeholder="Customer question or objection..."
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <button
                type="button"
                onClick={handleGenerateAiReply}
                disabled={aiReplyBusy}
                className="w-full py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {aiReplyBusy ? 'AI উত্তর তৈরি করছে...' : 'AI দিয়ে স্মার্ট রিপ্লাই তৈরি করুন'}
              </button>

              {aiReplyText && (
                <div className="space-y-2">
                  <textarea
                    rows={5}
                    value={aiReplyText}
                    onChange={(e) => setAiReplyText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs"
                  />
                  <div className="flex justify-end gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(aiReplyText);
                        onToast('রিপ্লাই কপি হয়েছে!');
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold"
                    >
                      <Copy className="w-3.5 h-3.5" /> কপি
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(aiReplyText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" /> WhatsApp পাঠান
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* 1-Click CEO / GM Discount & Special Scheme Approval Memo */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  {tr(lang, 'CEO / GM স্পেশাল ডিসকাউন্ট এপ্রুভাল মেমো', 'CEO / GM Discount Approval Memo')}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await downloadElementAsPdf('approvalMemoPaper', 'OPUS_Approval_Memo');
                      if (ok) onToast(tr(lang, 'PDF ফাইল ডাউনলোড হয়েছে!', 'PDF downloaded!'));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold"
                  >
                    <Download className="w-3 h-3" /> PDF ফাইল
                  </button>
                  <button
                    type="button"
                    onClick={() => onPrintNodeById('approvalMemoPaper')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                  >
                    <Printer className="w-3 h-3" /> PDF প্রিন্ট
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `*SPECIAL APPROVAL REQUEST — ${brands.shortTag}*\nExecutive: ${profile.name}\nCustomer: ${memoCust || 'Valued Buyer'}\nModel: ${memoVeh?.name} ${memoVeh?.model}\nAsking: ${bdt(memoAsk)} | Special Disc: ${bdt(memoProposedDisc)}\n*Net Proposed Price: ${bdt(memoNetPrice)}*\nScheme: ${memoScheme}\nNote: ${memoReason}\n\nSir/Madam, kindly approve this deal for immediate booking.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold"
                  >
                    <Send className="w-3 h-3" /> Boss WhatsApp
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] font-semibold mb-1">Customer (or pick CRM)</label>
                  <input
                    list="memoCustList"
                    value={memoCust}
                    onChange={(e) => setMemoCust(e.target.value)}
                    placeholder="Customer / Company Name"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <datalist id="memoCustList">
                    {customers.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold mb-1">Vehicle Model</label>
                  <select
                    value={memoVehId}
                    onChange={(e) => setMemoVehId(e.target.value)}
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
                  <label className="block text-[10px] font-semibold mb-1">Proposed Discount (৳)</label>
                  <input
                    type="number"
                    value={memoProposedDisc}
                    onChange={(e) => setMemoProposedDisc(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold mb-1">Scheme / Payment</label>
                  <input
                    value={memoScheme}
                    onChange={(e) => setMemoScheme(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <input
                value={memoReason}
                onChange={(e) => setMemoReason(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />

              <div
                id="approvalMemoPaper"
                className="report-paper p-3.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs space-y-2"
              >
                <div className="flex justify-between border-b border-slate-300 pb-1.5">
                  <div>
                    <b className="text-[#0b1f3b]">{brands.primary}</b>
                    <div className="text-[10px] text-emerald-700">{brands.secondary}</div>
                  </div>
                  <div className="text-right text-[10px]">
                    <b>SPECIAL DEAL APPROVAL MEMO</b>
                    <div>Date: {new Date().toLocaleDateString('en-GB')}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div><b>Customer:</b> {memoCust || '—'}</div>
                  <div><b>Executive:</b> {profile.name}</div>
                  <div><b>Model:</b> {memoVeh?.name} {memoVeh?.model}</div>
                  <div><b>Scheme:</b> {memoScheme}</div>
                  <div><b>Asking Price:</b> <span className="font-mono-num">{bdt(memoAsk)}</span></div>
                  <div><b>Requested Discount:</b> <span className="font-mono-num text-rose-700">{bdt(memoProposedDisc)}</span></div>
                </div>
                <div className="p-2 rounded bg-emerald-50 border border-emerald-200 font-bold flex justify-between">
                  <span>Proposed Net Closing Price:</span>
                  <span className="font-mono-num text-emerald-800">{bdt(memoNetPrice)}</span>
                </div>
                <div className="text-[11px]"><b>Justification:</b> {memoReason}</div>
                <div className="grid grid-cols-2 pt-5 text-[10px] text-center">
                  <div className="border-t border-slate-400 mx-4 pt-1">Sales Executive ({profile.name})</div>
                  <div className="border-t border-slate-400 mx-4 pt-1">CEO / GM Approval Signature</div>
                </div>
              </div>
            </div>
          </div>

          {/* 1-Tap Digital Brochure & Media Kit */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-extrabold flex items-center gap-1.5">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              {tr(lang, '১-ট্যাপ ডিজিটাল ব্রোশিওর ও মিডিয়া কিট', '1-Tap Digital Brochure & Media Kit')}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {vehicles.map((v) => {
                const kitMsg = `*${brands.combined}*\n🚛 *${v.name} ${v.model}*\n💰 Cash Offer: ${bdt(v.cashPrice)} (Asking ${bdt(v.askPrice)})\n💳 Installment: 0% Hybrid (12–24m) & 20% DP (36–48m)\n⚙️ Engine: ${v.engine || v.specs}\n🛡️ Warranty: ${v.warranty || 'Official Warranty'}\n🔧 Free Service: ${v.service || 'Scheduled Free Services'}\n\nContact: ${profile.name} (${profile.phone})\nShowroom: ${profile.address}`;
                return (
                  <div
                    key={v.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex justify-between items-center">
                        <span className="font-extrabold text-emerald-700 dark:text-emerald-400">{v.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          {v.cat}
                        </span>
                      </div>
                      <div className="font-bold text-sm">{v.model}</div>
                      <div className="font-mono-num text-[11px]">
                        Cash: <b className="text-emerald-700 dark:text-emerald-300">{bdt(v.cashPrice)}</b> · Ask:{' '}
                        {bdt(v.askPrice)}
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-2">{v.specs}</div>
                    </div>
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(kitMsg);
                          onToast(`${v.model} মিডিয়া কিট কপি হয়েছে!`);
                        }}
                        className="flex-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> কপি
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(kitMsg)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" /> WhatsApp
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
