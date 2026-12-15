import {
  CompetitorEntry,
  Customer,
  Quotation,
  RegistrationEntry,
  SalesPlans,
  VisitProof,
} from '../types';
import { getSheetsAccessToken } from './firebase';

const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface SheetCreateResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
}

export interface FieldVisitSheetExtras {
  leadStatus?: string;
  dealStage?: string;
  followUpDate?: string;
  referredBy?: string;
  missingDocs?: string;
  expenseAmt?: number;
}

async function sheetsFetch(url: string, init: RequestInit): Promise<any> {
  const token = getSheetsAccessToken();
  if (!token) {
    throw new Error('NO_SHEETS_TOKEN');
  }
  const resp = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers || {}),
    },
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg = json?.error?.message || `Google Sheets API Error (${resp.status})`;
    throw new Error(msg);
  }
  return json;
}

export async function createBackupSpreadsheet(title: string): Promise<SheetCreateResult> {
  const body = {
    properties: { title },
    sheets: [
      { properties: { title: 'Customers' } },
      { properties: { title: 'VisitProofs' } },
      { properties: { title: 'Quotations' } },
      { properties: { title: 'WeeklyPlan' } },
      { properties: { title: 'Competitors' } },
      { properties: { title: 'BRTA_Registrations' } },
    ],
  };
  const data = await sheetsFetch(SHEETS_API, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
  };
}

