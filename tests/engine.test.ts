import assert from 'node:assert/strict';
import {
  ABES_RATE_CARD,
  SYSTEM_PARAMETERS,
  WORKLOAD_TEMPLATES,
} from '../src/config/cloudwise.config';
import {
  computeInstancesNeeded,
  runCloudWiseEstimate,
  simulateElasticity,
} from '../src/lib/engine';
import { parseWorkloadDeterministic } from '../src/lib/nl-parser';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    throw err;
  }
}

test('system parameters match ABES hackathon page 1 specification', () => {
  assert.equal(SYSTEM_PARAMETERS.targetUtilisation, 0.70);
  assert.equal(SYSTEM_PARAMETERS.minInstances, 1);
  assert.equal(SYSTEM_PARAMETERS.scaleUpDelayHours, 1);
  assert.equal(SYSTEM_PARAMETERS.hoursPerMonth, 720);
  assert.equal(ABES_RATE_CARD.iaasVms.small.hourlyRateInr, 4);
  assert.equal(ABES_RATE_CARD.iaasVms.medium.hourlyRateInr, 8);
  assert.equal(ABES_RATE_CARD.iaasVms.large.hourlyRateInr, 16);
  assert.equal(ABES_RATE_CARD.paas.hourlyRateInr, 6);
  assert.equal(ABES_RATE_CARD.saas.pricePerUserPerMonthInr, 150);
  assert.equal(ABES_RATE_CARD.storagePerGbMonthInr, 2);
  assert.equal(ABES_RATE_CARD.dataTransferOutPerGbInr, 5);
});

test('computeInstancesNeeded applies 70% target utilisation and min 1 instance', () => {
  // Zero traffic still enforces min 1 instance
  assert.equal(computeInstancesNeeded(0, 100), 1);
  // 100 req/s * 0.70 = 70 req/s effective capacity
  assert.equal(computeInstancesNeeded(70, 100), 1);
  assert.equal(computeInstancesNeeded(71, 100), 2);
  // 200 req/s * 0.70 = 140 req/s effective capacity
  assert.equal(computeInstancesNeeded(140, 200), 1);
  assert.equal(computeInstancesNeeded(281, 400), 2);
  // Floating-point boundary: 210 / (100 * 0.70) === 3 (not 4)
  assert.equal(computeInstancesNeeded(210, 100), 3);
});

test('elasticity simulator detects SLA breach hours caused by 1h scale-up delay', () => {
  const flat = new Array(24).fill(50);
  const flatSim = simulateElasticity(flat, {
    targetLabel: 'VM Small',
    hourlyRateInr: 4,
    capacityPerInstanceReqPerSec: 100,
  });
  assert.equal(flatSim.slaBreachCount, 0);
  assert.equal(flatSim.overProvisioningWastePct, 0);
  assert.equal(flatSim.moneySavedMonthlyInr, 0);

  // Spike at hour 10 from 50 req/s (1 inst) to 200 req/s (3 inst on VM Small)
  const spike = new Array(24).fill(50);
  spike[10] = 200;
  spike[11] = 200;
  const spikeSim = simulateElasticity(spike, {
    targetLabel: 'VM Small',
    hourlyRateInr: 4,
    capacityPerInstanceReqPerSec: 100,
  });
  assert.deepEqual(spikeSim.slaBreachHours, [10]);
  assert.equal(spikeSim.hourly[10].activeInstances, 1);
  assert.equal(spikeSim.hourly[10].instancesNeeded, 3);
  assert.equal(spikeSim.hourly[11].activeInstances, 3);
  assert.ok(spikeSim.overProvisioningWastePct > 50);
  assert.ok(spikeSim.moneySavedMonthlyInr > 0);
});

