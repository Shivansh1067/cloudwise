import {
  ABES_RATE_CARD,
  SYSTEM_PARAMETERS,
  type IaaSVmSizeId,
} from '@/config/cloudwise.config';
import type {
  BreakEvenPoint,
  BreakEvenResult,
  CostOptionBreakdown,
  DeploymentModel,
  ElasticitySimulationResult,
  EstimateResponse,
  HourlyElasticityPoint,
  MixedPlanCandidate,
  MixedPlanResult,
  RecommendationResult,
  ServiceModel,
  WorkloadInput,
} from '@/lib/types';

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatHourLabel(hour: number): string {
  return `${hour.toString().padStart(2, '0')}:00`;
}

/**
 * Core CloudWise formula from page 1:
 * instances needed = max(minInstances, ceil(reqPerSec / (capacity * targetUtilisation)))
 */
export function computeInstancesNeeded(
  reqPerSec: number,
  instanceCapacityReqPerSec: number,
  targetUtilisation: number = SYSTEM_PARAMETERS.targetUtilisation,
  minInstances: number = SYSTEM_PARAMETERS.minInstances
): number {
  if (reqPerSec <= 0) {
    return minInstances;
  }
  const effectiveCapacity = Number((instanceCapacityReqPerSec * targetUtilisation).toFixed(6));
  const raw = Math.ceil(reqPerSec / effectiveCapacity);
  return Math.max(minInstances, raw);
}

/**
 * Simulates a 24-hour elastic scaling schedule with configurable scale-up delay.
 * - Scale-up requests take `scaleUpDelayHours` before serving traffic -> SLA breach if active < needed.
 * - Scale-down takes effect immediately when demand drops below currently active instances.
 * - Hour 0 starts from steady-state previous hour (23:00) capacity on a cyclic 24h traffic pattern.
 */