export async function syncAllToSpreadsheet(
  spreadsheetId: string,
  payload: {
    customers: Customer[];
    proofs: VisitProof[];
    quotations: Quotation[];
    plans: SalesPlans;
    competitors?: CompetitorEntry[];
    registrations?: RegistrationEntry[];
  }
): Promise<void> {
  const meta = await sheetsFetch(`${SHEETS_API}/${spreadsheetId}?fields=sheets.properties.title`, {
    method: 'GET',
  });
  const existingTitles: string[] = (meta.sheets || [])
    .map((s: any) => s.properties?.title)
    .filter(Boolean);
  const requiredTabs = [
    'Customers',
    'VisitProofs',
    'Quotations',
    'WeeklyPlan',
    'Competitors',
    'BRTA_Registrations',
  ];
  const missing = requiredTabs.filter((t) => !existingTitles.includes(t));

  if (missing.length > 0) {
    await sheetsFetch(`${SHEETS_API}/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((t) => ({ addSheet: { properties: { title: t } } })),
      }),
    });
  }

  const custRows = [
    [
      'SL',
      'Name',
      'Phone',
      'Email',
      'Designation',
      'Organization',
      'Profession',
      'Area',
      'Model',
      'Budget',
      'Status',
      'Deal Stage',
      'Referred By',
      'Docs Ready',
      'FollowUpDate',
      'Notes',
    ],
    ...payload.customers.map((c, idx) => [
      idx + 1,
      c.name,
      c.phone,
      c.email || '',
      c.desig || '',
      c.org || '',
      c.comp || '',
      c.loc || '',
      c.veh || '',
      c.bud || '',
      c.status,
      c.dealStage || 'Inquiry',
      c.referredBy || '',
      `${(c.docs || []).filter(Boolean).length}/6`,
      c.fdate || '',
      c.notes || '',
    ]),
  ];

  const proofRows = [
    [
      'SL',
      'Date',
      'Visit Type',
      'Customer/Activity',
      'Phone',
      'Category',
      'Model',
      'Short Area',
      'Full Location',
      'Google Map URL',
      'Media Count',
      'Notes',
    ],
    ...payload.proofs.map((p, idx) => [
      idx + 1,
      p.date,
      p.visitType || 'Customer',
      p.name,
      p.phone || '',
      p.visitType === 'Official / Others'
        ? p.activityCategory || p.comp || 'Official / Others'
        : p.comp || '',
      p.veh || '',
      p.shortLoc || '',
      p.loc || '',
      p.mapUrl || (p.hasCoords ? `https://maps.google.com/?q=${p.lat},${p.lng}` : ''),
      (p.mediaItems || []).length,
      p.notes || '',
    ]),
  ];

  const quoteRows = [
    [
      'SL',
      'Ref No',
      'Date',
      'Valid Until',
      'Customer',
      'Organization',
      'Phone',
      'Vehicle',
      'Mode',
      'Qty',
      'Down Payment',
      'EMI',
      'Final Total',
    ],
    ...payload.quotations.map((q, idx) => [
      idx + 1,
      q.refNo,
      q.date,
      q.validUntil,
      q.custName,
      q.custOrg,
      q.custPhone,
      q.vehTitle,
      q.mode,
      q.qty,
      q.dpAmt,
      q.emiAmt,
      q.finalTotal,
    ]),
  ];

  const weeklyRows = [
    [
      'Week Title',
      payload.plans.weekTitle || 'Weekly Action Plan',
      'Range',
      payload.plans.weekRange || '',
      'CEO Note',
      payload.plans.ceoNote || '',
      '',
    ],
    ['Day', 'Date', 'Area / Route', 'Client / Market', 'Activity / Vehicle', 'Expected Outcome', 'Status'],
    ...(payload.plans.weeklyRows || []).map((r) => [
      r.day,
      r.date,
      r.area,
      r.client,
      r.activity,
      r.outcome,
      r.status,
    ]),
    ['', '', '', '', '', '', ''],
    ['Day-by-Day Meeting Log', 'Date', 'Details', '', '', '', ''],
    ...(payload.plans.dayPlans || []).map((d, idx) => [idx + 1, d.date, d.text, '', '', '', '']),
  ];

  const compRows = [
    [
      'SL',
      'Our Vehicle',
      'Competitor Brand',
      'Competitor Model',
      'Competitor Price',
      'Engine',
      'Payload',
      'Warranty',
      'OPUS Advantages',
      'Boss 1-Line Pitch',
    ],
    ...(payload.competitors || []).map((c, idx) => [
      idx + 1,
      c.ourVehName,
      c.compBrand,
      c.compModel,
      c.compPrice,
      c.compEngine || '',
      c.compPayload || '',
      c.compWarranty || '',
      (c.ourAdvantage || []).join(' | '),
      c.bossSummaryPoint || '',
    ]),
  ];

  const regRows = [
    [
      'SL',
      'Customer',
      'Phone',
      'Vehicle',
      'Chassis',
      'Reg No',
      'BRTA Stage',
      'Fitness Due',
      'Insurance Due',
      'Permit Due',
      'Notes',
    ],
    ...(payload.registrations || []).map((r, idx) => [
      idx + 1,
      r.cust,
      r.phone || '',
      r.model,
      r.chassis || '',
      r.regNo || '',
      r.stage,
      r.fitnessDue || '',
      r.insuranceDue || '',
      r.permitDue || '',
      r.notes || '',
    ]),
  ];

  await sheetsFetch(`${SHEETS_API}/${spreadsheetId}/values:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: 'Customers!A1', values: custRows },
        { range: 'VisitProofs!A1', values: proofRows },
        { range: 'Quotations!A1', values: quoteRows },
        { range: 'WeeklyPlan!A1', values: weeklyRows },
        { range: 'Competitors!A1', values: compRows },
        { range: 'BRTA_Registrations!A1', values: regRows },
      ],
    }),
  });
}

export async function appendProofRowToSheet(
  spreadsheetId: string,
  p: VisitProof,
  extras?: FieldVisitSheetExtras
): Promise<void> {
  const row = [
    new Date().toISOString().slice(0, 16).replace('T', ' '),
    p.date,
    p.visitType || 'Customer',
    p.name,
    p.phone || '',
    p.visitType === 'Official / Others'
      ? p.activityCategory || p.comp || 'Official / Others'
      : p.comp || '',
    p.veh || '',
    p.shortLoc || '',
    p.loc || '',
    p.mapUrl || (p.hasCoords ? `https://maps.google.com/?q=${p.lat},${p.lng}` : ''),
    (p.mediaItems || []).length,
    p.notes || '',
    extras?.leadStatus || (p.visitType === 'Official / Others' ? 'Official Activity' : 'New'),
    extras?.dealStage || (p.visitType === 'Official / Others' ? p.activityCategory || 'Official / Others' : 'Inquiry'),
    extras?.followUpDate || '',
    extras?.referredBy || '',
    extras?.missingDocs || '',
    extras?.expenseAmt || 0,
  ];
  await sheetsFetch(
    `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent('VisitProofs!A1')}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({ values: [row] }),
    }
  );
}

export const FREE_APPS_SCRIPT_CODE = `function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var body = JSON.parse(e.postData.contents || '{}');

  function upsertSheet(name, headers, rows, replaceAll) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (replaceAll) {
      sh.clearContents();
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      if (rows.length > 0) sh.getRange(2, 1, rows.length, headers.length).setValues(rows);
    } else {
      if (sh.getLastRow() === 0) sh.appendRow(headers);
      rows.forEach(function(r) { sh.appendRow(r); });
    }
  }

  if (body.type === 'visit' && body.row) {
    upsertSheet('VisitProofs',
      ['Timestamp','Date','Visit Type','Customer/Activity','Phone','Category','Model','Short Area','Full Location','Google Map URL','Media Count','Notes','Lead Status','Pipeline Stage','FollowUp Date','Referred By','Missing Docs','TA/DA Expense'],
      [body.row], false);
  } else if (body.type === 'full') {
    if (body.customers) upsertSheet('Customers', ['SL','Name','Phone','Email','Designation','Organization','Profession','Area','Model','Budget','Status','Deal Stage','Referred By','Docs Ready','FollowUpDate','Notes'], body.customers, true);
    if (body.proofs) upsertSheet('VisitProofs', ['SL','Date','Visit Type','Customer/Activity','Phone','Category','Model','Short Area','Full Location','Google Map URL','Media Count','Notes'], body.proofs, true);
    if (body.quotations) upsertSheet('Quotations', ['SL','Ref No','Date','Valid Until','Customer','Organization','Phone','Vehicle','Mode','Qty','Down Payment','EMI','Final Total'], body.quotations, true);
    if (body.weekly) upsertSheet('WeeklyPlan', ['Day','Date','Area / Route','Client / Market','Activity / Vehicle','Expected Outcome','Status'], body.weekly, true);
    if (body.competitors) upsertSheet('Competitors', ['SL','Our Vehicle','Competitor Brand','Model','Price','Engine','Payload','Warranty','Our Advantage','Boss Pitch'], body.competitors, true);
    if (body.registrations) upsertSheet('BRTA_Registrations', ['SL','Customer','Phone','Model','Chassis','Reg No','Stage','Fitness Due','Insurance Due','Permit Due','Notes'], body.registrations, true);
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}`;

export async function appendVisitToAppsScript(
  webhookUrl: string,
  p: VisitProof,
  extras?: FieldVisitSheetExtras
): Promise<void> {
  const url = webhookUrl.trim();
  if (!url) return;
  const row = [
    new Date().toISOString().slice(0, 16).replace('T', ' '),
    p.date,
    p.visitType || 'Customer',
    p.name,
    p.phone || '',
    p.visitType === 'Official / Others'
      ? p.activityCategory || p.comp || 'Official / Others'
      : p.comp || '',
    p.veh || '',
    p.shortLoc || '',
    p.loc || '',
    p.mapUrl || (p.hasCoords ? `https://maps.google.com/?q=${p.lat},${p.lng}` : ''),
    (p.mediaItems || []).length,
    p.notes || '',
    extras?.leadStatus || (p.visitType === 'Official / Others' ? 'Official Activity' : 'New'),
    extras?.dealStage || (p.visitType === 'Official / Others' ? p.activityCategory || 'Official / Others' : 'Inquiry'),
    extras?.followUpDate || '',
    extras?.referredBy || '',
    extras?.missingDocs || '',
    extras?.expenseAmt || 0,
  ];
  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ type: 'visit', row }),
  });
}