test('recommendation rules cover IaaS, PaaS, SaaS and Public, Private, Hybrid, Community', () => {
  const smallMvp = runCloudWiseEstimate(WORKLOAD_TEMPLATES.find((t) => t.id === 'incubation-saas')!);
  assert.equal(smallMvp.recommendation.serviceModel, 'SaaS');
  assert.equal(smallMvp.recommendation.deploymentModel, 'Public');

  const erp = runCloudWiseEstimate(WORKLOAD_TEMPLATES.find((t) => t.id === 'college-erp')!);
  assert.equal(erp.recommendation.deploymentModel, 'Hybrid'); // peak 320 > 280 + on campus

  const smallPrivate = runCloudWiseEstimate({
    name: 'Small Campus Tool',
    users: 200,
    hourlyTraffic: new Array(24).fill(100),
    storageGb: 50,
    dataOutGb: 50,
    needsOsControl: false,
    dataOnCampus: true,
    sharedCommunity: false,
  });
  assert.equal(smallPrivate.recommendation.deploymentModel, 'Private');
  assert.equal(smallPrivate.recommendation.serviceModel, 'PaaS');

  const mlLab = runCloudWiseEstimate(WORKLOAD_TEMPLATES.find((t) => t.id === 'ml-lab-cluster')!);
  assert.equal(mlLab.recommendation.serviceModel, 'IaaS');
  assert.equal(mlLab.recommendation.deploymentModel, 'Community');
});

test('cost comparison separates compute, storage, and transfer accurately', () => {
  const res = runCloudWiseEstimate(WORKLOAD_TEMPLATES.find((t) => t.id === 'food-delivery')!);
  assert.equal(res.costComparison.length, 5);
  for (const row of res.costComparison) {
    assert.equal(row.storageMonthlyInr, 250 * 2);
    assert.equal(row.transferMonthlyInr, 1200 * 5);
    assert.equal(
      Math.round(row.computeMonthlyInr + row.storageMonthlyInr + row.transferMonthlyInr),
      Math.round(row.totalMonthlyInr)
    );
  }
});

test('mixed plan optimizer never costs more than pure on-demand or pure reserved', () => {
  for (const tpl of WORKLOAD_TEMPLATES) {
    const res = runCloudWiseEstimate(tpl);
    const bestPure = Math.min(
      res.mixedPlan.pureOnDemandMonthlyInr,
      res.mixedPlan.pureReservedMonthlyInr
    );
    assert.ok(
      res.mixedPlan.best.totalMonthlyInr <= bestPure + 0.01,
      `Mixed plan exceeded best pure plan for ${tpl.name}`
    );
  }
});

test('break-even calculation matches manual formula', () => {
  const res = runCloudWiseEstimate({
    name: 'Steady High Load',
    users: 500,
    hourlyTraffic: new Array(24).fill(260), // 1 VM Large = ₹16/hr * 720 = ₹11,520/mo compute
    storageGb: 100,
    dataOutGb: 100,
    needsOsControl: false,
    dataOnCampus: false,
    preferredVmSize: 'large',
  });
  // On-prem upfront = 2,40,000, recurring = 3,000 + storage + transfer
  // On-demand = 11,520 + storage + transfer -> diff = 8,520/mo -> ceil(240000 / 8520) = 29
  assert.equal(res.breakEven.onPremiseServers, 1);
  assert.equal(res.breakEven.breakEvenMonthVsOnDemand, 29);
});

test('deterministic natural-language parser extracts key fields', () => {
  const parsed = parseWorkloadDeterministic(
    'College exam results portal for 2500 students peaking at 500 req/s with 300 GB storage, 1 TB data out, data must stay on campus'
  );
  assert.equal(parsed.workload.users, 2500);
  assert.equal(Math.max(...parsed.workload.hourlyTraffic), 500);
  assert.equal(parsed.workload.storageGb, 300);
  assert.equal(parsed.workload.dataOutGb, 1024);
  assert.equal(parsed.workload.dataOnCampus, true);
});

console.log('\nAll CloudWise engine tests passed!');