export function simulateElasticity(
  hourlyTraffic: number[],
  options: {
    targetLabel: string;
    hourlyRateInr: number;
    capacityPerInstanceReqPerSec: number;
    targetUtilisation?: number;
    minInstances?: number;
    scaleUpDelayHours?: number;
  }
): ElasticitySimulationResult {
  const targetUtilisation = options.targetUtilisation ?? SYSTEM_PARAMETERS.targetUtilisation;
  const minInstances = options.minInstances ?? SYSTEM_PARAMETERS.minInstances;
  const scaleUpDelayHours = Math.max(0, Math.floor(options.scaleUpDelayHours ?? SYSTEM_PARAMETERS.scaleUpDelayHours));

  const needed = hourlyTraffic.map((rps) =>
    computeInstancesNeeded(rps, options.capacityPerInstanceReqPerSec, targetUtilisation, minInstances)
  );
  const peakInstances = Math.max(...needed);
  const peakReqPerSec = Math.max(...hourlyTraffic);
  const avgReqPerSec = round2(hourlyTraffic.reduce((sum, v) => sum + v, 0) / hourlyTraffic.length);

  // Track pending instance additions scheduled to come online at future hours
  const pendingArrivals = new Array<number>(24 + scaleUpDelayHours + 1).fill(0);

  // Initialize starting active fleet using the previous cyclic hour (23:00)
  let currentActive = needed[23];
  const hourly: HourlyElasticityPoint[] = [];
  const slaBreachHours: number[] = [];

  for (let h = 0; h < 24; h++) {
    // 1. Bring online any instances whose scale-up delay finished at hour h
    currentActive += pendingArrivals[h];

    const target = needed[h];
    const rps = hourlyTraffic[h];

    if (scaleUpDelayHours === 0) {
      currentActive = target;
    } else if (target < currentActive) {
      // Scale down immediately to avoid paying for idle instances
      currentActive = target;
      // Also cancel any pending scale-ups that would overshoot the new lower target
      let scheduledTotal = 0;
      for (let f = h + 1; f < pendingArrivals.length; f++) {
        scheduledTotal += pendingArrivals[f];
      }
      if (scheduledTotal > 0) {
        let toCancel = scheduledTotal;
        for (let f = pendingArrivals.length - 1; f >= h + 1 && toCancel > 0; f--) {
          const drop = Math.min(pendingArrivals[f], toCancel);
          pendingArrivals[f] -= drop;
          toCancel -= drop;
        }
      }
    } else if (target > currentActive) {
      // Check how many instances are already booting to avoid double-ordering
      let alreadyBooting = 0;
      for (let f = h + 1; f <= h + scaleUpDelayHours; f++) {
        alreadyBooting += pendingArrivals[f] ?? 0;
      }
      const deficit = target - (currentActive + alreadyBooting);
      if (deficit > 0) {
        pendingArrivals[h + scaleUpDelayHours] += deficit;
      }
    }

    const shortfallInstances = Math.max(0, target - currentActive);
    const isSlaBreach = shortfallInstances > 0;
    if (isSlaBreach) {
      slaBreachHours.push(h);
    }

    const servingCapacityReqPerSec = round2(
      currentActive * options.capacityPerInstanceReqPerSec * targetUtilisation
    );
    const rawCapacity = currentActive * options.capacityPerInstanceReqPerSec;
    const utilizationPct = rawCapacity > 0 ? round2((rps / rawCapacity) * 100) : 0;

    hourly.push({
      hour: h,
      label: formatHourLabel(h),
      reqPerSec: round2(rps),
      instancesNeeded: target,
      fixedPeakInstances: peakInstances,
      activeInstances: currentActive,
      isSlaBreach,
      shortfallInstances,
      servingCapacityReqPerSec,
      utilizationPct,
      elasticHourlyCostInr: round2(target * options.hourlyRateInr),
      fixedHourlyCostInr: round2(peakInstances * options.hourlyRateInr),
    });
  }

  const totalElasticInstanceHoursPerDay = needed.reduce((sum, n) => sum + n, 0);
  const totalFixedInstanceHoursPerDay = peakInstances * SYSTEM_PARAMETERS.hoursPerDay;
  const overProvisioningWasteHoursPerDay = totalFixedInstanceHoursPerDay - totalElasticInstanceHoursPerDay;
  const overProvisioningWastePct =
    totalFixedInstanceHoursPerDay > 0
      ? round2((overProvisioningWasteHoursPerDay / totalFixedInstanceHoursPerDay) * 100)
      : 0;

  const dailyElasticCostInr = round2(totalElasticInstanceHoursPerDay * options.hourlyRateInr);
  const dailyFixedCostInr = round2(totalFixedInstanceHoursPerDay * options.hourlyRateInr);
  const moneySavedDailyInr = round2(dailyFixedCostInr - dailyElasticCostInr);
  const moneySavedMonthlyInr = round2(moneySavedDailyInr * SYSTEM_PARAMETERS.daysPerMonth);

  return {
    targetLabel: options.targetLabel,
    hourlyRateInr: options.hourlyRateInr,
    capacityPerInstanceReqPerSec: options.capacityPerInstanceReqPerSec,
    targetUtilisation,
    scaleUpDelayHours,
    minInstances,
    peakReqPerSec: round2(peakReqPerSec),
    avgReqPerSec,
    peakInstances,
    totalElasticInstanceHoursPerDay,
    totalFixedInstanceHoursPerDay,
    overProvisioningWasteHoursPerDay,
    overProvisioningWastePct,
    dailyElasticCostInr,
    dailyFixedCostInr,
    moneySavedDailyInr,
    moneySavedMonthlyInr,
    slaBreachHours,
    slaBreachCount: slaBreachHours.length,
    hourly,
  };
}

function chooseBestVmSize(hourlyTraffic: number[]): IaaSVmSizeId {
  const sizes: IaaSVmSizeId[] = ['small', 'medium', 'large'];
  let bestSize: IaaSVmSizeId = 'small';
  let bestCost = Number.POSITIVE_INFINITY;

  for (const size of sizes) {
    const spec = ABES_RATE_CARD.iaasVms[size];
    const dailyInstHours = hourlyTraffic.reduce(
      (sum, rps) => sum + computeInstancesNeeded(rps, spec.capacityReqPerSec),
      0
    );
    const monthlyCost = dailyInstHours * spec.hourlyRateInr * SYSTEM_PARAMETERS.daysPerMonth;
    // Tie-break toward larger VM for fewer moving parts and less scale-up churn
    if (monthlyCost < bestCost || (monthlyCost === bestCost && spec.capacityReqPerSec > ABES_RATE_CARD.iaasVms[bestSize].capacityReqPerSec)) {
      bestCost = monthlyCost;
      bestSize = size;
    }
  }
  return bestSize;
}

