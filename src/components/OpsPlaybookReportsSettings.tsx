import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Cloud,
  Code2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  Lock,
  Package,
  Plus,
  Presentation,
  Printer,
  RefreshCw,
  Send,
  Smartphone,
  Store,
  Trash2,
  TrendingUp,
  Upload,
  Wand2,
} from 'lucide-react';
import { DEFAULT_WEEKLY_ROWS } from '../data/defaults';
import {
  downloadVisitProofsCsv,
  FREE_APPS_SCRIPT_CODE,
  syncAllViaAppsScript,
} from '../lib/googleSheets';
import {
  generateMarketVisitHtml,
  generateOnlineShowroomHtml,
  generateWeeklyPlanHtml,
} from '../lib/htmlExporter';
import { getBrandNames, tr } from '../lib/i18n';
import {
  bdt,
  downloadElementAsPdf,
  downloadWordDoc,
  exportCustomersExcel,
  safeSaveFile,
  waDigits,
} from '../lib/utils';
import {
  ActivityEntry,
  BrandMode,
  BrokerEntry,
  Customer,
  DeliveryChallan,
  ExpenseEntry,
  FieldCheckin,
  Lang,
  LedgerEntry,
  PlaybookEntry,
  RegistrationEntry,
  SalesPlans,
  ServiceEntry,
  TestDrive,
  UserProfile,
  Vehicle,
  VisitProof,
  WeeklyPlanRow,
  WorkspaceState,
} from '../types';
import { DeliveryChallanPanel, FieldCheckinTimelinePanel } from './DeliveryAndCheckin';

interface OperationsTabProps {
  profile: UserProfile;
  ledger: LedgerEntry[];
  testDrives: TestDrive[];
  expenses: ExpenseEntry[];
  brokers: BrokerEntry[];
  services: ServiceEntry[];
  vehicles?: Vehicle[];
  customers?: Customer[];
  registrations?: RegistrationEntry[];
  deliveries?: DeliveryChallan[];
  onSaveItem: (folder: 'ledger' | 'testDrives' | 'expenses' | 'brokers' | 'services', item: any, isNew: boolean) => Promise<void>;
  onDeleteItem: (folder: 'ledger' | 'testDrives' | 'expenses' | 'brokers' | 'services', id: string) => Promise<void>;
  onSaveDelivery?: (d: DeliveryChallan, isNew: boolean) => Promise<void>;
  onDeleteDelivery?: (id: string) => Promise<void>;
  onPrintPaper?: (elementId: string) => void;
  onToast: (msg: string) => void;
}

