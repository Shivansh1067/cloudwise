import type { IaaSVmSizeId } from '@/config/cloudwise.config';

export type ServiceModel = 'IaaS' | 'PaaS' | 'SaaS';
export type DeploymentModel = 'Public' | 'Private' | 'Hybrid' | 'Community';
export type CostOptionId = 'iaas-on-demand' | 'iaas-reserved' | 'paas' | 'saas' | 'on-premise';

export interface WorkloadInput {
  name?: string;
  users: number;
  hourlyTraffic: number[]; // length 24 (req/s for hours 0..23)
  storageGb: number;
  dataOutGb: number;
  needsOsControl: boolean;
  dataOnCampus: boolean;
  sharedCommunity?: boolean;
  preferredVmSize?: IaaSVmSizeId | 'auto';
}

export interface CostOptionBreakdown {
  id: CostOptionId;
  label: string;
  serviceModel: string;
  detail: string;
  vmSize?: IaaSVmSizeId;
  unitHourlyRateInr?: number;
  peakInstances: number;
  avgInstances: number;
  instanceHoursPerDay: number;
  computeMonthlyInr: number;
  storageMonthlyInr: number;
  transferMonthlyInr: number;
  totalMonthlyInr: number;
  isCheapest: boolean;
  savingsVsMostExpensiveInr: number;
  notes: string[];
}

export interface RecommendationResult {
  serviceModel: ServiceModel;
  serviceRuleId: string;
  serviceReason: string;
  deploymentModel: DeploymentModel;
  deploymentRuleId: string;
  deploymentReason: string;
  recommendedVmSize: IaaSVmSizeId;
  summary: string;
  keyDrivers: string[];
}

export interface HourlyElasticityPoint {
  hour: number;
  label: string;
  reqPerSec: number;
  instancesNeeded: number;
  fixedPeakInstances: number;
  activeInstances: number;
  isSlaBreach: boolean;
  shortfallInstances: number;
  servingCapacityReqPerSec: number;
  utilizationPct: number;
  elasticHourlyCostInr: number;
  fixedHourlyCostInr: number;
}

export interface ElasticitySimulationResult {
  targetLabel: string;
  hourlyRateInr: number;
  capacityPerInstanceReqPerSec: number;
  targetUtilisation: number;
  scaleUpDelayHours: number;
  minInstances: number;
  peakReqPerSec: number;
  avgReqPerSec: number;
  peakInstances: number;
  totalElasticInstanceHoursPerDay: number;
  totalFixedInstanceHoursPerDay: number;
  overProvisioningWasteHoursPerDay: number;
  overProvisioningWastePct: number;
  dailyElasticCostInr: number;
  dailyFixedCostInr: number;
  moneySavedDailyInr: number;
  moneySavedMonthlyInr: number;
  slaBreachHours: number[];
  slaBreachCount: number;
  hourly: HourlyElasticityPoint[];
}

export interface MixedPlanCandidate {
  vmSize: IaaSVmSizeId;
  vmName: string;
  reservedCount: number;
  peakInstances: number;
  reservedComputeMonthlyInr: number;
  onDemandComputeMonthlyInr: number;
  totalComputeMonthlyInr: number;
  totalMonthlyInr: number;
  savingsVsOnDemandInr: number;
  savingsVsReservedInr: number;
}

export interface MixedPlanResult {
  best: MixedPlanCandidate;
  pureOnDemandMonthlyInr: number;
  pureReservedMonthlyInr: number;
  savingsPctVsBestPure: number;
  curveForBestVm: MixedPlanCandidate[];
  bestPerVmSize: MixedPlanCandidate[];
}

export interface BreakEvenPoint {
  month: number;
  onPremiseCumulativeInr: number;
  iaasOnDemandCumulativeInr: number;
  iaasReservedCumulativeInr: number;
  paasCumulativeInr: number;
  saasCumulativeInr: number;
  mixedCumulativeInr: number;
  cheapestCloudCumulativeInr: number;
}

export interface BreakEvenResult {
  onPremiseServers: number;
  onPremiseUpfrontCapexInr: number;
  onPremiseMonthlyRecurringInr: number;
  cheapestCloudLabel: string;
  cheapestCloudMonthlyInr: number;
  breakEvenMonthVsCheapestCloud: number | null;
  breakEvenMonthVsOnDemand: number | null;
  breakEvenMonthVsReserved: number | null;
  breakEvenMonthVsPaas: number | null;
  breakEvenMonthVsSaas: number | null;
  breakEvenMonthVsMixed: number | null;
  chartMonths: number;
  series: BreakEvenPoint[];
}

export interface EstimateResponse {
  input: Required<WorkloadInput>;
  systemParameters: {
    targetUtilisation: number;
    minInstances: number;
    scaleUpDelayHours: number;
    daysPerMonth: number;
    hoursPerMonth: number;
    onPremAmortizationMonths: number;
  };
  trafficSummary: {
    peakReqPerSec: number;
    peakHour: number;
    minReqPerSec: number;
    avgReqPerSec: number;
    peakToAvgRatio: number;
  };
  selectedVmSize: IaaSVmSizeId;
  recommendation: RecommendationResult;
  costComparison: CostOptionBreakdown[];
  cheapestOption: CostOptionBreakdown;
  elasticity: {
    iaas: ElasticitySimulationResult;
    paas: ElasticitySimulationResult;
    iaasBySize: Record<IaaSVmSizeId, ElasticitySimulationResult>;
  };
  mixedPlan: MixedPlanResult;
  breakEven: BreakEvenResult;
  generatedAt: string;
}

export interface SavedScenarioRecord {
  id: string;
  name: string;
  input: Required<WorkloadInput>;
  estimate: EstimateResponse;
  createdAt: string;
}
