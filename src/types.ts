export type Lang = 'bn' | 'en';

export type CustomerStatus = 'New' | 'Hot' | 'Warm' | 'Follow-up' | 'Closed-Won' | 'Lost';

export type DealStage =
  | 'Inquiry'
  | 'Test Drive'
  | 'Quotation'
  | 'Docs Ready'
  | 'Booking'
  | 'Delivery';

export type TabKey =
  | 'dashboard'
  | 'quotation'
  | 'policy'
  | 'target'
  | 'customers'
  | 'proofs'
  | 'vehicles'
  | 'showroomAdmin'
  | 'intelligence'
  | 'pipeline'
  | 'ops'
  | 'stationery'
  | 'playbook'
  | 'activities'
  | 'reports'
  | 'settings';

export type BrandMode = 'DUAL' | 'OPUS' | 'FAW';

export interface UserProfile {
  name: string;
  role: string;
  phone: string;
  email: string;
  company: string;
  brandMode?: BrandMode;
  address: string;
  workshop: string;
  bin: string;
  tin: string;
  sigName: string;
  sigTitle: string;
  goal: number;
  sheetId?: string;
  sheetUrl?: string;
  appsScriptUrl?: string;
  showroomHeadline?: string;
  showroomSubtitle?: string;
  regularStationery?: StationeryPresetItem[];
}

export interface StationeryPresetItem {
  name: string;
  unit: string;
  estRate: number;
}

export interface DayPlanItem {
  date: string;
  text: string;
}

export interface WeeklyPlanRow {
  day: string;
  date: string;
  area: string;
  client: string;
  activity: string;
  outcome: string;
  status: 'Planned' | 'Done' | 'Pending';
}

export interface SalesPlans {
  ceoNote: string;
  weeklyPlan: string;
  dayPlans: DayPlanItem[];
  weekTitle?: string;
  weekRange?: string;
  weeklyRows?: WeeklyPlanRow[];
  rawPasteFormat?: string;
}

export interface TimelineEntry {
  t: string;
  msg: string;
}

export interface Customer {
  id: string;
  ownerId?: string;
  name: string;
  phone: string;
  email: string;
  desig?: string;
  org?: string;
  comp: string;
  loc: string;
  veh: string;
  bud: string;
  status: CustomerStatus;
  dealStage?: DealStage;
  referredBy?: string;
  lostReason?: string;
  noWa?: boolean;
  fdate: string;
  docs: boolean[];
  notes: string;
  sentMark?: boolean;
  timeline?: TimelineEntry[];
}

export interface MediaItem {
  id: string;
  type: 'image' | 'video' | 'audio';
  name: string;
  url: string;
  storagePath?: string;
  mimeType: string;
  localId?: string;
}

export interface VisitProof {
  id: string;
  ownerId?: string;
  visitType?: 'Customer' | 'Official / Others';
  activityCategory?: string;
  name: string;
  phone: string;
  comp: string;
  veh: string;
  dt: string;
  date: string;
  loc: string;
  shortLoc: string;
  mapUrl?: string;
  lat?: number;
  lng?: number;
  hasCoords?: boolean;
  notes: string;
  mediaItems: MediaItem[];
}

export interface BrochureRow {
  label: string;
  value: string;
}

export interface Vehicle {
  id: string;
  ownerId?: string;
  name: string;
  model: string;
  cat: string;
  cashPrice: number;
  askPrice: number;
  instPrice: number;
  disc: number;
  comm: number;
  img: string;
  brochImg: string;
  url: string;
  specs: string;
  engine?: string;
  power?: string;
  trans?: string;
  ac?: string;
  tyre?: string;
  tank?: string;
  wb?: string;
  gc?: string;
  dim?: string;
  brake?: string;
  seat?: string;
  warranty?: string;
  service?: string;
  showInShowroom?: boolean;
  galleryImgs?: string[];
  brochureTable?: BrochureRow[];
}

export interface Quotation {
  id: string;
  ownerId?: string;
  refNo: string;
  date: string;
  validUntil: string;
  qty: number;
  custDesig: string;
  custName: string;
  custOrg: string;
  custPhone: string;
  custEmail: string;
  custAddr: string;
  vehId: string;
  vehTitle: string;
  mode: string;
  price: number;
  disc: number;
  dpPct: number;
  months: number;
  rate: number;
  extra: number;
  vts: boolean;
  dpAmt: number;
  emiAmt: number;
  finalTotal: number;
}