function computeMixedPlan(
  hourlyTraffic: number[],
  storageMonthlyInr: number,
  transferMonthlyInr: number,
  pureOnDemandMonthlyInr: number,
  pureReservedMonthlyInr: number
): MixedPlanResult {
  const sizes: IaaSVmSizeId[] = ['small', 'medium', 'large'];
  const allCandidates: MixedPlanCandidate[] = [];
  const bestPerVmSize: MixedPlanCandidate[] = [];
  const curvesBySize: Record<IaaSVmSizeId, MixedPlanCandidate[]> = {
    small: [],
    medium: [],
    large: [],
  };

  for (const vmSize of sizes) {
    const spec = ABES_RATE_CARD.iaasVms[vmSize];
    const needed = hourlyTraffic.map((rps) => computeInstancesNeeded(rps, spec.capacityReqPerSec));
    const peakInstances = Math.max(...needed);
    let bestForSize: MixedPlanCandidate | null = null;

    for (let reservedCount = 0; reservedCount <= peakInstances; reservedCount++) {
      const reservedComputeMonthlyInr = round2(
        reservedCount *
          spec.hourlyRateInr *
          (1 - ABES_RATE_CARD.reservedIaaS.discountRate) *
          ABES_RATE_CARD.reservedIaaS.billedHoursPerMonth
      );
      const onDemandHoursPerDay = needed.reduce(
        (sum, n) => sum + Math.max(0, n - reservedCount),
        0
      );
      const onDemandComputeMonthlyInr = round2(
        onDemandHoursPerDay * spec.hourlyRateInr * SYSTEM_PARAMETERS.daysPerMonth
      );
      const totalComputeMonthlyInr = round2(reservedComputeMonthlyInr + onDemandComputeMonthlyInr);
      const totalMonthlyInr = round2(totalComputeMonthlyInr + storageMonthlyInr + transferMonthlyInr);

      const candidate: MixedPlanCandidate = {
        vmSize,
        vmName: spec.shortName,
        reservedCount,
        peakInstances,
        reservedComputeMonthlyInr,
        onDemandComputeMonthlyInr,
        totalComputeMonthlyInr,
        totalMonthlyInr,
        savingsVsOnDemandInr: round2(pureOnDemandMonthlyInr - totalMonthlyInr),
        savingsVsReservedInr: round2(pureReservedMonthlyInr - totalMonthlyInr),
      };

      curvesBySize[vmSize].push(candidate);
      allCandidates.push(candidate);

      if (!bestForSize || candidate.totalComputeMonthlyInr < bestForSize.totalComputeMonthlyInr) {
        bestForSize = candidate;
      }
    }

    if (bestForSize) {
      bestPerVmSize.push(bestForSize);
    }
  }

  allCandidates.sort((a, b) => a.totalComputeMonthlyInr - b.totalComputeMonthlyInr);
  const best = allCandidates[0];
  const bestPureMonthly = Math.min(pureOnDemandMonthlyInr, pureReservedMonthlyInr);
  const savingsPctVsBestPure =
    bestPureMonthly > 0
      ? round2(((bestPureMonthly - best.totalMonthlyInr) / bestPureMonthly) * 100)
      : 0;

  return {
    best,
    pureOnDemandMonthlyInr,
    pureReservedMonthlyInr,
    savingsPctVsBestPure,
    curveForBestVm: curvesBySize[best.vmSize],
    bestPerVmSize,
  };
}

function findBreakEvenMonth(
  onPremUpfront: number,
  onPremRecurring: number,
  cloudMonthly: number,
  maxMonths: number = SYSTEM_PARAMETERS.breakEvenScanMonths
): number | null {
  if (onPremRecurring >= cloudMonthly) {
    return null;
  }
  const exact = Math.ceil(onPremUpfront / (cloudMonthly - onPremRecurring));
  return exact <= maxMonths ? exact : null;
}