export async function syncAllViaAppsScript(
  webhookUrl: string,
  payload: {
    customers: Customer[];
    proofs: VisitProof[];
    quotations: Quotation[];
    plans: SalesPlans;
    competitors?: CompetitorEntry[];
    registrations?: RegistrationEntry[];
  }
): Promise<void> {
  const url = webhookUrl.trim();
  if (!url) throw new Error('Apps Script URL is empty');
  const customers = payload.customers.map((c, idx) => [
    idx + 1,
    c.name,
    c.phone,
    c.email || '',
    c.desig || '',
    c.org || '',
    c.comp || '',
    c.loc || '',
    c.veh || '',
    c.bud || '',
    c.status,
    c.dealStage || 'Inquiry',
    c.referredBy || '',
    `${(c.docs || []).filter(Boolean).length}/6`,
    c.fdate || '',
    c.notes || '',
  ]);
  const proofs = payload.proofs.map((p, idx) => [
    idx + 1,
    p.date,
    p.visitType || 'Customer',
    p.name,
    p.phone || '',
    p.visitType === 'Official / Others'
      ? p.activityCategory || p.comp || 'Official / Others'
      : p.comp || '',
    p.veh || '',
    p.shortLoc || '',
    p.loc || '',
    p.mapUrl || (p.hasCoords ? `https://maps.google.com/?q=${p.lat},${p.lng}` : ''),
    (p.mediaItems || []).length,
    p.notes || '',
  ]);
  const quotations = payload.quotations.map((q, idx) => [
    idx + 1,
    q.refNo,
    q.date,
    q.validUntil,
    q.custName,
    q.custOrg,
    q.custPhone,
    q.vehTitle,
    q.mode,
    q.qty,
    q.dpAmt,
    q.emiAmt,
    q.finalTotal,
  ]);
  const weekly = (payload.plans.weeklyRows || []).map((r) => [
    r.day,
    r.date,
    r.area,
    r.client,
    r.activity,
    r.outcome,
    r.status,
  ]);
  const competitors = (payload.competitors || []).map((c, idx) => [
    idx + 1,
    c.ourVehName,
    c.compBrand,
    c.compModel,
    c.compPrice,
    c.compEngine || '',
    c.compPayload || '',
    c.compWarranty || '',
    (c.ourAdvantage || []).join(' | '),
    c.bossSummaryPoint || '',
  ]);
  const registrations = (payload.registrations || []).map((r, idx) => [
    idx + 1,
    r.cust,
    r.phone || '',
    r.model,
    r.chassis || '',
    r.regNo || '',
    r.stage,
    r.fitnessDue || '',
    r.insuranceDue || '',
    r.permitDue || '',
    r.notes || '',
  ]);
  await fetch(url, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      type: 'full',
      customers,
      proofs,
      quotations,
      weekly,
      competitors,
      registrations,
    }),
  });
}

export function downloadVisitProofsCsv(proofs: VisitProof[]): void {
  const headers = [
    'SL',
    'Date',
    'Visit Type',
    'Customer/Activity',
    'Phone',
    'Category',
    'Model',
    'Short Area',
    'Location',
    'Google Map URL',
    'Media Count',
    'Notes',
  ];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = proofs.map((p, idx) =>
    [
      idx + 1,
      p.date,
      p.visitType || 'Customer',
      p.name,
      p.phone || '',
      p.visitType === 'Official / Others'
        ? p.activityCategory || p.comp || 'Official / Others'
        : p.comp || '',
      p.veh || '',
      p.shortLoc || '',
      p.loc || '',
      p.mapUrl || (p.hasCoords ? `https://maps.google.com/?q=${p.lat},${p.lng}` : ''),
      (p.mediaItems || []).length,
      p.notes || '',
    ]
      .map(esc)
      .join(',')
  );
  const csv = '\ufeff' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Opus_Visit_Proofs_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
