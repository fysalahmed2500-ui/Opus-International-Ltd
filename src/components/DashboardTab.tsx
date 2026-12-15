import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Briefcase,
  Calculator,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  FileCheck,
  FileSpreadsheet,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Plus,
  Presentation,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Target,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { getBrandNames, tr } from '../lib/i18n';
import { bdt, findVehicleCashValue, waDigits } from '../lib/utils';
import {
  Customer,
  Lang,
  LedgerEntry,
  RegistrationEntry,
  SalesPlans,
  TabKey,
  TestDrive,
  UserProfile,
  Vehicle,
  VisitProof,
} from '../types';

interface DashboardTabProps {
  lang: Lang;
  profile: UserProfile;
  plans: SalesPlans;
  customers: Customer[];
  proofs: VisitProof[];
  vehicles: Vehicle[];
  testDrives: TestDrive[];
  registrations?: RegistrationEntry[];
  ledger?: LedgerEntry[];
  onSwitchTab: (tab: TabKey) => void;
  onGoToVehicleQuote: (vehId: string) => void;
  onOpenNewProof: () => void;
  onOpenMobileVisitMode: () => void;
  onOpenMadamShowcase: () => void;
  onOpenExecutiveSummary: () => void;
  onOpenCompetitorPpt?: () => void;
  onOpenEodReport?: () => void;
  onOpenShowroom?: () => void;
  onUpdateGoal: (newGoal: number) => Promise<void>;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({
  lang,
  profile,
  plans,
  customers,
  proofs,
  vehicles,
  testDrives,
  registrations = [],
  ledger = [],
  onSwitchTab,
  onGoToVehicleQuote,
  onOpenNewProof,
  onOpenMobileVisitMode,
  onOpenMadamShowcase,
  onOpenExecutiveSummary,
  onOpenCompetitorPpt,
  onOpenEodReport,
  onOpenShowroom,
  onUpdateGoal,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [goalEdit, setGoalEdit] = useState(false);
  const [goalInput, setGoalInput] = useState(String(profile.goal || 500000));
  const [alertsExpanded, setAlertsExpanded] = useState(false);
  const brands = getBrandNames(profile);

  useEffect(() => {
    setGoalInput(String(profile.goal || 500000));
  }, [profile.goal]);

  useEffect(() => {
    if (vehicles.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % vehicles.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [vehicles.length]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const metrics = useMemo(() => {
    const won = customers.filter((c) => c.status === 'Closed-Won');
    const hot = customers.filter((c) => c.status === 'Hot');
    const warm = customers.filter((c) => c.status === 'Warm');
    const follow = customers.filter((c) => c.status === 'Follow-up');
    const lost = customers.filter((c) => c.status === 'Lost');
    const news = customers.filter((c) => c.status === 'New');

    const totalSalesValue = won.reduce((acc, c) => acc + findVehicleCashValue(vehicles, c.veh), 0);
    const estIncome = won.reduce((acc, c) => {
      const mv = vehicles.find((v) => `${v.name} ${v.model}` === c.veh || v.model === c.veh);
      return acc + (mv?.comm || 25000);
    }, 0);
    const goalPct = profile.goal > 0 ? Math.min(100, Math.round((estIncome / profile.goal) * 100)) : 0;

    const todayProofs = proofs.filter((p) => p.date === todayStr);
    const overdueFollowUps = customers.filter(
      (c) => c.fdate && c.fdate <= todayStr && c.status !== 'Closed-Won' && c.status !== 'Lost'
    );
    const dueTestDrives = testDrives.filter((t) => t.status === 'Scheduled');

    const areaMap: Record<string, number> = {};
    customers.forEach((c) => {
      const a = (c.loc || '').split(',')[0].trim();
      if (a) areaMap[a] = (areaMap[a] || 0) + 1;
    });
    proofs.forEach((p) => {
      const a = (p.shortLoc || '').split(',')[0].trim();
      if (a) areaMap[a] = (areaMap[a] || 0) + 1;
    });
    const topAreas = Object.entries(areaMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const modelMap: Record<string, number> = {};
    customers.forEach((c) => {
      if (c.veh) modelMap[c.veh] = (modelMap[c.veh] || 0) + 1;
    });
    const topModels = Object.entries(modelMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const brtaUrgent = registrations.filter((r) =>
      [r.fitnessDue, r.insuranceDue, r.permitDue].some((d) => {
        if (!d) return false;
        const diff = Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);
        return !Number.isNaN(diff) && diff <= 30;
      })
    );
    const dueLedger = ledger.filter((l) => (Number(l.total) || 0) > (Number(l.paid) || 0));

    return {
      wonCount: won.length,
      hotCount: hot.length,
      warmCount: warm.length,
      followCount: follow.length,
      lostCount: lost.length,
      newCount: news.length,
      totalSalesValue,
      estIncome,
      goalPct,
      todayProofs,
      overdueFollowUps,
      dueTestDrives,
      brtaUrgent,
      dueLedger,
      topAreas,
      topModels,
    };
  }, [customers, proofs, vehicles, testDrives, registrations, ledger, profile.goal, todayStr]);

  const activeVeh = vehicles[slideIdx % Math.max(1, vehicles.length)];
  const totalLeads = Math.max(1, customers.length);

  return (
    <div className="space-y-4">
      {/* Expandable Today's Action Hub */}
      {(metrics.overdueFollowUps.length > 0 ||
        metrics.dueTestDrives.length > 0 ||
        metrics.brtaUrgent.length > 0 ||
        metrics.dueLedger.length > 0) && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-3 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <b>{tr(lang, 'আজকের করণীয় হাব:', "Today's Action Hub:")}</b>{' '}
                {tr(
                  lang,
                  `${metrics.overdueFollowUps.length} ফলো-আপ, ${metrics.dueLedger.length} বাকি টাকা, ${metrics.dueTestDrives.length} টেস্ট ড্রাইভ ও ${metrics.brtaUrgent.length}টি BRTA রিনিউয়াল।`,
                  `${metrics.overdueFollowUps.length} follow-up(s), ${metrics.dueLedger.length} due payment(s), ${metrics.dueTestDrives.length} test drive(s), ${metrics.brtaUrgent.length} BRTA renewal(s).`
                )}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setAlertsExpanded((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-semibold text-amber-900 dark:text-amber-200"
              >
                {alertsExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                {alertsExpanded ? tr(lang, 'সংক্ষিপ্ত করুন', 'Collapse') : tr(lang, 'বিস্তারিত অ্যাকশন', 'Expand Queue')}
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('customers')}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              >
                {tr(lang, 'CRM দেখুন', 'View CRM')}
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('target')}
                className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
              >
                {tr(lang, 'অটো মেসেজ পাঠান', 'Smart Greeter')}
              </button>
              {metrics.brtaUrgent.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSwitchTab('pipeline')}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                >
                  BRTA
                </button>
              )}
            </div>
          </div>

          {alertsExpanded && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 pt-2 border-t border-amber-200 dark:border-amber-800/60">
              {metrics.overdueFollowUps.slice(0, 6).map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{c.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Follow-up: {c.fdate} · {c.veh || 'Vehicle'}
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {c.phone && (
                      <a
                        href={`tel:${c.phone}`}
                        className="p-1.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                        title="Call"
                      >
                        <Phone className="w-3 h-3" />
                      </a>
                    )}
                    {c.phone && (
                      <a
                        href={`https://wa.me/${waDigits(c.phone)}?text=${encodeURIComponent(
                          `আসসালামু আলাইকুম ${c.name}, ${brands.combined} থেকে ${profile.name} বলছিলাম। আপনার ${c.veh || 'গাড়ি'} বিষয়ে ফলো-আপ করার ছিল।`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 rounded bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" /> WA
                      </a>
                    )}
                  </div>
                </div>
              ))}

              {metrics.dueLedger.slice(0, 4).map((l) => {
                const rem = Math.max(0, (Number(l.total) || 0) - (Number(l.paid) || 0));
                return (
                  <div
                    key={l.id}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">💰 {l.cust}</div>
                      <div className="text-[11px] text-rose-600 font-semibold font-mono-num">
                        বাকি: {bdt(rem)} {l.due ? `(${l.due})` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSwitchTab('ops')}
                      className="px-2 py-1 rounded bg-rose-600 text-white font-semibold shrink-0"
                    >
                      লেজার
                    </button>
                  </div>
                );
              })}

              {metrics.dueTestDrives.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-900 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">🚗 {t.cust}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {t.mod} · {t.dt ? t.dt.replace('T', ' ') : 'Scheduled'}
                    </div>
                  </div>
                  {t.phone && (
                    <a
                      href={`https://wa.me/${waDigits(t.phone)}?text=${encodeURIComponent(
                        `আসসালামু আলাইকুম ${t.cust}, আপনার ${t.mod} টেস্ট ড্রাইভ রিমাইন্ডার (${t.dt || 'আজ'})। — ${profile.name}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded bg-sky-700 text-white font-semibold shrink-0"
                    >
                      রিমাইন্ড
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Showroom Slider + Dual Brand Marquee */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-gradient-to-r from-[#0b1f3b] via-emerald-900 to-[#991b1b] text-white px-4 py-1.5 text-[11px] font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 truncate">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">
              {brands.combined} —{' '}
              {tr(
                lang,
                '০% হাইব্রিড ইন্টারেস্ট / ১২% সহজ কিস্তি / ২% আর্লি সেটেলমেন্ট ছাড়',
                '0% Hybrid Interest / 12% Easy Installment / 2% Early Settlement Discount'
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSwitchTab('policy')}
            className="shrink-0 underline text-amber-200 hover:text-white"
          >
            Sales Policy
          </button>
        </div>

        {activeVeh && (
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
            <div className="lg:col-span-5 relative h-48 lg:h-56 bg-gradient-to-br from-emerald-900 via-slate-900 to-rose-900 flex items-center justify-center overflow-hidden">
              {activeVeh.img ? (
                <img
                  src={activeVeh.img}
                  alt={`${activeVeh.name} ${activeVeh.model}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center text-white px-6">
                  <div className="text-[11px] uppercase tracking-widest text-emerald-300 font-bold">
                    {activeVeh.cat}
                  </div>
                  <div className="text-2xl font-extrabold mt-1">
                    {activeVeh.name} {activeVeh.model}
                  </div>
                  <div className="text-xs text-slate-300 mt-1 line-clamp-2">{activeVeh.specs}</div>
                </div>
              )}

              <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold">
                {activeVeh.name} · {activeVeh.cat}
              </span>

              {vehicles.length > 1 && (
                <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 flex justify-between pointer-events-none">
                  <button
                    type="button"
                    onClick={() => setSlideIdx((prev) => (prev - 1 + vehicles.length) % vehicles.length)}
                    className="pointer-events-auto w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center"
                    aria-label="Previous vehicle"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIdx((prev) => (prev + 1) % vehicles.length)}
                    className="pointer-events-auto w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center"
                    aria-label="Next vehicle"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 p-4 lg:p-5 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
                      {tr(lang, 'শোরুম ফিচার্ড মডেল', 'Showroom Featured Model')}
                    </span>
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100">
                      {activeVeh.name} — {activeVeh.model}
                    </h2>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-500">{tr(lang, 'ক্যাশ মূল্য', 'Cash Price')}</div>
                    <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                      {bdt(activeVeh.cashPrice)}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">
                  {activeVeh.specs}
                </p>
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 mt-2">
                  <span>{tr(lang, 'আস্কিং:', 'Asking:')} <b className="text-slate-800 dark:text-slate-200">{bdt(activeVeh.askPrice)}</b></span>
                  <span>{tr(lang, 'কিস্তি মূল্য:', 'Installment:')} <b className="text-slate-800 dark:text-slate-200">{bdt(activeVeh.instPrice)}</b></span>
                  {activeVeh.warranty && <span>{tr(lang, 'ওয়ারেন্টি:', 'Warranty:')} <b>{activeVeh.warranty}</b></span>}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onGoToVehicleQuote(activeVeh.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                >
                  <Calculator className="w-3.5 h-3.5" /> {tr(lang, 'অফিশিয়াল কোটেশন ও EMI', 'Official Quotation & EMI')}
                </button>
                <button
                  type="button"
                  onClick={onOpenNewProof}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> {tr(lang, 'ভিজিট প্রুফ যোগ', 'Add Visit Proof')}
                </button>
                <button
                  type="button"
                  onClick={onOpenMobileVisitMode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <Smartphone className="w-3.5 h-3.5 text-emerald-300" /> {tr(lang, 'মার্কেট ভিজিট ফর্ম', 'Mobile Visit Form')}
                </button>
                <button
                  type="button"
                  onClick={onOpenMadamShowcase}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-700" /> {tr(lang, 'ম্যাডাম শো-কেস', 'Madam Showcase')}
                </button>
                <button
                  type="button"
                  onClick={onOpenExecutiveSummary}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Briefcase className="w-3.5 h-3.5 text-amber-600" /> {tr(lang, 'এক্সিকিউটিভ সামারি', 'Executive Summary')}
                </button>
                {onOpenCompetitorPpt && (
                  <button
                    type="button"
                    onClick={onOpenCompetitorPpt}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold"
                  >
                    <Presentation className="w-3.5 h-3.5" /> {tr(lang, 'কম্পিটিটর PPT', 'Competitor PPT')}
                  </button>
                )}
                {onOpenEodReport && (
                  <button
                    type="button"
                    onClick={onOpenEodReport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
                  >
                    <FileCheck className="w-3.5 h-3.5" /> {tr(lang, '১-ক্লিক EOD বস রিপোর্ট', '1-Click EOD Report')}
                  </button>
                )}
                {onOpenShowroom && (
                  <button
                    type="button"
                    onClick={onOpenShowroom}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    <Store className="w-3.5 h-3.5" /> {tr(lang, 'AI অনলাইন শোরুম', 'AI Online Showroom')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSwitchTab('stationery')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                >
                  <Package className="w-3.5 h-3.5" /> {tr(lang, 'স্টেশনারি বিভাগ', 'Stationery Hub')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div
          onClick={() => onSwitchTab('customers')}
          className="cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 hover:border-emerald-500 transition"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{tr(lang, 'মোট কাস্টমার (CRM)', 'Total Customers (CRM)')}</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {customers.length}
          </div>
          <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5 font-medium">
            Hot: {metrics.hotCount} · Follow-up: {metrics.followCount}
          </div>
        </div>

        <div
          onClick={() => onSwitchTab('proofs')}
          className="cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 hover:border-emerald-500 transition"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{tr(lang, 'ফিল্ড ভিজিট প্রুফ', 'Field Visit Proofs')}</span>
            <MapPin className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {proofs.length}
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5 font-medium">
            {tr(lang, `আজকের ভিজিট: ${metrics.todayProofs.length}টি`, `Today's Visits: ${metrics.todayProofs.length}`)}
          </div>
        </div>

        <div
          onClick={() => onSwitchTab('ops')}
          className="cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 hover:border-emerald-500 transition"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{tr(lang, 'সেলস ও আনুমানিক আয়', 'Sales & Est. Commission')}</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            {bdt(metrics.estIncome)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {tr(lang, `বিক্রয় (${metrics.wonCount} গাড়ি):`, `Sales (${metrics.wonCount} units):`)} {bdt(metrics.totalSalesValue)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span>{tr(lang, 'মাসিক টার্গেট অর্জন', 'Monthly Target Progress')}</span>
            <Target className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
            {metrics.goalPct}%
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-1.5">
            <div
              className="h-full bg-gradient-to-r from-emerald-600 to-rose-600 transition-all"
              style={{ width: `${metrics.goalPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Middle Analytics: Funnel + Top Areas + Popular Models */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Funnel */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-emerald-700" /> {tr(lang, 'সেলস ফানেল পাইপলাইন', 'Sales Funnel Pipeline')}
            </h3>
            <span className="text-[11px] text-slate-500">{tr(lang, `মোট ${customers.length}`, `Total ${customers.length}`)}</span>
          </div>
          <div className="space-y-2 text-xs">
            {[
              { label: 'Hot Leads', count: metrics.hotCount, bar: 'bg-rose-600' },
              { label: 'Follow-up', count: metrics.followCount, bar: 'bg-amber-500' },
              { label: 'Warm Leads', count: metrics.warmCount, bar: 'bg-sky-600' },
              { label: 'New', count: metrics.newCount, bar: 'bg-slate-500' },
              { label: 'Closed-Won', count: metrics.wonCount, bar: 'bg-emerald-600' },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{row.label}</span>
                  <span className="font-bold tabular-nums">{row.count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${row.bar}`}
                    style={{ width: `${Math.round((row.count / totalLeads) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Area Heatmap */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <h3 className="text-xs font-bold flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-rose-600" /> {tr(lang, 'শীর্ষ এলাকা (Area Heatmap)', 'Top Coverage Areas')}
          </h3>
          {metrics.topAreas.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">
              {tr(lang, 'কাস্টমার বা ভিজিট প্রুফ যোগ করলে এলাকা দেখা যাবে।', 'Add customers or visit proofs to view top areas.')}
            </div>
          ) : (
            <div className="space-y-2">
              {metrics.topAreas.map(([area, count], idx) => (
                <div
                  key={area}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs"
                >
                  <span className="font-medium truncate">
                    #{idx + 1} {area}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-[11px] tabular-nums">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Popular Models + Monthly Target */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-600" /> {tr(lang, 'জনপ্রিয় গাড়ি ও মাসিক গোল', 'Popular Models & Monthly Goal')}
            </h3>
            <button
              type="button"
              onClick={() => setGoalEdit((v) => !v)}
              className="text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              {goalEdit ? tr(lang, 'বাতিল', 'Cancel') : tr(lang, 'টার্গেট সেট', 'Set Goal')}
            </button>
          </div>

          {goalEdit && (
            <div className="flex gap-1.5 text-xs">
              <input
                type="number"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
              />
              <button
                type="button"
                onClick={async () => {
                  const val = Math.max(50000, Number(goalInput) || 500000);
                  await onUpdateGoal(val);
                  setGoalEdit(false);
                }}
                className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-semibold"
              >
                {tr(lang, 'সেভ', 'Save')}
              </button>
            </div>
          )}

          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 text-xs flex justify-between items-center">
            <span>{tr(lang, 'মাসিক আয় লক্ষ্য:', 'Monthly Income Goal:')}</span>
            <b className="tabular-nums text-emerald-800 dark:text-emerald-300">{bdt(profile.goal)}</b>
          </div>

          {metrics.topModels.length === 0 ? (
            <div className="text-xs text-slate-500">
              {tr(lang, 'কাস্টমার মডেলের চাহিদা যোগ করুন।', 'Add customer model demand to see ranking.')}
            </div>
          ) : (
            <div className="space-y-1.5">
              {metrics.topModels.map(([mod, cnt]) => (
                <div key={mod} className="flex justify-between items-center text-xs px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/40">
                  <span className="truncate font-medium">{mod}</span>
                  <b className="text-rose-600 tabular-nums">{cnt}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom: Today's Visits & Plans Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-700" /> {tr(lang, 'সাম্প্রতিক ফিল্ড ভিজিট', 'Recent Field Visits')} ({proofs.length})
            </h3>
            <button
              type="button"
              onClick={() => onSwitchTab('proofs')}
              className="text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              {tr(lang, 'সব দেখুন', 'View All')}
            </button>
          </div>
          {proofs.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">
              {tr(lang, 'কোনো ভিজিট প্রুফ নেই। ফিল্ড ভিজিট থেকে যোগ করুন।', 'No visit proofs yet. Add from Field Visits or Mobile Market Visit Form.')}
            </div>
          ) : (
            <div className="space-y-2">
              {proofs.slice(0, 4).map((p) => {
                const img = p.mediaItems?.find((m) => m.type === 'image' && m.url);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2.5 p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {img ? (
                        <img
                          src={img.url}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-bold truncate">{p.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {p.veh || '—'} · {p.shortLoc || p.loc || tr(lang, 'অবস্থান নেই', 'No location')}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0">{p.date}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold flex items-center gap-1.5">
              <CalendarCheck className="w-4 h-4 text-rose-600" /> {tr(lang, 'সিইও নোট ও উইকলি প্ল্যান', 'CEO Note & Weekly Plan')}
            </h3>
            <button
              type="button"
              onClick={() => onSwitchTab('playbook')}
              className="text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              {tr(lang, 'প্ল্যান ফরম্যাট ও PDF', 'Open Plan Format & PDF')}
            </button>
          </div>
          <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800 text-xs">
            <div className="font-bold text-rose-700 dark:text-rose-400 text-[11px]">
              {tr(lang, 'সিইও / ম্যানেজমেন্ট নোট:', 'CEO / Management Note:')}
            </div>
            <p className="text-slate-700 dark:text-slate-300 mt-0.5">{plans.ceoNote || '—'}</p>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs">
            <div className="font-bold text-emerald-700 dark:text-emerald-400 text-[11px]">
              {tr(lang, 'সাপ্তাহিক পরিকল্পনা:', 'Weekly Focus:')} ({plans.weeklyRows?.length || 0} rows)
            </div>
            <p className="text-slate-700 dark:text-slate-300 mt-0.5">{plans.weeklyPlan || '—'}</p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => onSwitchTab('reports')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" /> {tr(lang, 'রিপোর্ট ও PDF/Excel', 'Reports & Exports')}
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('target')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5" /> {tr(lang, '১-বাই-১ স্মার্ট গ্রিটিং', '1-by-1 Smart Greeter')}
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('policy')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0b1f3b] text-white text-xs font-semibold"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> OPUS Sales Policy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