function computeBreakEven(
  peakReqPerSec: number,
  storageMonthlyInr: number,
  transferMonthlyInr: number,
  costs: {
    iaasOnDemand: number;
    iaasReserved: number;
    paas: number;
    saas: number;
    mixed: number;
  },
  cheapestCloudLabel: string,
  cheapestCloudMonthlyInr: number
): BreakEvenResult {
  const onPremiseServers = computeInstancesNeeded(
    peakReqPerSec,
    ABES_RATE_CARD.onPremise.capacityReqPerSec,
    SYSTEM_PARAMETERS.targetUtilisation,
    SYSTEM_PARAMETERS.minInstances
  );
  const onPremiseUpfrontCapexInr = round2(onPremiseServers * ABES_RATE_CARD.onPremise.oneTimeCapexInr);
  const onPremiseMonthlyRecurringInr = round2(
    onPremiseServers * ABES_RATE_CARD.onPremise.monthlyPowerAndUpkeepInr +
      storageMonthlyInr +
      transferMonthlyInr
  );

  const breakEvenMonthVsCheapestCloud = findBreakEvenMonth(
    onPremiseUpfrontCapexInr,
    onPremiseMonthlyRecurringInr,
    cheapestCloudMonthlyInr
  );
  const breakEvenMonthVsOnDemand = findBreakEvenMonth(
    onPremiseUpfrontCapexInr,
    onPremiseMonthlyRecurringInr,
    costs.iaasOnDemand
  );
  const breakEvenMonthVsReserved = findBreakEvenMonth(
    onPremiseUpfrontCapexInr,
    onPremiseMonthlyRecurringInr,
    costs.iaasReserved
  );
  const breakEvenMonthVsPaas = findBreakEvenMonth(
    onPremiseUpfrontCapexInr,
    onPremiseMonthlyRecurringInr,
    costs.paas
  );
  const breakEvenMonthVsSaas = findBreakEvenMonth(
    onPremiseUpfrontCapexInr,
    onPremiseMonthlyRecurringInr,
    costs.saas
  );
  const breakEvenMonthVsMixed = findBreakEvenMonth(
    onPremiseUpfrontCapexInr,
    onPremiseMonthlyRecurringInr,
    costs.mixed
  );

  // Ensure the chart horizon covers the primary break-even month if within 72 months
  const chartMonths =
    breakEvenMonthVsCheapestCloud !== null && breakEvenMonthVsCheapestCloud > SYSTEM_PARAMETERS.breakEvenChartMonths && breakEvenMonthVsCheapestCloud <= 72
      ? Math.ceil(breakEvenMonthVsCheapestCloud / 6) * 6
      : SYSTEM_PARAMETERS.breakEvenChartMonths;

  const series: BreakEvenPoint[] = [];
  for (let m = 0; m <= chartMonths; m++) {
    series.push({
      month: m,
      onPremiseCumulativeInr: round2(onPremiseUpfrontCapexInr + m * onPremiseMonthlyRecurringInr),
      iaasOnDemandCumulativeInr: round2(m * costs.iaasOnDemand),
      iaasReservedCumulativeInr: round2(m * costs.iaasReserved),
      paasCumulativeInr: round2(m * costs.paas),
      saasCumulativeInr: round2(m * costs.saas),
      mixedCumulativeInr: round2(m * costs.mixed),
      cheapestCloudCumulativeInr: round2(m * cheapestCloudMonthlyInr),
    });
  }

  return {
    onPremiseServers,
    onPremiseUpfrontCapexInr,
    onPremiseMonthlyRecurringInr,
    cheapestCloudLabel,
    cheapestCloudMonthlyInr,
    breakEvenMonthVsCheapestCloud,
    breakEvenMonthVsOnDemand,
    breakEvenMonthVsReserved,
    breakEvenMonthVsPaas,
    breakEvenMonthVsSaas,
    breakEvenMonthVsMixed,
    chartMonths,
    series,
  };
}

