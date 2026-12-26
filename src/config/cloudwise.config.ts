/**
 * CloudWise — Single Source of Truth Configuration
 * ABES Cloud Hackathon 2026 · Problem 2 (Fundamental Cloud Computing 25VA302)
 *
 * Every system parameter and ABES Cloud rate card value lives in this single file
 * so evaluators and students can inspect or change any value in one place.
 */

export const SYSTEM_PARAMETERS = {
  /** Target CPU/request utilisation per running instance (70%) */
  targetUtilisation: 0.70,
  /** Minimum instances running at every hour of the day */
  minInstances: 1,
  /** Hours required before a newly launched instance starts serving traffic */
  scaleUpDelayHours: 1,
  /** Days in a standard billing month */
  daysPerMonth: 30,
  /** Hours per day */
  hoursPerDay: 24,
  /** Total hours in a 30-day billing month */
  hoursPerMonth: 720,
  /** Amortization period for on-premise hardware CapEx (months) */
  onPremAmortizationMonths: 36,
  /** Maximum months scanned when computing on-premise break-even */
  breakEvenScanMonths: 120,
  /** Default chart horizon for break-even visualization (months) */
  breakEvenChartMonths: 48,
} as const;

export type IaaSVmSizeId = 'small' | 'medium' | 'large';

export interface IaaSVmSpec {
  id: IaaSVmSizeId;
  name: string;
  shortName: string;
  vcpu: number;
  ramGb: number;
  hourlyRateInr: number;
  capacityReqPerSec: number;
}

export const ABES_RATE_CARD = {
  currency: 'INR',
  currencySymbol: '₹',
  iaasVms: {
    small: {
      id: 'small',
      name: 'IaaS VM Small (2 vCPU, 4 GB)',
      shortName: 'VM Small',
      vcpu: 2,
      ramGb: 4,
      hourlyRateInr: 4,
      capacityReqPerSec: 100,
    },
    medium: {
      id: 'medium',
      name: 'IaaS VM Medium (4 vCPU, 8 GB)',
      shortName: 'VM Medium',
      vcpu: 4,
      ramGb: 8,
      hourlyRateInr: 8,
      capacityReqPerSec: 200,
    },
    large: {
      id: 'large',
      name: 'IaaS VM Large (8 vCPU, 16 GB)',
      shortName: 'VM Large',
      vcpu: 8,
      ramGb: 16,
      hourlyRateInr: 16,
      capacityReqPerSec: 400,
    },
  } satisfies Record<IaaSVmSizeId, IaaSVmSpec>,

  /** Reserved IaaS discount off on-demand rate, billed for all 720 hours/month */
  reservedIaaS: {
    discountRate: 0.40,
    billedHoursPerMonth: SYSTEM_PARAMETERS.hoursPerMonth,
  },

  /** PaaS app instance: scales one instance at a time */
  paas: {
    name: 'PaaS App Instance',
    hourlyRateInr: 6,
    capacityReqPerSec: 150,
  },

  /** SaaS subscription: unlimited capacity, per active user per month */
  saas: {
    name: 'SaaS Subscription',
    pricePerUserPerMonthInr: 150,
    capacityLabel: 'Unlimited',
  },

  /** On-premise server (= VM Large equivalent) */
  onPremise: {
    name: 'On-premise Server (= VM Large)',
    oneTimeCapexInr: 240000,
    amortizationMonths: SYSTEM_PARAMETERS.onPremAmortizationMonths,
    monthlyPowerAndUpkeepInr: 3000,
    capacityReqPerSec: 400,
  },

  /** Shared metered rates */
  storagePerGbMonthInr: 2,
  dataTransferOutPerGbInr: 5,
} as const;

export interface WorkloadTemplate {
  id: string;
  name: string;
  description: string;
  users: number;
  storageGb: number;
  dataOutGb: number;
  needsOsControl: boolean;
  dataOnCampus: boolean;
  sharedCommunity: boolean;
  preferredVmSize: IaaSVmSizeId | 'auto';
  hourlyTraffic: number[];
}