export interface PolicyRow {
  key: 'star_1t' | 'vr_28' | 'vr_33' | 'vh_33';
  name: string;
  mode: string;
  modeName: string;
  rate: string;
  mo: number;
  price: number;
  dp: number;
  dpPct: number;
  emi: number;
  dealer: number;
  broker: number;
}

export interface LedgerEntry {
  id: string;
  ownerId?: string;
  cust: string;
  mod: string;
  total: number;
  paid: number;
  due: string;
}

export interface TestDrive {
  id: string;
  ownerId?: string;
  cust: string;
  phone: string;
  mod: string;
  dt: string;
  status: 'Scheduled' | 'Completed';
}

export interface ExpenseEntry {
  id: string;
  ownerId?: string;
  date: string;
  amt: number;
  note: string;
}

export interface BrokerEntry {
  id: string;
  ownerId?: string;
  name: string;
  phone: string;
  area: string;
  cust: string;
  amt: number;
  status: string;
}

export interface ServiceEntry {
  id: string;
  ownerId?: string;
  cust: string;
  phone: string;
  model: string;
  date: string;
  done: boolean[];
}

export interface ActivityEntry {
  id: string;
  ownerId?: string;
  type: string;
  date: string;
  title: string;
  sum: string;
}

export interface PlaybookEntry {
  id: string;
  ownerId?: string;
  q: string;
  a: string;
}

export interface CompetitorEntry {
  id: string;
  ownerId?: string;
  ourVehId: string;
  ourVehName: string;
  compBrand: string;
  compModel: string;
  compPrice: number;
  compEngine: string;
  compPayload: string;
  compFuel: string;
  compWarranty: string;
  compEmi: string;
  compWeaknesses: string[];
  ourAdvantage: string[];
  bossSummaryPoint: string;
}

export interface RegistrationEntry {
  id: string;
  ownerId?: string;
  cust: string;
  phone: string;
  model: string;
  chassis: string;
  regNo: string;
  stage: 'Pending Docs' | 'BRTA Submitted' | 'Number Plate Ready' | 'Delivered';
  fitnessDue: string;
  insuranceDue: string;
  permitDue: string;
  notes: string;
}

export interface StationeryItem {
  name: string;
  unit: string;
  qty: number;
  estRate: number;
  actualRate: number;
}

export interface StationeryCashMemo {
  memoNo: string;
  date: string;
  amount: number;
  shopName?: string;
}

export type StationeryStatus = 'Quotation' | 'Advance Taken' | 'Purchased' | 'Settled';

export interface StationeryEntry {
  id: string;
  ownerId?: string;
  refNo: string;
  date: string;
  recipient: string;
  department: string;
  items: StationeryItem[];
  quotedTotal: number;
  advanceAmount: number;
  advanceDate: string;
  advanceMethod: string;
  actualTotal: number;
  discountAmount?: number;
  receiptNo: string;
  cashMemos?: StationeryCashMemo[];
  receiptMedia: MediaItem[];
  managerName?: string;
  status: StationeryStatus;
  notes: string;
}

export interface FieldCheckin {
  id: string;
  ownerId?: string;
  date: string;
  checkType: 'Check-In' | 'Check-Out';
  time: string;
  area: string;
  lat?: number;
  lng?: number;
  hasCoords?: boolean;
  notes: string;
}

export interface DeliveryChallan {
  id: string;
  ownerId?: string;
  challanNo: string;
  date: string;
  custName: string;
  custPhone: string;
  custAddr: string;
  vehTitle: string;
  chassisNo: string;
  engineNo: string;
  color: string;
  regNo: string;
  checklist: boolean[];
  notes: string;
}

export interface ShowroomInquiry {
  id: string;
  custName: string;
  custPhone: string;
  businessType: string;
  vehId: string;
  vehTitle: string;
  intent: 'Test Drive' | 'Quotation' | 'Callback';
  notes: string;
  createdAtStr: string;
}

export interface WorkspaceState {
  dark: boolean;
  lang: Lang;
  pin: string;
  profile: UserProfile;
  plans: SalesPlans;
  customers: Customer[];
  quotations: Quotation[];
  proofs: VisitProof[];
  vehicles: Vehicle[];
  competitors: CompetitorEntry[];
  registrations: RegistrationEntry[];
  ledger: LedgerEntry[];
  testDrives: TestDrive[];
  expenses: ExpenseEntry[];
  brokers: BrokerEntry[];
  services: ServiceEntry[];
  activities: ActivityEntry[];
  playbook: PlaybookEntry[];
  stationery: StationeryEntry[];
  checkins: FieldCheckin[];
  deliveries: DeliveryChallan[];
}