function buildRecommendation(
  input: Required<WorkloadInput>,
  peakReqPerSec: number,
  selectedVmSize: IaaSVmSizeId,
  costMap: Record<string, number>
): RecommendationResult {
  const vmLargeEffectiveCap = Number(
    (ABES_RATE_CARD.onPremise.capacityReqPerSec * SYSTEM_PARAMETERS.targetUtilisation).toFixed(6)
  );
  const keyDrivers: string[] = [];

  if (input.needsOsControl) keyDrivers.push('OS-level control required');
  if (input.dataOnCampus) keyDrivers.push('Campus data residency enforced');
  if (input.sharedCommunity) keyDrivers.push('Shared across partner institutions/community');
  keyDrivers.push(`Peak load: ${round2(peakReqPerSec)} req/s`);
  keyDrivers.push(`${input.users.toLocaleString('en-IN')} active users`);

  // --- Service Model Rules (matches DECISION_RULES in config) ---
  let serviceModel: ServiceModel;
  let serviceRuleId: string;
  let serviceReason: string;

  const cheapestManaged = Math.min(costMap.paas, costMap.iaasOnDemand);

  if (input.needsOsControl) {
    serviceModel = 'IaaS';
    serviceRuleId = 'S1';
    serviceReason =
      'OS-level control is required, so IaaS is chosen to give full root access, custom kernels/packages, and VM-level networking.';
  } else if (peakReqPerSec > ABES_RATE_CARD.iaasVms.large.capacityReqPerSec && input.users > 100) {
    serviceModel = 'IaaS';
    serviceRuleId = 'S2';
    serviceReason = `Peak traffic (${round2(peakReqPerSec)} req/s) exceeds a single VM Large (${ABES_RATE_CARD.iaasVms.large.capacityReqPerSec} req/s) for ${input.users.toLocaleString('en-IN')} users, making right-sized IaaS fleets with reserved/mixed capacity the strongest fit.`;
  } else if (
    !input.dataOnCampus &&
    input.users <= 150 &&
    costMap.saas <= cheapestManaged * 1.15
  ) {
    serviceModel = 'SaaS';
    serviceRuleId = 'S3';
    serviceReason = `With ${input.users.toLocaleString('en-IN')} users, no OS-level control, and no on-campus residency rule, SaaS (₹${Math.round(costMap.saas).toLocaleString('en-IN')}/mo) avoids server operations and scale-up breaches at a competitive price.`;
  } else {
    serviceModel = 'PaaS';
    serviceRuleId = 'S4';
    serviceReason = `No OS-level control is needed and your ${input.users.toLocaleString('en-IN')}-user workload peaks at ${round2(peakReqPerSec)} req/s; PaaS balances managed operations, rapid deployments, and automatic horizontal scaling.`;
  }

  // --- Deployment Model Rules (matches DECISION_RULES in config) ---
  let deploymentModel: DeploymentModel;
  let deploymentRuleId: string;
  let deploymentReason: string;

  if (input.dataOnCampus && peakReqPerSec > vmLargeEffectiveCap) {
    deploymentModel = 'Hybrid';
    deploymentRuleId = 'D1';
    deploymentReason = `Data must stay on campus, yet peak traffic (${round2(peakReqPerSec)} req/s) exceeds one on-premise server's 70% target capacity (${vmLargeEffectiveCap} req/s). Keep sensitive data on campus and burst stateless traffic peaks to the public cloud.`;
  } else if (input.dataOnCampus) {
    deploymentModel = 'Private';
    deploymentRuleId = 'D2';
    deploymentReason = `Data must stay on campus and peak traffic (${round2(peakReqPerSec)} req/s) fits inside a single on-premise server at ${SYSTEM_PARAMETERS.targetUtilisation * 100}% target utilisation (${vmLargeEffectiveCap} req/s), making a Private cloud ideal.`;
  } else if (input.sharedCommunity) {
    deploymentModel = 'Community';
    deploymentRuleId = 'D3';
    deploymentReason =
      'This workload is shared across partner colleges or incubation teams, so a Community cloud lets institutions share governance, security compliance, and infrastructure costs.';
  } else {
    deploymentModel = 'Public';
    deploymentRuleId = 'D4';
    deploymentReason =
      'With no campus residency or multi-institution constraint, Public cloud offers instant elasticity, pay-as-you-go pricing, and zero upfront hardware CapEx.';
  }

  return {
    serviceModel,
    serviceRuleId,
    serviceReason,
    deploymentModel,
    deploymentRuleId,
    deploymentReason,
    recommendedVmSize: selectedVmSize,
    summary: `Recommended: ${serviceModel} on ${deploymentModel} Cloud (Rules ${serviceRuleId} & ${deploymentRuleId})`,
    keyDrivers,
  };
}

/**
 * Main pure calculation engine used by both the REST API (/api/estimate)
 * and client/server UI previews. Zero side effects, zero hidden state.
 */