export const WORKLOAD_TEMPLATES: WorkloadTemplate[] = [
  {
    id: 'college-erp',
    name: 'College ERP',
    description: 'Academic portal with strong 9 AM–5 PM spikes, quiet nights, and campus data residency.',
    users: 1200,
    storageGb: 500,
    dataOutGb: 800,
    needsOsControl: false,
    dataOnCampus: true,
    sharedCommunity: false,
    preferredVmSize: 'auto',
    hourlyTraffic: [
      15, 10, 8, 8, 12, 20, 45, 95, 180, 260, 310, 290,
      240, 275, 320, 285, 210, 140, 95, 70, 55, 40, 28, 18,
    ],
  },
  {
    id: 'food-delivery',
    name: 'Food Delivery',
    description: 'B2C startup app with sharp lunch (12–2 PM) and dinner (7–10 PM) bursts.',
    users: 600,
    storageGb: 250,
    dataOutGb: 1200,
    needsOsControl: false,
    dataOnCampus: false,
    sharedCommunity: false,
    preferredVmSize: 'auto',
    hourlyTraffic: [
      45, 25, 15, 10, 10, 18, 35, 65, 90, 110, 150, 260,
      390, 360, 210, 130, 145, 220, 370, 460, 430, 310, 180, 90,
    ],
  },
  {
    id: 'exam-results',
    name: 'Exam Results Portal',
    description: 'Extreme burst when results publish at 11 AM, minimal load the rest of the day.',
    users: 4000,
    storageGb: 120,
    dataOutGb: 2500,
    needsOsControl: false,
    dataOnCampus: true,
    sharedCommunity: false,
    preferredVmSize: 'auto',
    hourlyTraffic: [
      12, 10, 8, 8, 10, 15, 25, 40, 75, 140, 280, 680,
      620, 410, 260, 190, 150, 120, 90, 70, 55, 40, 25, 15,
    ],
  },
  {
    id: 'incubation-saas',
    name: 'Incubation Cell MVP',
    description: 'Small early-stage team validating a lightweight workflow tool with low traffic.',
    users: 15,
    storageGb: 40,
    dataOutGb: 80,
    needsOsControl: false,
    dataOnCampus: false,
    sharedCommunity: false,
    preferredVmSize: 'auto',
    hourlyTraffic: [
      5, 5, 4, 4, 5, 8, 12, 20, 35, 48, 55, 52,
      45, 50, 58, 50, 42, 30, 22, 18, 14, 10, 8, 6,
    ],
  },
  {
    id: 'ml-lab-cluster',
    name: 'Custom ML / OS Lab',
    description: 'Research platform requiring custom GPU/Linux kernel drivers and OS-level control.',
    users: 180,
    storageGb: 1500,
    dataOutGb: 900,
    needsOsControl: true,
    dataOnCampus: false,
    sharedCommunity: true,
    preferredVmSize: 'auto',
    hourlyTraffic: [
      60, 60, 55, 55, 60, 65, 80, 110, 160, 210, 230, 225,
      200, 215, 240, 250, 235, 200, 165, 140, 120, 100, 80, 65,
    ],
  },
];

export interface DecisionRuleDoc {
  id: string;
  category: 'Service Model' | 'Deployment Model';
  priority: number;
  condition: string;
  outcome: string;
  rationale: string;
}

export const DECISION_RULES: DecisionRuleDoc[] = [
  {
    id: 'S1',
    category: 'Service Model',
    priority: 1,
    condition: 'OS-level control is required (needsOsControl = true)',
    outcome: 'IaaS',
    rationale: 'Only Infrastructure as a Service grants root access, custom OS images, kernel modules, and low-level networking control.',
  },
  {
    id: 'S2',
    category: 'Service Model',
    priority: 2,
    condition: 'Peak traffic > 400 req/s (exceeds a single VM Large) AND users > 100',
    outcome: 'IaaS',
    rationale: 'Sustained high-throughput workloads benefit from right-sized VM fleets and Reserved/Mixed capacity discounts.',
  },
  {
    id: 'S3',
    category: 'Service Model',
    priority: 3,
    condition: 'No OS control, data does NOT need to stay on campus, users ≤ 150, AND SaaS total cost is ≤ cheapest of PaaS/IaaS (or within 15%)',
    outcome: 'SaaS',
    rationale: 'For small teams, pay-per-seat SaaS eliminates operations, scaling delays, and maintenance overhead while keeping costs competitive.',
  },
  {
    id: 'S4',
    category: 'Service Model',
    priority: 4,
    condition: 'Default for web/API startups without OS-level control requirements',
    outcome: 'PaaS',
    rationale: 'Platform as a Service manages runtime patching, auto-scaling, and deployments so lean teams ship features instead of managing VMs.',
  },
  {
    id: 'D1',
    category: 'Deployment Model',
    priority: 1,
    condition: 'Data must stay on campus AND peak traffic > 280 req/s (exceeds 1 on-prem server at 70% target utilisation)',
    outcome: 'Hybrid',
    rationale: 'Keep regulated/sensitive campus data on local private infrastructure while bursting stateless traffic peaks to the public cloud.',
  },
  {
    id: 'D2',
    category: 'Deployment Model',
    priority: 2,
    condition: 'Data must stay on campus AND peak traffic ≤ 280 req/s',
    outcome: 'Private',
    rationale: 'A single on-campus server fits peak demand within the 70% utilisation target, satisfying strict data residency inside a private cloud.',
  },
  {
    id: 'D3',
    category: 'Deployment Model',
    priority: 3,
    condition: 'Workload is shared across partner colleges, incubation cell teams, or a consortium (sharedCommunity = true)',
    outcome: 'Community',
    rationale: 'Community cloud pools governance, compliance standards, and infrastructure costs across organizations with shared requirements.',
  },
  {
    id: 'D4',
    category: 'Deployment Model',
    priority: 4,
    condition: 'Default when no campus residency or community-sharing constraint applies',
    outcome: 'Public',
    rationale: 'Public cloud delivers instant on-demand elasticity, zero upfront hardware CapEx, and pay-as-you-go cloud economics.',
  },
];

export const DEFAULT_WORKLOAD_INPUT = WORKLOAD_TEMPLATES[1]; // Food Delivery