export const OperationsTab: React.FC<OperationsTabProps> = ({
  profile,
  ledger,
  testDrives,
  expenses,
  brokers,
  services,
  vehicles = [],
  customers = [],
  registrations = [],
  deliveries = [],
  onSaveItem,
  onDeleteItem,
  onSaveDelivery,
  onDeleteDelivery,
  onPrintPaper,
  onToast,
}) => {
  const [modalType, setModalType] = useState<'ledger' | 'td' | 'exp' | 'broker' | 'svc' | null>(null);
  const [f1, setF1] = useState('');
  const [f2, setF2] = useState('');
  const [f3, setF3] = useState('');
  const [f4, setF4] = useState('');
  const [f5, setF5] = useState('');
  const [f6, setF6] = useState('');

  const openModal = (type: 'ledger' | 'td' | 'exp' | 'broker' | 'svc') => {
    const today = new Date().toISOString().slice(0, 10);
    setF1('');
    setF2(type === 'td' ? 'Changan KYC V7' : type === 'exp' ? today : '');
    setF3(type === 'ledger' ? '' : type === 'td' ? `${today}T11:00` : '');
    setF4(type === 'svc' ? today : '');
    setF5(type === 'broker' ? '50000' : type === 'svc' ? '4' : today);
    setF6('বাকি (Pending)');
    setModalType(type);
  };

  const handleSave = async () => {
    const idPrefix = modalType || 'op';
    const id = `${idPrefix}_${Date.now()}`;
    if (modalType === 'ledger') {
      if (!f1.trim() || !f3) return onToast('নাম ও চুক্তি মূল্য দিন');
      await onSaveItem('ledger', { id, cust: f1.trim(), mod: f2.trim(), total: Number(f3) || 0, paid: Number(f4) || 0, due: f5 }, true);
    } else if (modalType === 'td') {
      if (!f1.trim()) return onToast('কাস্টমারের নাম দিন');
      await onSaveItem('testDrives', { id, cust: f1.trim(), phone: f4.trim(), mod: f2.trim(), dt: f3, status: 'Scheduled' }, true);
    } else if (modalType === 'exp') {
      if (!f1.trim() || !f3) return onToast('বিবরণ ও টাকা দিন');
      await onSaveItem('expenses', { id, date: f2, amt: Number(f3) || 0, note: f1.trim() }, true);
    } else if (modalType === 'broker') {
      if (!f1.trim()) return onToast('ব্রোকারের নাম দিন');
      await onSaveItem('brokers', { id, name: f1.trim(), phone: f2.trim(), area: f3.trim(), cust: f4.trim(), amt: Number(f5) || 0, status: f6 }, true);
    } else if (modalType === 'svc') {
      if (!f1.trim()) return onToast('কাস্টমারের নাম দিন');
      const count = Number(f5) || 4;
      await onSaveItem('services', { id, cust: f1.trim(), phone: f2.trim(), model: f3.trim() || 'Changan KYC V7', date: f4, done: Array(count).fill(false) }, true);
    }
    setModalType(null);
    onToast('সেভ হয়েছে!');
  };

  const totalExp = expenses.reduce((s, e) => s + (Number(e.amt) || 0), 0);
  const totalBrokerComm = brokers.reduce((s, b) => s + (Number(b.amt) || 0), 0);

  const profitStats = useMemo(() => {
    const wonCustomers = customers.filter((c) => c.status === 'Closed-Won');
    const grossComm = wonCustomers.reduce((s, c) => {
      const matched = vehicles.find(
        (v) =>
          `${v.name} ${v.model}`.toLowerCase() === (c.veh || '').toLowerCase() ||
          (c.veh || '').toLowerCase().includes(v.model.toLowerCase())
      );
      return s + (matched?.comm || 50000);
    }, 0);
    const netProfit = grossComm - totalBrokerComm - totalExp;
    const goal = Math.max(1, Number(profile.goal) || 200000);
    const pct = Math.min(100, Math.max(0, Math.round((netProfit / goal) * 100)));
    return { wonCount: wonCustomers.length, grossComm, netProfit, goal, pct };
  }, [customers, vehicles, totalBrokerComm, totalExp, profile.goal]);

  return (
    <div className="space-y-4">
      {/* Monthly Commission vs Broker & TA/DA Net Profit Tracker */}
      <div className="bg-gradient-to-r from-[#0b1f3b] to-emerald-900 text-white rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-bold flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" /> Monthly Sales Commission vs Cost Tracker
            </div>
            <h3 className="text-sm font-extrabold">
              অফিসিয়াল সেলস কমিশন বনাম ব্রোকার ও ফিল্ড TA/DA নিট হিসাব
            </h3>
          </div>
          <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white/15">
            Goal {bdt(profitStats.goal)} · {profitStats.pct}%
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="p-2.5 rounded-lg bg-white/10">
            <div className="text-[11px] text-slate-200">Closed-Won কমিশন ({profitStats.wonCount})</div>
            <div className="text-sm font-extrabold font-mono tabular-nums text-emerald-300">
              {bdt(profitStats.grossComm)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white/10">
            <div className="text-[11px] text-slate-200">মোট ব্রোকার খরচ</div>
            <div className="text-sm font-extrabold font-mono tabular-nums text-amber-300">
              {bdt(totalBrokerComm)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-white/10">
            <div className="text-[11px] text-slate-200">ফিল্ড TA/DA খরচ</div>
            <div className="text-sm font-extrabold font-mono tabular-nums text-rose-300">
              {bdt(totalExp)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-400/30">
            <div className="text-[11px] text-emerald-200">নিট লাভ (Net Margin)</div>
            <div className="text-sm font-black font-mono tabular-nums text-white">
              {bdt(profitStats.netProfit)}
            </div>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-emerald-400 transition-all"
            style={{ width: `${profitStats.pct}%` }}
          />
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-bold flex items-center gap-1.5">
            <CreditCard className="w-4 h-4 text-emerald-700" /> বুকিং মানি ও বাকি টাকা লেজার
          </h3>
          <button type="button" onClick={() => openModal('ledger')} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white">
            + বুকিং এন্ট্রি
          </button>
        </div>
        {ledger.length === 0 ? (
          <div className="text-xs text-slate-500">কোনো বুকিং লেজার নেই।</div>
        ) : (
          <div className="space-y-2">
            {ledger.map((l) => {
              const rem = Math.max(0, (Number(l.total) || 0) - (Number(l.paid) || 0));
              return (
                <div key={l.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs">
                  <div>
                    <b>{l.cust}</b> ({l.mod})
                    <div className="text-[11px] tabular-nums">
                      চুক্তি: {bdt(l.total)} · জমা: <b className="text-emerald-700">{bdt(l.paid)}</b> · বাকি: <b className="text-rose-600">{bdt(rem)}</b> {l.due ? `(${l.due})` : ''}
                    </div>
                  </div>
                  <button type="button" onClick={() => onDeleteItem('ledger', l.id)} className="p-1.5 rounded bg-rose-600 text-white">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold">টেস্ট ড্রাইভ শিডিউল</h3>
            <button type="button" onClick={() => openModal('td')} className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-700 text-white">
              + শিডিউল
            </button>
          </div>
          {testDrives.length === 0 ? (
            <div className="text-xs text-slate-500">শিডিউল নেই।</div>
          ) : (
            testDrives.map((t) => (
              <div key={t.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs gap-2">
                <div>
                  <b>{t.cust}</b> ({t.mod})
                  <div className="text-[11px] text-slate-500">{t.dt.replace('T', ' ')} · {t.phone}</div>
                </div>
                <div className="flex gap-1">
                  <a
                    href={`https://wa.me/${waDigits(t.phone)}?text=${encodeURIComponent(
                      `আসসালামু আলাইকুম ${t.cust}, আপনার ${t.mod} দেখার সময় ${t.dt.replace('T', ' ')}। - ${profile.name}`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px]"
                  >
                    WA
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveItem(
                        'testDrives',
                        { ...t, status: t.status === 'Scheduled' ? 'Completed' : 'Scheduled' },
                        false
                      )
                    }
                    className={`px-2 py-1 rounded text-[11px] font-semibold text-white ${
                      t.status === 'Scheduled' ? 'bg-blue-700' : 'bg-emerald-700'
                    }`}
                  >
                    {t.status}
                  </button>
                  <button type="button" onClick={() => onDeleteItem('testDrives', t.id)} className="p-1 rounded bg-rose-600 text-white">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold tabular-nums">
              ফিল্ড খরচ (TA/DA): <span className="text-rose-600">{bdt(totalExp)}</span>
            </h3>
            <button type="button" onClick={() => openModal('exp')} className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-600 text-white">
              + খরচ
            </button>
          </div>
          {expenses.length === 0 ? (
            <div className="text-xs text-slate-500">খরচ নেই।</div>
          ) : (
            expenses.map((e) => (
              <div key={e.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs">
                <div>
                  <b className="tabular-nums">{bdt(e.amt)}</b> — {e.note}
                  <div className="text-[11px] text-slate-500">{e.date}</div>
                </div>
                <button type="button" onClick={() => onDeleteItem('expenses', e.id)} className="p-1.5 rounded bg-rose-600 text-white">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold">ব্রোকার ও মিডিয়া কমিশন</h3>
            <button type="button" onClick={() => openModal('broker')} className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-600 text-white">
              + ব্রোকার
            </button>
          </div>
          {brokers.length === 0 ? (
            <div className="text-xs text-slate-500">ব্রোকার নেই।</div>
          ) : (
            brokers.map((b) => (
              <div key={b.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex justify-between items-center text-xs gap-2">
                <div>
                  <b>{b.name}</b> ({b.phone}) · {b.area || '—'}
                  <div className="text-[11px] tabular-nums">পার্টি: {b.cust || '—'} · <b>{bdt(b.amt)}</b></div>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveItem(
                        'brokers',
                        { ...b, status: b.status.includes('বাকি') ? 'পরিশোধিত (Paid)' : 'বাকি (Pending)' },
                        false
                      )
                    }
                    className={`px-2 py-1 rounded text-[11px] font-semibold text-white ${
                      b.status.includes('বাকি') ? 'bg-rose-600' : 'bg-emerald-700'
                    }`}
                  >
                    {b.status}
                  </button>
                  <button type="button" onClick={() => onDeleteItem('brokers', b.id)} className="p-1 rounded border border-slate-200 dark:border-slate-700">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold">ফ্রি সার্ভিস ট্র্যাকার</h3>
            <button type="button" onClick={() => openModal('svc')} className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 text-white">
              + সার্ভিস
            </button>
          </div>
          {services.length === 0 ? (
            <div className="text-xs text-slate-500">সার্ভিস লগ নেই।</div>
          ) : (
            services.map((s) => (
              <div key={s.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
                <div className="flex justify-between items-center">
                  <b>{s.cust} ({s.model})</b>
                  <button type="button" onClick={() => onDeleteItem('services', s.id)} className="p-1 rounded bg-rose-600 text-white">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                <div className="text-[11px] text-slate-500">ডেলিভারি: {s.date} · {s.phone}</div>
                <div className="flex flex-wrap gap-2">
                  {s.done.map((d, idx) => (
                    <label key={idx} className="flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d}
                        onChange={(e) => {
                          const nextDone = [...s.done];
                          nextDone[idx] = e.target.checked;
                          onSaveItem('services', { ...s, done: nextDone }, false);
                        }}
                      />
                      S{idx + 1}
                    </label>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Vehicle Delivery Challan & 10-Point Gate Pass */}
      {onSaveDelivery && onDeleteDelivery && onPrintPaper && (
        <DeliveryChallanPanel
          profile={profile}
          vehicles={vehicles}
          customers={customers}
          registrations={registrations}
          deliveries={deliveries}
          onSaveDelivery={onSaveDelivery}
          onDeleteDelivery={onDeleteDelivery}
          onPrintPaper={onPrintPaper}
          onToast={onToast}
        />
      )}

      {/* Modal for Operations */}
      {modalType && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm">
                {modalType === 'ledger'
                  ? 'বুকিং ও পেমেন্ট এন্ট্রি'
                  : modalType === 'td'
                    ? 'টেস্ট ড্রাইভ শিডিউল'
                    : modalType === 'exp'
                      ? 'ভিজিট খরচ (TA/DA)'
                      : modalType === 'broker'
                        ? 'ব্রোকার যোগ'
                        : 'ফ্রি সার্ভিস যোগ'}
              </h3>
              <button type="button" onClick={() => setModalType(null)} className="px-2 py-1 rounded border border-slate-200">
                ✕
              </button>
            </div>
            <div className="space-y-2.5">
              {modalType === 'ledger' && (
                <>
                  <input value={f1} onChange={(e) => setF1(e.target.value)} placeholder="কাস্টমারের নাম *" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f2} onChange={(e) => setF2(e.target.value)} placeholder="মডেল (যেমন: Changan KYC V7)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" value={f3} onChange={(e) => setF3(e.target.value)} placeholder="মোট চুক্তি মূল্য (৳) *" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" value={f4} onChange={(e) => setF4(e.target.value)} placeholder="জমা / বুকিং (৳)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="date" value={f5} onChange={(e) => setF5(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </>
              )}
              {modalType === 'td' && (
                <>
                  <input value={f1} onChange={(e) => setF1(e.target.value)} placeholder="কাস্টমারের নাম *" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f4} onChange={(e) => setF4(e.target.value)} placeholder="মোবাইল" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f2} onChange={(e) => setF2(e.target.value)} placeholder="মডেল" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="datetime-local" value={f3} onChange={(e) => setF3(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </>
              )}
              {modalType === 'exp' && (
                <>
                  <input type="date" value={f2} onChange={(e) => setF2(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" value={f3} onChange={(e) => setF3(e.target.value)} placeholder="টাকা (৳) *" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f1} onChange={(e) => setF1(e.target.value)} placeholder="খরচের বিবরণ *" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </>
              )}
              {modalType === 'broker' && (
                <>
                  <input value={f1} onChange={(e) => setF1(e.target.value)} placeholder="ব্রোকারের নাম *" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f2} onChange={(e) => setF2(e.target.value)} placeholder="মোবাইল" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f3} onChange={(e) => setF3(e.target.value)} placeholder="এলাকা" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f4} onChange={(e) => setF4(e.target.value)} placeholder="পার্টি" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="number" value={f5} onChange={(e) => setF5(e.target.value)} placeholder="কমিশন (৳)" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <select value={f6} onChange={(e) => setF6(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="বাকি (Pending)">বাকি (Pending)</option>
                    <option value="পরিশোধিত (Paid)">পরিশোধিত (Paid)</option>
                  </select>
                </>
              )}
              {modalType === 'svc' && (
                <>
                  <input value={f1} onChange={(e) => setF1(e.target.value)} placeholder="কাস্টমারের নাম *" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f2} onChange={(e) => setF2(e.target.value)} placeholder="মোবাইল" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input value={f3} onChange={(e) => setF3(e.target.value)} placeholder="মডেল" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <input type="date" value={f4} onChange={(e) => setF4(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
                  <select value={f5} onChange={(e) => setF5(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="4">৪টি ফ্রি সার্ভিস</option>
                    <option value="6">৬টি ফ্রি সার্ভিস</option>
                  </select>
                </>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalType(null)} className="px-3 py-1.5 rounded-lg border border-slate-200">বাতিল</button>
              <button type="button" onClick={handleSave} className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold">সেভ</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface PlaybookPlansTabProps {
  lang: Lang;
  profile: UserProfile;
  playbook: PlaybookEntry[];
  plans: SalesPlans;
  onSavePlaybook: (pb: PlaybookEntry, isNew: boolean) => Promise<void>;
  onDeletePlaybook: (id: string) => Promise<void>;
  onSavePlans: (plans: SalesPlans) => Promise<void>;
  onSendPlaybookToCustomers: (scriptText: string) => void;
  onPrintWeeklyPlan: () => void;
  onSyncSheet?: () => void;
  onToast: (msg: string) => void;
}

function parseWeeklyPasteText(raw: string): WeeklyPlanRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const today = new Date().toISOString().slice(0, 10);
  return lines.map((line, idx) => {
    const cleaned = line.replace(/^\d+[.)]\s*/, '');
    let parts = cleaned.split(/\t|\|/).map((s) => s.trim());
    if (parts.length < 2 && cleaned.includes(' - ')) {
      parts = cleaned.split(' - ').map((s) => s.trim());
    }
    if (parts.length < 2 && cleaned.includes(',')) {
      parts = cleaned.split(',').map((s) => s.trim());
    }
    const dayNames = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    return {
      day: parts[0] || dayNames[idx % dayNames.length],
      date: parts[1] && /\d{4}-\d{2}-\d{2}/.test(parts[1]) ? parts[1] : today,
      area: parts[2] || (parts.length === 1 ? 'Field Market Visit' : parts[1] || 'Dhaka Zone'),
      client: parts[3] || (parts.length === 1 ? cleaned : 'Corporate / Fleet Lead'),
      activity: parts[4] || 'FAW / Changan Presentation & Follow-up',
      outcome: parts[5] || 'Quotation & Schedule Next Visit',
      status: 'Planned',
    };
  });
}

export const PlaybookPlansTab: React.FC<PlaybookPlansTabProps> = ({
  lang,
  profile,
  playbook,
  plans,
  onSavePlaybook,
  onDeletePlaybook,
  onSavePlans,
  onSendPlaybookToCustomers,
  onPrintWeeklyPlan,
  onSyncSheet,
  onToast,
}) => {
  const [ceoNote, setCeoNote] = useState(plans.ceoNote);
  const [weeklyPlan, setWeeklyPlan] = useState(plans.weeklyPlan);
  const [weekTitle, setWeekTitle] = useState(plans.weekTitle || 'Weekly Field & Corporate Sales Action Plan');
  const [weekRange, setWeekRange] = useState(plans.weekRange || '');
  const [weeklyRows, setWeeklyRows] = useState<WeeklyPlanRow[]>(
    plans.weeklyRows?.length ? plans.weeklyRows : DEFAULT_WEEKLY_ROWS
  );
  const [rawPasteFormat, setRawPasteFormat] = useState(plans.rawPasteFormat || '');
  const [planDate, setPlanDate] = useState(new Date().toISOString().slice(0, 10));
  const [planText, setPlanText] = useState('');
  const [addingPb, setAddingPb] = useState(false);
  const [pbQ, setPbQ] = useState('');
  const [pbA, setPbA] = useState('');

  React.useEffect(() => {
    setCeoNote(plans.ceoNote);
    setWeeklyPlan(plans.weeklyPlan);
    if (plans.weekTitle) setWeekTitle(plans.weekTitle);
    if (plans.weekRange !== undefined) setWeekRange(plans.weekRange);
    if (plans.weeklyRows?.length) setWeeklyRows(plans.weeklyRows);
    if (plans.rawPasteFormat !== undefined) setRawPasteFormat(plans.rawPasteFormat);
  }, [plans]);

  const brands = getBrandNames(profile);

  const persistAllPlans = async (nextRows = weeklyRows, nextDayPlans = plans.dayPlans) => {
    await onSavePlans({
      ceoNote,
      weeklyPlan,
      weekTitle,
      weekRange,
      weeklyRows: nextRows,
      rawPasteFormat,
      dayPlans: nextDayPlans,
    });
  };

  const handleSaveNewPlaybook = async () => {
    if (!pbQ.trim() || !pbA.trim()) {
      onToast(tr(lang, 'কাস্টমারের প্রশ্ন এবং উত্তর দুটোই লিখুন।', 'Enter both question and answer.'));
      return;
    }
    await onSavePlaybook({ id: `pb_${Date.now()}`, q: pbQ.trim(), a: pbA.trim() }, true);
    setPbQ('');
    setPbA('');
    setAddingPb(false);
    onToast(tr(lang, 'প্লে-বুক উত্তর যোগ হয়েছে!', 'Playbook entry added!'));
  };

  const handleParsePaste = async () => {
    if (!rawPasteFormat.trim()) {
      onToast(tr(lang, 'আগে আপনার ফরম্যাটটি পেস্ট করুন।', 'Paste your weekly plan text/format first.'));
      return;
    }
    const parsed = parseWeeklyPasteText(rawPasteFormat);
    setWeeklyRows(parsed);
    await persistAllPlans(parsed);
    onToast(tr(lang, `${parsed.length}টি রো ফরম্যাটে রূপান্তর ও সেভ হয়েছে!`, `Parsed & saved ${parsed.length} weekly plan rows!`));
  };

  return (
    <div className="space-y-4">
      {/* Structured Weekly & Day-by-Day Format Builder */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-emerald-700" />
              {tr(
                lang,
                'উইকলি ও ডে-বাই-ডে সেলস প্ল্যান ফরম্যাট (PDF / MS Word)',
                'Structured Weekly & Day-by-Day Plan Format (PDF / MS Word)'
              )}
            </h3>
            <p className="text-[11px] text-slate-500">
              {tr(
                lang,
                'আপনার Excel/Word ফরম্যাট সরাসরি পেস্ট করুন অথবা নিচের টেবিল এডিট করে PDF / MS Word ডাউনলোড করুন।',
                'Paste your schedule format directly or edit rows below to export an official Dual-Brand PDF / MS Word sheet.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => persistAllPlans()}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
            >
              {tr(lang, 'সেভ প্ল্যান', 'Save Format')}
            </button>
            <button
              type="button"
              onClick={() => void downloadElementAsPdf('weeklyPlanPaper', 'Weekly_Sales_Plan')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white"
            >
              <Download className="w-3.5 h-3.5" /> PDF ফাইল
            </button>
            <button
              type="button"
              onClick={onPrintWeeklyPlan}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white"
            >
              <Printer className="w-3.5 h-3.5" /> {tr(lang, 'PDF প্রিন্ট', 'Print PDF')}
            </button>
            <button
              type="button"
              onClick={() => {
                const html = document.getElementById('weeklyPlanPaper')?.innerHTML || '';
                downloadWordDoc(html, 'Weekly_Sales_Plan');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#103e85] text-white"
            >
              <FileText className="w-3.5 h-3.5" /> MS Word (.doc)
            </button>
            <button
              type="button"
              onClick={() => {
                const code = generateWeeklyPlanHtml(profile, {
                  ceoNote,
                  weeklyPlan,
                  weekTitle,
                  weekRange,
                  weeklyRows,
                  rawPasteFormat,
                  dayPlans: plans.dayPlans,
                });
                navigator.clipboard.writeText(code);
                onToast(tr(lang, 'Weekly Plan HTML কোড কপি হয়েছে!', 'Weekly Plan HTML code copied!'));
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <Code2 className="w-3.5 h-3.5" /> Copy HTML
            </button>
            {onSyncSheet && (
              <button
                type="button"
                onClick={onSyncSheet}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Google Sheet
              </button>
            )}
          </div>
        </div>

        {/* Paste Format Box */}
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
            <strong className="text-slate-700 dark:text-slate-200">
              {tr(lang, 'প্ল্যান ফরম্যাট পেস্ট করুন (Excel / Word / Pipe / Line):', 'Paste Weekly Format (Tab, |, Dash, or Line-by-Line):')}
            </strong>
            <button
              type="button"
              onClick={() =>
                setRawPasteFormat(
                  'Saturday | 2026-12-12 | Gabtoli Stand | Rahim Transport | FAW Tiger VR 28 Visit | 2 Quotations\nSunday | 2026-12-13 | Tejgaon | Metro Logistics | Changan KYC V7 Demo | Test Drive\nMonday | 2026-12-14 | Mirpur Kalshi | Star Fleet | Star 1 Ton 0% Hybrid | Booking Advance'
                )
              }
              className="text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              {tr(lang, 'স্যাম্পল ফরম্যাট লোড করুন', 'Load Sample Format')}
            </button>
          </div>
          <textarea
            rows={3}
            value={rawPasteFormat}
            onChange={(e) => setRawPasteFormat(e.target.value)}
            placeholder="Day | Date (YYYY-MM-DD) | Area | Client/Market | Vehicle/Activity | Expected Outcome"
            className="w-full px-3 py-2 text-xs font-mono-num rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <div className="flex flex-wrap gap-2 flex-1">
              <input
                value={weekTitle}
                onChange={(e) => setWeekTitle(e.target.value)}
                placeholder="Document Title"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 flex-1 min-w-[200px]"
              />
              <input
                value={weekRange}
                onChange={(e) => setWeekRange(e.target.value)}
                placeholder="Week Range (e.g. 12 Dec - 18 Dec 2026)"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 w-56"
              />
            </div>
            <button
              type="button"
              onClick={handleParsePaste}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white"
            >
              <Wand2 className="w-3.5 h-3.5" /> {tr(lang, 'ফরম্যাটে কনভার্ট করুন', 'Parse & Fill Format')}
            </button>
          </div>
        </div>

        {/* Editable Structured Rows */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <th className="p-2 text-left">Day</th>
                <th className="p-2 text-left">Date</th>
                <th className="p-2 text-left">Area / Route</th>
                <th className="p-2 text-left">Target Client / Market</th>
                <th className="p-2 text-left">Vehicle / Activity</th>
                <th className="p-2 text-left">Expected Outcome</th>
                <th className="p-2 text-left">Status</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {weeklyRows.map((row, idx) => (
                <tr key={idx} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="p-1.5">
                    <input
                      value={row.day}
                      onChange={(e) =>
                        setWeeklyRows((prev) => prev.map((r, i) => (i === idx ? { ...r, day: e.target.value } : r)))
                      }
                      className="w-24 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="date"
                      value={row.date}
                      onChange={(e) =>
                        setWeeklyRows((prev) => prev.map((r, i) => (i === idx ? { ...r, date: e.target.value } : r)))
                      }
                      className="w-32 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      value={row.area}
                      onChange={(e) =>
                        setWeeklyRows((prev) => prev.map((r, i) => (i === idx ? { ...r, area: e.target.value } : r)))
                      }
                      className="w-36 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      value={row.client}
                      onChange={(e) =>
                        setWeeklyRows((prev) => prev.map((r, i) => (i === idx ? { ...r, client: e.target.value } : r)))
                      }
                      className="w-40 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      value={row.activity}
                      onChange={(e) =>
                        setWeeklyRows((prev) => prev.map((r, i) => (i === idx ? { ...r, activity: e.target.value } : r)))
                      }
                      className="w-44 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      value={row.outcome}
                      onChange={(e) =>
                        setWeeklyRows((prev) => prev.map((r, i) => (i === idx ? { ...r, outcome: e.target.value } : r)))
                      }
                      className="w-40 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <select
                      value={row.status}
                      onChange={(e) =>
                        setWeeklyRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, status: e.target.value as WeeklyPlanRow['status'] } : r
                          )
                        )
                      }
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="Planned">Planned</option>
                      <option value="Pending">Pending</option>
                      <option value="Done">Done</option>
                    </select>
                  </td>
                  <td className="p-1.5">
                    <button
                      type="button"
                      onClick={() => setWeeklyRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button
            type="button"
            onClick={() =>
              setWeeklyRows((prev) => [
                ...prev,
                {
                  day: 'Tuesday',
                  date: new Date().toISOString().slice(0, 10),
                  area: '',
                  client: '',
                  activity: '',
                  outcome: '',
                  status: 'Planned',
                },
              ])
            }
            className="mt-2 inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
          >
            <Plus className="w-3.5 h-3.5" /> {tr(lang, 'নতুন সারি যোগ করুন', 'Add Weekly Row')}
          </button>
        </div>

        {/* Printable Combined Weekly & Day-by-Day Official Preview */}
        <div id="weeklyPlanPaper" className="opus-paper">
          <div className="opus-hd">
            <div>
              <div className="opus-logo" style={{ fontSize: '22px', fontStyle: 'normal' }}>
                {brands.primary}
              </div>
              <div className="opus-sub" style={{ fontSize: '12px', color: '#047857' }}>
                {brands.secondary}
              </div>
              <div style={{ fontSize: '11px', color: '#475569', marginTop: '3px' }}>{profile.address}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <b style={{ fontSize: '14px', color: '#103e85' }}>{weekTitle}</b>
              <br />
              <span>Period: {weekRange || 'Current Week'}</span>
              <br />
              <span>
                Executive: <b>{profile.name}</b> ({profile.phone})
              </span>
            </div>
          </div>

          <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '8px 10px', marginBottom: '10px' }}>
            <div><b>CEO / Management Note:</b> {ceoNote || '—'}</div>
            <div style={{ marginTop: '3px' }}><b>Weekly Focus Summary:</b> {weeklyPlan || '—'}</div>
          </div>

          <div className="report-paper-ttl">1. Weekly Field &amp; Corporate Visit Schedule ({weeklyRows.length})</div>
          <table className="opus-tbl">
            <thead>
              <tr>
                <th>SL</th>
                <th>Day &amp; Date</th>
                <th>Area / Route</th>
                <th>Target Client / Market</th>
                <th>Vehicle / Activity</th>
                <th>Expected Outcome</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {weeklyRows.map((r, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td><b>{r.day}</b><br />{r.date}</td>
                  <td>{r.area}</td>
                  <td>{r.client}</td>
                  <td>{r.activity}</td>
                  <td>{r.outcome}</td>
                  <td><b>{r.status}</b></td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="report-paper-ttl">2. Day-by-Day Meetings &amp; Follow-Up Plan ({plans.dayPlans.length})</div>
          <table className="opus-tbl">
            <thead>
              <tr>
                <th>SL</th>
                <th>Date</th>
                <th>Meeting / Action Item</th>
              </tr>
            </thead>
            <tbody>
              {plans.dayPlans.length === 0 ? (
                <tr><td colSpan={3}>No extra day-by-day log items.</td></tr>
              ) : (
                plans.dayPlans.map((d, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td><b>{d.date}</b></td>
                    <td>{d.text}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <div className="opus-footer">
            {brands.combined} · Workshop: {profile.workshop} · BIN: {profile.bin} · TIN: {profile.tin}
          </div>
        </div>
      </div>

      {/* CEO Note, Weekly Summary & Day-by-Day Meeting Quick Editors */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-bold">{tr(lang, 'সিইও স্যার / ম্যাডামের নোট', 'CEO / Management Note')}</h4>
          <textarea
            rows={4}
            value={ceoNote}
            onChange={(e) => setCeoNote(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button type="button" onClick={() => persistAllPlans()} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white">
            {tr(lang, 'সেভ', 'Save')}
          </button>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-bold">{tr(lang, 'উইকলি সেলস সামারি', 'Weekly Sales Summary')}</h4>
          <textarea
            rows={4}
            value={weeklyPlan}
            onChange={(e) => setWeeklyPlan(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <button type="button" onClick={() => persistAllPlans()} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white">
            {tr(lang, 'সেভ', 'Save')}
          </button>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-bold">{tr(lang, 'ডে-বাই-ডে মিটিং', 'Day-by-Day Meeting Log')}</h4>
          <div className="flex gap-1.5">
            <input type="date" value={planDate} onChange={(e) => setPlanDate(e.target.value)} className="w-32 px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={planText} onChange={(e) => setPlanText(e.target.value)} placeholder={tr(lang, 'পরিকল্পনা...', 'Action item...')} className="flex-1 px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <button
              type="button"
              onClick={() => {
                if (!planText.trim()) return;
                const nextDays = [{ date: planDate, text: planText.trim() }, ...plans.dayPlans];
                void persistAllPlans(weeklyRows, nextDays);
                setPlanText('');
              }}
              className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
            >
              +
            </button>
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {plans.dayPlans.map((d, i) => (
              <div key={i} className="flex justify-between items-center text-xs px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/40">
                <span><b>{d.date}:</b> {d.text}</span>
                <button
                  type="button"
                  onClick={() => persistAllPlans(weeklyRows, plans.dayPlans.filter((_, idx) => idx !== i))}
                  className="text-rose-600"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Objection Playbook */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-sm font-bold">{tr(lang, 'সেলস অবজেকশন প্লে-বুক', 'Sales Objection Playbook')}</h3>
            <p className="text-[11px] text-slate-500">
              {tr(lang, 'যেকোনো উত্তরে "কাস্টমারকে পাঠান" চাপলে অটো সেন্ডারে চলে যাবে।', 'Click "Send to Customer" to load any script into the Smart Greeter.')}
            </p>
          </div>
          <button type="button" onClick={() => setAddingPb((v) => !v)} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white">
            + {tr(lang, 'নতুন উত্তর', 'Add Answer')}
          </button>
        </div>

        {addingPb && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
            <input
              value={pbQ}
              onChange={(e) => setPbQ(e.target.value)}
              placeholder={tr(lang, 'কাস্টমারের প্রশ্ন / অবজেকশন *', 'Customer Question / Objection *')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <textarea
              rows={2}
              value={pbA}
              onChange={(e) => setPbA(e.target.value)}
              placeholder={tr(lang, 'আপনার সেরা সেলস উত্তর লিখুন *', 'Your Best Sales Reply *')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddingPb(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                {tr(lang, 'বাতিল', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveNewPlaybook}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
              >
                {tr(lang, 'প্লে-বুক সেভ', 'Save Entry')}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {playbook.map((pb) => (
            <div key={pb.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-2">
              <div>
                <div className="flex justify-between items-start gap-2">
                  <strong className="text-xs text-rose-600 dark:text-rose-400">{pb.q}</strong>
                  <button type="button" onClick={() => onDeletePlaybook(pb.id)} className="text-xs text-slate-400 hover:text-rose-600">
                    ✕
                  </button>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-1.5">{pb.a}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSendPlaybookToCustomers(
                    `আসসালামু আলাইকুম {name},\n${pb.a}\n\n— ${profile.name} (${brands.combined}, ${profile.phone})`
                  )
                }
                className="self-start inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                <Send className="w-3 h-3" /> {tr(lang, 'এই উত্তর কাস্টমারকে পাঠান', 'Send to Customer')}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

interface ActivitiesTabProps {
  lang?: Lang;
  profile: UserProfile;
  activities: ActivityEntry[];
  proofs: VisitProof[];
  checkins?: FieldCheckin[];
  onSaveActivity: (a: ActivityEntry, isNew: boolean) => Promise<void>;
  onDeleteActivity: (id: string) => Promise<void>;
  onSaveCheckin?: (c: FieldCheckin, isNew: boolean) => Promise<void>;
  onDeleteCheckin?: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const ActivitiesTab: React.FC<ActivitiesTabProps> = ({
  lang = 'bn',
  profile,
  activities,
  proofs,
  checkins = [],
  onSaveActivity,
  onDeleteActivity,
  onSaveCheckin,
  onDeleteCheckin,
  onToast,
}) => {
  const [wcDate, setWcDate] = useState(new Date().toISOString().slice(0, 10));
  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState('Office Meeting');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [title, setTitle] = useState('');
  const [sum, setSum] = useState('');

  const dayActs = activities.filter((a) => a.date === wcDate);
  const dayProofs = proofs.filter((p) => p.date === wcDate);
  const wcText = `[DAILY REPORT - ${wcDate}]\nStaff: ${profile.name} (${profile.role})\nOffice: ${profile.company}\nMEETINGS & WECHAT (${dayActs.length}):\n${
    dayActs.map((a, i) => `${i + 1}. [${a.type}] ${a.title} - ${a.sum}`).join('\n') || 'None'
  }\nVISITS (${dayProofs.length}):\n${
    dayProofs.map((x, i) => `${i + 1}. ${x.name} (${x.phone}) | ${x.veh} | ${x.shortLoc || x.loc} - ${x.notes}`).join('\n') || 'None'
  }\nSubmitted via WeChat.`;

  return (
    <div className="space-y-4">
      {onSaveCheckin && onDeleteCheckin && (
        <FieldCheckinTimelinePanel
          lang={lang}
          checkins={checkins}
          proofs={proofs}
          onSaveCheckin={onSaveCheckin}
          onDeleteCheckin={onDeleteCheckin}
          onToast={onToast}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
        <div className="flex justify-between items-center">
          <strong className="text-sm">চায়না উইচ্যাট রিপোর্ট</strong>
          <input type="date" value={wcDate} onChange={(e) => setWcDate(e.target.value)} className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <textarea rows={10} readOnly value={wcText} className="w-full px-3 py-2 text-xs font-mono-num rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(wcText);
            onToast('WeChat রিপোর্ট কপি হয়েছে!');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
        >
          <Copy className="w-3.5 h-3.5" /> কপি করুন
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
        <div className="flex justify-between items-center">
          <strong className="text-sm">মিটিং ও উইচ্যাট গ্রুপ লগ</strong>
          <button type="button" onClick={() => setModalOpen(true)} className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white">
            + এন্ট্রি
          </button>
        </div>
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {activities.length === 0 ? (
            <div className="text-xs text-slate-500">লগ নেই।</div>
          ) : (
            activities.map((a) => (
              <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs flex justify-between items-start gap-2">
                <div>
                  <b>[{a.type}] {a.title}</b> <small className="text-slate-500">({a.date})</small>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5">{a.sum}</div>
                </div>
                <button type="button" onClick={() => onDeleteActivity(a.id)} className="text-rose-600">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b border-slate-200 pb-2">
              <h3 className="font-bold text-sm">মিটিং / উইচ্যাট লগ</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="px-2 py-1 rounded border">✕</button>
            </div>
            <select value={type} onChange={(e) => setType(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option>Office Meeting</option>
              <option>Field Visit</option>
              <option>WeChat Group Update</option>
              <option>Delivery</option>
            </select>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="বিষয় *" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <textarea rows={3} value={sum} onChange={(e) => setSum(e.target.value)} placeholder="বিস্তারিত" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 rounded-lg border">বাতিল</button>
              <button
                type="button"
                onClick={async () => {
                  if (!title.trim()) return onToast('বিষয় দিন');
                  await onSaveActivity({ id: `a_${Date.now()}`, type, date, title: title.trim(), sum: sum.trim() }, true);
                  setModalOpen(false);
                  setTitle('');
                  setSum('');
                  onToast('সেভ হয়েছে!');
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
              >
                সেভ
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

interface ReportsTabProps {
  profile: UserProfile;
  customers: Customer[];
  proofs: VisitProof[];
  onPrintHtml: (html: string) => void;
  onOpenPPT: () => void;
}

export const ReportsTab: React.FC<ReportsTabProps> = ({
  profile,
  customers,
  proofs,
  onPrintHtml,
  onOpenPPT,
}) => {
  const [rDate, setRDate] = useState(new Date().toISOString().slice(0, 10));
  const [rNote, setRNote] = useState('');

  const filteredProofs = proofs.filter((x) => !rDate || x.date === rDate);
  const paperId = 'salesReportPaper';
  const getHtml = () => document.getElementById(paperId)?.innerHTML || '';

  return (
    <div className="space-y-3">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">তারিখ</label>
            <input type="date" value={rDate} onChange={(e) => setRDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">নোট</label>
            <input value={rNote} onChange={(e) => setRNote(e.target.value)} placeholder="Daily Sales Report" className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void downloadElementAsPdf(paperId, 'Sales_Report')}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white"
          >
            <Download className="w-3.5 h-3.5" /> PDF ফাইল
          </button>
          <button type="button" onClick={() => onPrintHtml(getHtml())} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 text-white">
            <Printer className="w-3.5 h-3.5" /> PDF প্রিন্ট
          </button>
          <button type="button" onClick={() => downloadWordDoc(getHtml(), 'Sales_Report')} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white">
            <FileText className="w-3.5 h-3.5" /> Word (.doc)
          </button>
          <button type="button" onClick={() => exportCustomersExcel(profile.company, customers, proofs)} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel (.xls)
          </button>
          <button type="button" onClick={onOpenPPT} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700">
            <Presentation className="w-3.5 h-3.5" /> PPT
          </button>
          <button type="button" onClick={() => setRDate('')} className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700">
            সব তারিখ
          </button>
        </div>
      </div>

      <div id={paperId} className="report-paper">
        <div className="report-paper-hd">
          <div>
            <h2 className="text-lg font-extrabold text-emerald-800">{profile.company}</h2>
            <small>{profile.address}</small>
            <br />
            <b>{profile.name}</b> ({profile.role})
          </div>
          <div style={{ textAlign: 'right' }}>
            <b>SALES REPORT</b>
            <br />
            {rDate || 'সকল তারিখ'}
          </div>
        </div>

        {rNote && (
          <div style={{ padding: '7px', background: '#fef2f2', marginBottom: '10px', borderRadius: '6px' }}>
            {rNote}
          </div>
        )}

        <div className="report-paper-ttl">১. কাস্টমার লিস্ট ({customers.length})</div>
        <table className="opus-tbl">
          <thead>
            <tr>
              <th>নাম ও মোবাইল</th>
              <th>পেশা ও এলাকা</th>
              <th>গাড়ি</th>
              <th>স্ট্যাটাস</th>
            </tr>
          </thead>
          <tbody>
            {customers.length === 0 ? (
              <tr>
                <td colSpan={4}>খালি</td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id}>
                  <td>{c.name} ({c.phone})</td>
                  <td>{c.comp || '—'} · {c.loc || '—'}</td>
                  <td>{c.veh || '—'}</td>
                  <td>{c.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="report-paper-ttl">২. ভিজিট প্রুফ ও ছবি ({filteredProofs.length})</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
          {filteredProofs.length === 0 ? (
            <div>কোনো প্রুফ নেই।</div>
          ) : (
            filteredProofs.map((x, i) => {
              const firstImg = x.mediaItems?.find((m) => m.type === 'image' && m.url);
              const isOff = x.visitType === 'Official / Others';
              return (
                <div key={x.id} style={{ border: '1px solid #cbd5e1', borderRadius: '7px', padding: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <b>#{i + 1} {x.name}</b>
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: isOff ? '#fef3c7' : '#d1fae5',
                        color: isOff ? '#92400e' : '#065f46',
                      }}
                    >
                      {isOff ? x.activityCategory || 'Official / Others' : 'Customer Visit'}
                    </span>
                  </div>
                  {x.phone ? <small>({x.phone})</small> : null}
                  <div>
                    <small>{x.veh || x.comp || ''} · {x.shortLoc || '—'}</small>
                  </div>
                  <p style={{ marginTop: '4px' }}>{x.notes || ''}</p>
                  {firstImg && (
                    <img
                      src={firstImg.url}
                      alt={x.name}
                      referrerPolicy="no-referrer"
                      style={{ width: '100%', maxHeight: '160px', objectFit: 'contain', marginTop: '6px' }}
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface SettingsTabProps {
  uid?: string | null;
  state: WorkspaceState;
  connectedEmail: string | null;
  hasSheetsToken: boolean;
  sheetsBusy: boolean;
  onSaveProfile: (profile: UserProfile, pin: string) => Promise<void>;
  onChangeLang: (lang: Lang) => Promise<void>;
  onConnectGoogleSheets: () => Promise<void>;
  onCreateBackupSheet: () => Promise<void>;
  onRequestSyncSheet: () => void;
  onOpenMobileVisitMode: () => void;
  onOpenShowroom?: () => void;
  onOpenStationery?: () => void;
  onRestoreBackup: (data: WorkspaceState) => Promise<void>;
  onFactoryReset: () => Promise<void>;
  onOpenVCard: () => void;
  onToast: (msg: string) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  uid,
  state,
  connectedEmail,
  hasSheetsToken,
  sheetsBusy,
  onSaveProfile,
  onChangeLang,
  onConnectGoogleSheets,
  onCreateBackupSheet,
  onRequestSyncSheet,
  onOpenMobileVisitMode,
  onOpenShowroom,
  onOpenStationery,
  onRestoreBackup,
  onFactoryReset,
  onOpenVCard,
  onToast,
}) => {
  const [p, setP] = useState<UserProfile>(state.profile);
  const [pin, setPin] = useState(state.pin);
  const [htmlTemplateType, setHtmlTemplateType] = useState<'visit' | 'weekly' | 'showroom'>('visit');
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  React.useEffect(() => {
    setP(state.profile);
    setPin(state.pin);
  }, [state.profile, state.pin]);

  const lang = state.lang;
  const originBase =
    typeof window !== 'undefined'
      ? window.location.origin.replace('://ais-dev-', '://ais-pre-')
      : '';
  const mobileVisitUrl = originBase ? `${originBase}/?mode=visit#visit` : '/?mode=visit#visit';
  const showroomShareUrl = originBase
    ? `${originBase}/?mode=showroom${uid ? `&owner=${encodeURIComponent(uid)}` : ''}#showroom`
    : '/?mode=showroom#showroom';
  const showroomAdminUrl = originBase
    ? `${originBase}/?mode=showroom-admin#showroom-admin`
    : '/?mode=showroom-admin#showroom-admin';
  const stationeryUrl = originBase ? `${originBase}/?mode=stationery#stationery` : '/?mode=stationery#stationery';

  const generatedHtmlCode =
    htmlTemplateType === 'visit'
      ? generateMarketVisitHtml(p, state.vehicles)
      : htmlTemplateType === 'weekly'
        ? generateWeeklyPlanHtml(p, state.plans)
        : generateOnlineShowroomHtml(p, state.vehicles);

  const folderStats = [
    { name: 'customers', label: tr(lang, 'কাস্টমার ফোল্ডার', 'Customers Folder'), count: state.customers.length },
    { name: 'quotations', label: tr(lang, 'কোটেশন ফোল্ডার', 'Quotations Folder'), count: state.quotations.length },
    { name: 'proofs', label: tr(lang, 'ভিজিট প্রুফ ফোল্ডার', 'Visit Proofs Folder'), count: state.proofs.length },
    { name: 'vehicles', label: tr(lang, 'গাড়ি ক্যাটালগ ফোল্ডার', 'Vehicles Folder'), count: state.vehicles.length },
    { name: 'competitors', label: tr(lang, 'কম্পিটিটর ফোল্ডার', 'Competitors Folder'), count: state.competitors.length },
    { name: 'registrations', label: tr(lang, 'BRTA ও রেজিস্ট্রেশন', 'BRTA & Renewals'), count: state.registrations.length },
    { name: 'ledger', label: tr(lang, 'বুকিং লেজার ফোল্ডার', 'Booking Ledger Folder'), count: state.ledger.length },
    { name: 'testDrives', label: tr(lang, 'টেস্ট ড্রাইভ ফোল্ডার', 'Test Drives Folder'), count: state.testDrives.length },
    { name: 'expenses', label: tr(lang, 'TA/DA খরচ ফোল্ডার', 'TA/DA Expenses Folder'), count: state.expenses.length },
    { name: 'brokers', label: tr(lang, 'ব্রোকার ফোল্ডার', 'Brokers Folder'), count: state.brokers.length },
    { name: 'services', label: tr(lang, 'ফ্রি সার্ভিস ফোল্ডার', 'Free Services Folder'), count: state.services.length },
    { name: 'activities', label: tr(lang, 'মিটিং ও উইচ্যাট ফোল্ডার', 'Activities / WeChat'), count: state.activities.length },
    { name: 'playbook', label: tr(lang, 'প্লে-বুক ফোল্ডার', 'Playbook Folder'), count: state.playbook.length },
    { name: 'stationery', label: tr(lang, 'স্টেশনারি বিভাগ', 'Stationery Hub'), count: state.stationery.length },
    { name: 'checkins', label: tr(lang, 'ফিল্ড Check-In', 'Field Check-Ins'), count: state.checkins.length },
    { name: 'deliveries', label: tr(lang, 'ডেলিভারি চালান', 'Delivery Challans'), count: state.deliveries.length },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Profile, Dual Brand, Language & PIN */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold">
            {tr(lang, 'প্রোফাইল, ডুয়াল ব্র্যান্ড, ডিফল্ট ভাষা ও PIN', 'Profile, Dual Brand, Default Language & PIN')}
          </h3>

          {/* Default Language Switcher */}
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-emerald-700" />
              {tr(lang, 'ডিফল্ট ভাষা (Default Language):', 'Default App Language:')}
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                className={`px-3 py-1 rounded-lg font-bold ${
                  lang === 'en' ? 'bg-emerald-700 text-white' : 'border border-slate-300 dark:border-slate-600'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('bn')}
                className={`px-3 py-1 rounded-lg font-bold ${
                  lang === 'bn' ? 'bg-emerald-700 text-white' : 'border border-slate-300 dark:border-slate-600'
                }`}
              >
                বাংলা
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                {tr(lang, 'কোম্পানি / লেটারহেড ব্র্যান্ড', 'Company / Official Brand Letterhead')}
              </label>
              <select
                value={p.brandMode || 'DUAL'}
                onChange={(e) => {
                  const bm = e.target.value as BrandMode;
                  const nextComp =
                    bm === 'OPUS'
                      ? 'OPUS INTERNATIONAL LTD.'
                      : bm === 'FAW'
                      ? 'FAW CHANGAN BD LIMITED'
                      : 'OPUS INTERNATIONAL LTD. | FAW CHANGAN BD LIMITED';
                  setP({ ...p, brandMode: bm, company: nextComp });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                <option value="DUAL">OPUS INTERNATIONAL LTD. &amp; FAW CHANGAN BD LIMITED (Dual)</option>
                <option value="OPUS">OPUS INTERNATIONAL LTD. (Only)</option>
                <option value="FAW">FAW CHANGAN BD LIMITED (Only)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'নাম', 'Name')}</label>
              <input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'পদবি', 'Designation')}</label>
              <input value={p.role} onChange={(e) => setP({ ...p, role: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'মোবাইল', 'Mobile')}</label>
              <input value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'ইমেইল', 'Email')}</label>
              <input value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'কোম্পানি শিরোনাম', 'Display Company Name')}</label>
              <input value={p.company} onChange={(e) => setP({ ...p, company: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'প্রধান অফিস', 'Head Office')}</label>
              <input value={p.address} onChange={(e) => setP({ ...p, address: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'ওয়ার্কশপ ঠিকানা', 'Workshop Address')}</label>
              <input value={p.workshop} onChange={(e) => setP({ ...p, workshop: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">BIN</label>
              <input value={p.bin} onChange={(e) => setP({ ...p, bin: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">TIN</label>
              <input value={p.tin} onChange={(e) => setP({ ...p, tin: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'স্বাক্ষরকারীর নাম', 'Signatory Name')}</label>
              <input value={p.sigName} onChange={(e) => setP({ ...p, sigName: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, 'পদবি (Signatory)', 'Signatory Title')}</label>
              <input value={p.sigTitle} onChange={(e) => setP({ ...p, sigTitle: e.target.value })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">{tr(lang, '৪-ডিজিট PIN লক', '4-Digit PIN Lock')}</label>
              <input type="password" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          </div>

          <div className="flex gap-2 flex-wrap pt-1">
            <button
              type="button"
              onClick={async () => {
                await onSaveProfile(p, pin.trim());
                onToast(tr(lang, 'প্রোফাইল ও ব্র্যান্ড সেভ হয়েছে!', 'Profile & brand saved!'));
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
            >
              {tr(lang, 'সেভ করুন', 'Save Profile')}
            </button>
            <button
              type="button"
              onClick={onOpenVCard}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700"
            >
              <CreditCard className="w-3.5 h-3.5" /> {tr(lang, 'ডিজিটাল ভিজিটিং কার্ড', 'Digital Visiting Card')}
            </button>
          </div>
        </div>

        {/* Cloud Backup: Google Sheets + Firebase Folders + JSON */}
        <div className="space-y-4">
          {/* Google Sheets Cloud Sync Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-1.5 text-emerald-800 dark:text-emerald-400">
                <FileSpreadsheet className="w-4 h-4" /> Google Sheets (100% Free · No Card)
              </h3>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                  hasSheetsToken || p.appsScriptUrl
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                {hasSheetsToken
                  ? 'Gmail Sheets Active'
                  : p.appsScriptUrl
                  ? 'Free Apps Script Active'
                  : 'Ready to Connect'}
              </span>
            </div>

            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {tr(
                lang,
                'কোনো ডেবিট বা ডুয়াল-কারেন্সি কার্ড লাগবে না! সাধারণ Gmail দিয়ে সম্পূর্ণ বিনামূল্যে Google Sheets ব্যবহার করুন (অথবা নিচের Free Apps Script ব্যবহার করুন):',
                '100% FREE with your normal Gmail — NO debit card or dual-currency card needed! Use built-in Gmail Sheets Sync or the free Apps Script webhook below:'
              )}
            </p>

            <div className="flex flex-wrap gap-2 text-xs">
              {!hasSheetsToken && (
                <button
                  type="button"
                  onClick={onConnectGoogleSheets}
                  disabled={sheetsBusy}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 font-semibold shadow-sm hover:bg-slate-50"
                >
                  <svg className="w-4 h-4" viewBox="0 0 48 48">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  Sign in with Google (Free Sheets)
                </button>
              )}

              {!state.profile.sheetId && (
                <button
                  type="button"
                  onClick={onCreateBackupSheet}
                  disabled={sheetsBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> {tr(lang, 'নতুন Google Sheet তৈরি করুন', 'Create New Backup Sheet')}
                </button>
              )}

              {state.profile.sheetId && (
                <>
                  <button
                    type="button"
                    onClick={onRequestSyncSheet}
                    disabled={sheetsBusy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${sheetsBusy ? 'animate-spin' : ''}`} />
                    {tr(lang, 'সব ডাটা Google Sheet-এ সিঙ্ক করুন', 'Sync All Data to Google Sheet')}
                  </button>
                  <a
                    href={state.profile.sheetUrl || `https://docs.google.com/spreadsheets/d/${state.profile.sheetId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open Sheet
                  </a>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  downloadVisitProofsCsv(state.proofs);
                  onToast(tr(lang, 'ভিজিট প্রুফ .CSV ডাউনলোড হয়েছে — সরাসরি Google Sheets-এ খুলতে পারবেন!', 'Visit Proofs .CSV downloaded — open directly in Google Sheets!'));
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Visits (.CSV)
              </button>
            </div>

            <div className="flex gap-2 items-center text-xs pt-1">
              <input
                value={p.sheetId || ''}
                onChange={(e) => setP({ ...p, sheetId: e.target.value })}
                placeholder="Existing Google Spreadsheet ID (optional)"
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
              />
              <button
                type="button"
                onClick={async () => {
                  const sid = (p.sheetId || '').trim();
                  const surl = sid ? `https://docs.google.com/spreadsheets/d/${sid}` : '';
                  await onSaveProfile({ ...p, sheetId: sid, sheetUrl: surl }, pin.trim());
                  onToast(tr(lang, 'Spreadsheet ID সেভ হয়েছে!', 'Spreadsheet ID saved!'));
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
              >
                Save ID
              </button>
            </div>

            {/* Zero-Card Free Apps Script Bridge */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2 text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="text-emerald-800 dark:text-emerald-400">
                  {tr(lang, 'বিকল্প সহজ উপায়: ফ্রি Apps Script (কার্ড ছাড়াই)', 'Alternative Free Method: Google Apps Script (Zero Card)')}
                </b>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(FREE_APPS_SCRIPT_CODE);
                      onToast(tr(lang, 'Apps Script কোড কপি হয়েছে! Google Sheet > Extensions > Apps Script-এ পেস্ট করুন।', 'Apps Script code copied! Paste in Sheet > Extensions > Apps Script.'));
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-white font-semibold"
                  >
                    <Copy className="w-3 h-3" /> Copy Script
                  </button>
                  {p.appsScriptUrl && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await syncAllViaAppsScript(p.appsScriptUrl || '', {
                            customers: state.customers,
                            proofs: state.proofs,
                            quotations: state.quotations,
                            plans: state.plans,
                            competitors: state.competitors,
                            registrations: state.registrations,
                          });
                          onToast(tr(lang, 'Apps Script-এর মাধ্যমে Google Sheet আপডেট পাঠানো হয়েছে!', 'Data sent to Google Sheet via Apps Script!'));
                        } catch (err) {
                          onToast(String(err));
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white font-semibold"
                    >
                      <RefreshCw className="w-3 h-3" /> Sync via Script
                    </button>
                  )}
                </div>
              </div>
              <p className="text-slate-500">
                {tr(
                  lang,
                  '১) Gmail দিয়ে sheets.google.com খুলুন ২) Extensions → Apps Script → উপরের Copy Script কোড পেস্ট করে Deploy → Web app (Anyone) করুন ৩) পাওয়া URL এখানে সেভ করুন:',
                  '1) Open sheets.google.com with Gmail  2) Extensions → Apps Script → Paste copied code & Deploy → Web app (Anyone)  3) Paste URL below:'
                )}
              </p>
              <div className="flex gap-2">
                <input
                  value={p.appsScriptUrl || ''}
                  onChange={(e) => setP({ ...p, appsScriptUrl: e.target.value })}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-num"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveProfile({ ...p, appsScriptUrl: (p.appsScriptUrl || '').trim() }, pin.trim());
                    onToast(tr(lang, 'Apps Script URL সেভ হয়েছে!', 'Apps Script URL saved!'));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-semibold"
                >
                  Save URL
                </button>
              </div>
            </div>
          </div>

          {/* Firebase Folder Hierarchy */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-emerald-700" /> {tr(lang, 'Firebase ক্লাউড ফোল্ডারসমূহ', 'Firebase Cloud Folders')}
              </h3>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                {connectedEmail ? connectedEmail : tr(lang, 'লোকাল মোড', 'Local Mode')}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {folderStats.map((f) => (
                <div
                  key={f.name}
                  className="flex justify-between items-center px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700"
                >
                  <span className="truncate">{f.label}</span>
                  <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">{f.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Backup & Restore */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-slate-600" /> {tr(lang, 'অফলাইন ব্যাকআপ ও রিস্টোর', 'JSON / Excel Backup & Restore')}
            </h3>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  safeSaveFile(
                    `Opus_SalesPro_V95_Backup_${new Date().toISOString().slice(0, 10)}.json`,
                    JSON.stringify(state, null, 2),
                    'application/json'
                  );
                  onToast(tr(lang, 'JSON ব্যাকআপ ডাউনলোড হয়েছে!', 'JSON backup downloaded!'));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Backup (.JSON)
              </button>

              <button
                type="button"
                onClick={() => exportCustomersExcel(state.profile.company, state.customers, state.proofs)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Customers (.xls)
              </button>

              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Restore (.json)
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = async (ev) => {
                      try {
                        const parsed = JSON.parse(String(ev.target?.result || '{}'));
                        await onRestoreBackup(parsed);
                        onToast(tr(lang, 'ব্যাকআপ রিস্টোর সফল!', 'Backup restored!'));
                      } catch {
                        onToast(tr(lang, 'ভুল ব্যাকআপ ফাইল', 'Invalid backup file'));
                      }
                    };
                    r.readAsText(f);
                  }}
                />
              </label>

              {confirmReset ? (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReset(false);
                      void onFactoryReset();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-700 text-white font-bold"
                  >
                    নিশ্চিত রিসেট?
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 font-semibold"
                  >
                    না
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-rose-600 text-white font-semibold"
                >
                  <CheckSquare className="w-3.5 h-3.5" /> Reset
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* AI Online Showroom & Stationery Direct Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Store className="w-4 h-4 text-emerald-700" />
              {tr(
                lang,
                'AI অনলাইন গাড়ির শোরুম (কাস্টমার লিংক + অ্যাডমিন এডিটর)',
                'AI Online Vehicle Showroom (Customer-Only Link)'
              )}
            </h3>
            {onOpenShowroom && (
              <button
                type="button"
                onClick={onOpenShowroom}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                অ্যাডমিন প্রিভিউ
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            নিচের লিংকটি শুধুমাত্র কাস্টমারদের দেখার ও পড়ার জন্য (এখানে অ্যাডমিন অ্যাক্সেস বা এডিট করার অপশন থাকবে না)। সব গাড়ির ছবি ও তথ্য আপনি গাড়ি ক্যাটালগ থেকে এডিট করবেন।
          </p>
          <div className="grid grid-cols-1 gap-2 text-xs">
            <input
              value={p.showroomHeadline || ''}
              onChange={(e) => setP({ ...p, showroomHeadline: e.target.value })}
              placeholder="শোরুমের শিরোনাম লিখুন (ঐচ্ছিক, যেমন: FAW & Changan Commercial Flagship)"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex gap-2">
              <input
                value={p.showroomSubtitle || ''}
                onChange={(e) => setP({ ...p, showroomSubtitle: e.target.value })}
                placeholder="শোরুম অফার সাবটাইটেল (যেমন: Flat ৳1L Cash Discount, 0% Hybrid...)"
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={async () => {
                  await onSaveProfile(p, pin.trim());
                  onToast(tr(lang, 'শোরুম টেক্সট আপডেট হয়েছে!', 'Showroom headline saved!'));
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0b1f3b] text-white font-semibold shrink-0"
              >
                Save
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <input
              readOnly
              value={showroomShareUrl}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(showroomShareUrl);
                onToast(tr(lang, 'কাস্টমার শোরুম লিংক কপি হয়েছে!', 'Customer Showroom link copied!'));
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> কপি
            </button>
            <button
              type="button"
              onClick={() => {
                const html = generateOnlineShowroomHtml(p, state.vehicles);
                safeSaveFile('opus-ai-showroom.html', html, 'text/html');
                onToast('Customer Online Showroom (.html) ডাউনলোড হয়েছে!');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-semibold"
              title="Download standalone HTML showroom"
            >
              <Download className="w-3.5 h-3.5" /> .HTML
            </button>
          </div>
          <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <div className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
              অ্যাডমিন শোরুম কন্ট্রোল আলাদা লিংক (ছবি/দাম/HTML নিয়ন্ত্রণ):
            </div>
            <div className="flex items-center gap-2 text-xs">
              <input
                readOnly
                value={showroomAdminUrl}
                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(showroomAdminUrl);
                  onToast(tr(lang, 'অ্যাডমিন শোরুম কন্ট্রোল লিংক কপি হয়েছে!', 'Showroom Admin link copied!'));
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
              >
                <Copy className="w-3.5 h-3.5" /> Admin কপি
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Package className="w-4 h-4 text-amber-600" />
              {tr(lang, 'স্টেশনারি ও অ্যাডভান্স অ্যাডজাস্টমেন্ট হাব', 'Stationery & Miss Phoebe Adjustment Hub')}
            </h3>
            {onOpenStationery && (
              <button
                type="button"
                onClick={onOpenStationery}
                className="px-3 py-1.5 rounded-lg bg-[#0b1f3b] hover:bg-slate-800 text-white text-xs font-bold"
              >
                স্টেশনারি খুলুন
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            অফিস স্টেশনারি রিকোয়ারমেন্ট কোটেশন, মিস ফিবি (Miss Phoebe) থেকে নেওয়া অ্যাডভান্স, ক্যাশ মেমো ছবি ও বাকি/ফেরত টাকার হিসাব সম্পূর্ণ আলাদা ফোল্ডারে রাখুন।
          </p>
          <div className="flex items-center gap-2 text-xs">
            <input
              readOnly
              value={stationeryUrl}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(stationeryUrl);
                onToast(tr(lang, 'স্টেশনারি লিংক কপি হয়েছে!', 'Stationery hub link copied!'));
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> কপি
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Market Visit Companion + Copyable Standalone HTML Code */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-rose-600" />
              {tr(
                lang,
                'মোবাইল মার্কেট ভিজিট ফর্ম অ্যাপ (সরাসরি ল্যাপটপে সিঙ্ক) ও HTML কোড',
                'Separate Mobile Market Visit Form App (Live Sync to Laptop) & HTML Code'
              )}
            </h3>
            <p className="text-[11px] text-slate-500">
              {tr(
                lang,
                'নিচের লিংকটি মোবাইলে ওপেন করে "Add to Home Screen" দিন এবং একই Gmail দিয়ে লগইন করুন। মোবাইল থেকে আপলোড করা প্রতিটি ছবি, ভিডিও, অডিও ও লোকেশন সরাসরি আপনার ল্যাপটপে চলে আসবে!',
                'Open the Mobile Form link below on your phone, tap Add to Home Screen, and sign in with the same Gmail. Every visit uploaded from mobile appears live on your Laptop!'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={onOpenMobileVisitMode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              <Smartphone className="w-3.5 h-3.5" /> {tr(lang, 'মার্কেট ভিজিট মোড খুলুন', 'Open Mobile Visit Form')}
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(mobileVisitUrl);
                onToast(tr(lang, 'মোবাইল ফর্ম অ্যাপ লিংক কপি হয়েছে!', 'Mobile Visit App link copied!'));
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Mobile App Link
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Opus Market Visit Mobile Form (Open on Phone & Sign in with same Gmail to sync to Laptop):\n${mobileVisitUrl}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
            >
              <Send className="w-3.5 h-3.5" /> {tr(lang, 'ফোনে WhatsApp-এ পাঠান', 'Send Link to Phone')}
            </a>
          </div>
        </div>
        <div className="text-[11px] font-mono-num bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-lg truncate">
          Mobile App URL: {mobileVisitUrl}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setHtmlTemplateType('visit')}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                htmlTemplateType === 'visit' ? 'bg-[#0b1f3b] text-white' : 'border border-slate-200 dark:border-slate-700'
              }`}
            >
              Opus Market Visit Form (.html)
            </button>
            <button
              type="button"
              onClick={() => setHtmlTemplateType('weekly')}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                htmlTemplateType === 'weekly' ? 'bg-[#0b1f3b] text-white' : 'border border-slate-200 dark:border-slate-700'
              }`}
            >
              Weekly Plan Sheet (.html)
            </button>
            <button
              type="button"
              onClick={() => setHtmlTemplateType('showroom')}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                htmlTemplateType === 'showroom' ? 'bg-[#0b1f3b] text-white' : 'border border-slate-200 dark:border-slate-700'
              }`}
            >
              Customer AI Showroom (.html)
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(generatedHtmlCode);
                onToast(tr(lang, 'সম্পূর্ণ HTML কোড কপি হয়েছে!', 'Full HTML code copied to clipboard!'));
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Full HTML Code
            </button>
            <button
              type="button"
              onClick={() => {
                const fname =
                  htmlTemplateType === 'visit'
                    ? 'opus-market-visit.html'
                    : htmlTemplateType === 'weekly'
                      ? 'opus-weekly-plan.html'
                      : 'opus-ai-showroom.html';
                safeSaveFile(fname, generatedHtmlCode, 'text/html');
                onToast(`${fname} downloaded!`);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
            >
              <Download className="w-3.5 h-3.5" /> Download .html
            </button>
            <button
              type="button"
              onClick={() => setShowHtmlPreview((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold"
            >
              <Code2 className="w-3.5 h-3.5" /> {showHtmlPreview ? 'Hide Code' : 'View Code'}
            </button>
          </div>
        </div>

        {showHtmlPreview && (
          <textarea
            rows={10}
            readOnly
            value={generatedHtmlCode}
            className="w-full px-3 py-2 text-[11px] font-mono-num rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
        )}
      </div>
    </div>
  );
};