export function runCloudWiseEstimate(rawInput: WorkloadInput): EstimateResponse {
  const input: Required<WorkloadInput> = {
    name: rawInput.name?.trim() || 'Untitled Scenario',
    users: Math.round(rawInput.users),
    hourlyTraffic: rawInput.hourlyTraffic.map((v) => round2(v)),
    storageGb: round2(rawInput.storageGb),
    dataOutGb: round2(rawInput.dataOutGb),
    needsOsControl: Boolean(rawInput.needsOsControl),
    dataOnCampus: Boolean(rawInput.dataOnCampus),
    sharedCommunity: Boolean(rawInput.sharedCommunity),
    preferredVmSize: rawInput.preferredVmSize ?? 'auto',
  };

  // Traffic stats
  let peakReqPerSec = -1;
  let peakHour = 0;
  let minReqPerSec = Number.POSITIVE_INFINITY;
  let sumReqPerSec = 0;

  for (let h = 0; h < 24; h++) {
    const val = input.hourlyTraffic[h];
    sumReqPerSec += val;
    if (val > peakReqPerSec) {
      peakReqPerSec = val;
      peakHour = h;
    }
    if (val < minReqPerSec) {
      minReqPerSec = val;
    }
  }
  const avgReqPerSec = round2(sumReqPerSec / 24);
  const peakToAvgRatio = avgReqPerSec > 0 ? round2(peakReqPerSec / avgReqPerSec) : 1;

  // Determine VM size (auto picks cheapest monthly on-demand fit)
  const selectedVmSize: IaaSVmSizeId =
    input.preferredVmSize === 'auto'
      ? chooseBestVmSize(input.hourlyTraffic)
      : input.preferredVmSize;

  // Elasticity simulations for every VM size + PaaS
  const iaasBySize: Record<IaaSVmSizeId, ElasticitySimulationResult> = {
    small: simulateElasticity(input.hourlyTraffic, {
      targetLabel: ABES_RATE_CARD.iaasVms.small.name,
      hourlyRateInr: ABES_RATE_CARD.iaasVms.small.hourlyRateInr,
      capacityPerInstanceReqPerSec: ABES_RATE_CARD.iaasVms.small.capacityReqPerSec,
    }),
    medium: simulateElasticity(input.hourlyTraffic, {
      targetLabel: ABES_RATE_CARD.iaasVms.medium.name,
      hourlyRateInr: ABES_RATE_CARD.iaasVms.medium.hourlyRateInr,
      capacityPerInstanceReqPerSec: ABES_RATE_CARD.iaasVms.medium.capacityReqPerSec,
    }),
    large: simulateElasticity(input.hourlyTraffic, {
      targetLabel: ABES_RATE_CARD.iaasVms.large.name,
      hourlyRateInr: ABES_RATE_CARD.iaasVms.large.hourlyRateInr,
      capacityPerInstanceReqPerSec: ABES_RATE_CARD.iaasVms.large.capacityReqPerSec,
    }),
  };

  const selectedIaasSim = iaasBySize[selectedVmSize];
  const selectedVmSpec = ABES_RATE_CARD.iaasVms[selectedVmSize];

  const paasSim = simulateElasticity(input.hourlyTraffic, {
    targetLabel: ABES_RATE_CARD.paas.name,
    hourlyRateInr: ABES_RATE_CARD.paas.hourlyRateInr,
    capacityPerInstanceReqPerSec: ABES_RATE_CARD.paas.capacityReqPerSec,
  });

  // Metered storage and data transfer out (separate line items for all options)
  const storageMonthlyInr = round2(input.storageGb * ABES_RATE_CARD.storagePerGbMonthInr);
  const transferMonthlyInr = round2(input.dataOutGb * ABES_RATE_CARD.dataTransferOutPerGbInr);

  // 1. On-demand IaaS (elastic 24h curve × 30 days)
  const iaasOnDemandCompute = round2(
    selectedIaasSim.dailyElasticCostInr * SYSTEM_PARAMETERS.daysPerMonth
  );
  const iaasOnDemandTotal = round2(iaasOnDemandCompute + storageMonthlyInr + transferMonthlyInr);

  // 2. Reserved IaaS (40% off, charged for all 720 hours at peak capacity)
  const reservedHourlyRate = round2(
    selectedVmSpec.hourlyRateInr * (1 - ABES_RATE_CARD.reservedIaaS.discountRate)
  );
  const iaasReservedCompute = round2(
    selectedIaasSim.peakInstances *
      selectedVmSpec.hourlyRateInr *
      (1 - ABES_RATE_CARD.reservedIaaS.discountRate) *
      ABES_RATE_CARD.reservedIaaS.billedHoursPerMonth
  );
  const iaasReservedTotal = round2(iaasReservedCompute + storageMonthlyInr + transferMonthlyInr);

  // 3. PaaS (elastic 24h curve × 30 days, scales 1 instance at a time)
  const paasCompute = round2(paasSim.dailyElasticCostInr * SYSTEM_PARAMETERS.daysPerMonth);
  const paasTotal = round2(paasCompute + storageMonthlyInr + transferMonthlyInr);

  // 4. SaaS (₹150 / user / month, unlimited capacity)
  const saasCompute = round2(input.users * ABES_RATE_CARD.saas.pricePerUserPerMonthInr);
  const saasTotal = round2(saasCompute + storageMonthlyInr + transferMonthlyInr);

  // 5. On-premise (= VM Large, ₹2,40,000 / 36 + ₹3,000 power/upkeep per server)
  const onPremServers = computeInstancesNeeded(
    peakReqPerSec,
    ABES_RATE_CARD.onPremise.capacityReqPerSec
  );
  const onPremAmortizedPerServer =
    ABES_RATE_CARD.onPremise.oneTimeCapexInr / ABES_RATE_CARD.onPremise.amortizationMonths;
  const onPremCompute = round2(
    onPremServers * (onPremAmortizedPerServer + ABES_RATE_CARD.onPremise.monthlyPowerAndUpkeepInr)
  );
  const onPremTotal = round2(onPremCompute + storageMonthlyInr + transferMonthlyInr);

  const rawOptions: Omit<CostOptionBreakdown, 'isCheapest' | 'savingsVsMostExpensiveInr'>[] = [
    {
      id: 'iaas-on-demand',
      label: `On-demand IaaS (${selectedVmSpec.shortName})`,
      serviceModel: 'IaaS',
      detail: `${selectedVmSpec.vcpu} vCPU, ${selectedVmSpec.ramGb} GB · ₹${selectedVmSpec.hourlyRateInr}/hr elastic`,
      vmSize: selectedVmSize,
      unitHourlyRateInr: selectedVmSpec.hourlyRateInr,
      peakInstances: selectedIaasSim.peakInstances,
      avgInstances: round2(selectedIaasSim.totalElasticInstanceHoursPerDay / 24),
      instanceHoursPerDay: selectedIaasSim.totalElasticInstanceHoursPerDay,
      computeMonthlyInr: iaasOnDemandCompute,
      storageMonthlyInr,
      transferMonthlyInr,
      totalMonthlyInr: iaasOnDemandTotal,
      notes: [
        `Pay-as-you-go for ${selectedIaasSim.totalElasticInstanceHoursPerDay} instance-hrs/day × 30 days.`,
        selectedIaasSim.slaBreachCount > 0
          ? `${selectedIaasSim.slaBreachCount} SLA breach hour(s) due to ${SYSTEM_PARAMETERS.scaleUpDelayHours}h scale-up delay.`
          : 'Zero SLA breach hours on this traffic curve.',
      ],
    },
    {
      id: 'iaas-reserved',
      label: `Reserved IaaS (${selectedVmSpec.shortName})`,
      serviceModel: 'IaaS',
      detail: `40% off (₹${reservedHourlyRate}/hr) · ${selectedIaasSim.peakInstances} fixed instance(s) × 720 hrs`,
      vmSize: selectedVmSize,
      unitHourlyRateInr: reservedHourlyRate,
      peakInstances: selectedIaasSim.peakInstances,
      avgInstances: selectedIaasSim.peakInstances,
      instanceHoursPerDay: selectedIaasSim.peakInstances * 24,
      computeMonthlyInr: iaasReservedCompute,
      storageMonthlyInr,
      transferMonthlyInr,
      totalMonthlyInr: iaasReservedTotal,
      notes: [
        'Billed for all 720 hours of the month regardless of traffic dips.',
        'Covers peak demand continuously with zero scale-up delay breaches.',
      ],
    },
    {
      id: 'paas',
      label: 'PaaS App Instances',
      serviceModel: 'PaaS',
      detail: `₹${ABES_RATE_CARD.paas.hourlyRateInr}/hr per instance · ${ABES_RATE_CARD.paas.capacityReqPerSec} req/s capacity`,
      unitHourlyRateInr: ABES_RATE_CARD.paas.hourlyRateInr,
      peakInstances: paasSim.peakInstances,
      avgInstances: round2(paasSim.totalElasticInstanceHoursPerDay / 24),
      instanceHoursPerDay: paasSim.totalElasticInstanceHoursPerDay,
      computeMonthlyInr: paasCompute,
      storageMonthlyInr,
      transferMonthlyInr,
      totalMonthlyInr: paasTotal,
      notes: [
        `Managed platform scaling 1 instance at a time (${paasSim.totalElasticInstanceHoursPerDay} inst-hrs/day).`,
        paasSim.slaBreachCount > 0
          ? `${paasSim.slaBreachCount} SLA breach hour(s) during rapid scale-up.`
          : 'Zero SLA breach hours on this traffic curve.',
      ],
    },
    {
      id: 'saas',
      label: 'SaaS Subscription',
      serviceModel: 'SaaS',
      detail: `₹${ABES_RATE_CARD.saas.pricePerUserPerMonthInr}/user/mo × ${input.users.toLocaleString('en-IN')} users · Unlimited capacity`,
      peakInstances: 0,
      avgInstances: 0,
      instanceHoursPerDay: 0,
      computeMonthlyInr: saasCompute,
      storageMonthlyInr,
      transferMonthlyInr,
      totalMonthlyInr: saasTotal,
      notes: [
        'Scales automatically with zero infrastructure management or SLA delay breaches.',
        'Cost grows linearly with user count regardless of req/s traffic pattern.',
      ],
    },
    {
      id: 'on-premise',
      label: 'On-premise Server',
      serviceModel: 'Private (CapEx)',
      detail: `${onPremServers} × VM Large eq. · ₹2.4L/36 mo + ₹3,000/mo power & upkeep`,
      peakInstances: onPremServers,
      avgInstances: onPremServers,
      instanceHoursPerDay: onPremServers * 24,
      computeMonthlyInr: onPremCompute,
      storageMonthlyInr,
      transferMonthlyInr,
      totalMonthlyInr: onPremTotal,
      notes: [
        `Amortized CapEx: ₹${round2(onPremServers * onPremAmortizedPerServer).toLocaleString('en-IN')}/mo + ₹${(onPremServers * ABES_RATE_CARD.onPremise.monthlyPowerAndUpkeepInr).toLocaleString('en-IN')}/mo power & upkeep.`,
        'Storage and transfer included at rate-card parity for apples-to-apples comparison.',
      ],
    },
  ];

  const minTotal = Math.min(...rawOptions.map((o) => o.totalMonthlyInr));
  const maxTotal = Math.max(...rawOptions.map((o) => o.totalMonthlyInr));

  const costComparison: CostOptionBreakdown[] = rawOptions.map((opt) => ({
    ...opt,
    isCheapest: opt.totalMonthlyInr === minTotal,
    savingsVsMostExpensiveInr: round2(maxTotal - opt.totalMonthlyInr),
  }));

  const cheapestOption = costComparison.find((o) => o.isCheapest) ?? costComparison[0];

  // Mixed Plan Optimizer (base Reserved + peak On-demand across all VM sizes)
  const mixedPlan = computeMixedPlan(
    input.hourlyTraffic,
    storageMonthlyInr,
    transferMonthlyInr,
    iaasOnDemandTotal,
    iaasReservedTotal
  );

  // Cheapest pure cloud option (excludes on-premise) for break-even comparison
  const cloudCandidates = [
    { label: `On-demand IaaS (${selectedVmSpec.shortName})`, cost: iaasOnDemandTotal },
    { label: `Reserved IaaS (${selectedVmSpec.shortName})`, cost: iaasReservedTotal },
    { label: 'PaaS', cost: paasTotal },
    { label: 'SaaS', cost: saasTotal },
    { label: `Mixed Plan (${mixedPlan.best.vmName})`, cost: mixedPlan.best.totalMonthlyInr },
  ].sort((a, b) => a.cost - b.cost);

  const breakEven = computeBreakEven(
    peakReqPerSec,
    storageMonthlyInr,
    transferMonthlyInr,
    {
      iaasOnDemand: iaasOnDemandTotal,
      iaasReserved: iaasReservedTotal,
      paas: paasTotal,
      saas: saasTotal,
      mixed: mixedPlan.best.totalMonthlyInr,
    },
    cloudCandidates[0].label,
    cloudCandidates[0].cost
  );

  const recommendation = buildRecommendation(input, peakReqPerSec, selectedVmSize, {
    iaasOnDemand: iaasOnDemandTotal,
    iaasReserved: iaasReservedTotal,
    paas: paasTotal,
    saas: saasTotal,
    onPremise: onPremTotal,
  });

  return {
    input,
    systemParameters: {
      targetUtilisation: SYSTEM_PARAMETERS.targetUtilisation,
      minInstances: SYSTEM_PARAMETERS.minInstances,
      scaleUpDelayHours: SYSTEM_PARAMETERS.scaleUpDelayHours,
      daysPerMonth: SYSTEM_PARAMETERS.daysPerMonth,
      hoursPerMonth: SYSTEM_PARAMETERS.hoursPerMonth,
      onPremAmortizationMonths: SYSTEM_PARAMETERS.onPremAmortizationMonths,
    },
    trafficSummary: {
      peakReqPerSec: round2(peakReqPerSec),
      peakHour,
      minReqPerSec: round2(minReqPerSec),
      avgReqPerSec,
      peakToAvgRatio,
    },
    selectedVmSize,
    recommendation,
    costComparison,
    cheapestOption,
    elasticity: {
      iaas: selectedIaasSim,
      paas: paasSim,
      iaasBySize,
    },
    mixedPlan,
    breakEven,
    generatedAt: new Date().toISOString(),
  };
}
