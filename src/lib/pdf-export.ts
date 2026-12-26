'use client';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { EstimateResponse } from '@/lib/types';

function inrAscii(value: number): string {
  return `Rs. ${Math.round(value).toLocaleString('en-IN')}`;
}

export function exportEstimateToPdf(estimate: EstimateResponse, scenarioUrl?: string): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 44;

  // Header band
  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, pageWidth, 84, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('CloudWise Scenario Report', margin, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    'ABES Cloud Hackathon 2026 · Problem 2 (Simulated ABES Cloud Rate Card)',
    margin,
    54
  );
  doc.text(
    `Scenario: ${estimate.input.name}  |  Generated: ${new Date(estimate.generatedAt).toLocaleString('en-IN')}`,
    margin,
    70
  );

  y = 108;
  doc.setTextColor(15, 23, 42);

  // Recommendation summary box
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 76, 6, 6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(30, 64, 175);
  doc.text(
    `Recommended: ${estimate.recommendation.serviceModel} on ${estimate.recommendation.deploymentModel} Cloud`,
    margin + 14,
    y + 22
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  const serviceLines = doc.splitTextToSize(
    `[${estimate.recommendation.serviceRuleId}] ${estimate.recommendation.serviceReason}`,
    pageWidth - margin * 2 - 28
  );
  doc.text(serviceLines, margin + 14, y + 38);

  const deployY = y + 38 + serviceLines.length * 11;
  const deployLines = doc.splitTextToSize(
    `[${estimate.recommendation.deploymentRuleId}] ${estimate.recommendation.deploymentReason}`,
    pageWidth - margin * 2 - 28
  );
  doc.text(deployLines, margin + 14, deployY);

  y += 96;

  // Workload Inputs table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('1. Workload Inputs & System Parameters', margin, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [30, 41, 59] },
    head: [['Parameter', 'Value', 'System Parameter', 'Value']],
    body: [
      [
        'Active Users',
        estimate.input.users.toLocaleString('en-IN'),
        'Target Utilisation',
        `${Math.round(estimate.systemParameters.targetUtilisation * 100)}%`,
      ],
      [
        'Peak / Avg Traffic',
        `${estimate.trafficSummary.peakReqPerSec} / ${estimate.trafficSummary.avgReqPerSec} req/s`,
        'Minimum Instances',
        `${estimate.systemParameters.minInstances} per hour`,
      ],
      [
        'Storage / Data Out',
        `${estimate.input.storageGb} GB / ${estimate.input.dataOutGb} GB`,
        'Scale-up Delay',
        `${estimate.systemParameters.scaleUpDelayHours} hour`,
      ],
      [
        'OS Control / On Campus',
        `${estimate.input.needsOsControl ? 'Yes' : 'No'} / ${estimate.input.dataOnCampus ? 'Yes' : 'No'}`,
        'Billing Month',
        `${estimate.systemParameters.daysPerMonth} days (${estimate.systemParameters.hoursPerMonth} hrs)`,
      ],
    ],
  });

  // @ts-expect-error jspdf-autotable attaches lastAutoTable
  y = doc.lastAutoTable.finalY + 20;

  // Monthly Cost Comparison
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Monthly Cost Comparison (30-Day Month)', margin, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [29, 78, 216] },
    head: [['Option', 'Compute', 'Storage', 'Transfer', 'Total / Month']],
    body: estimate.costComparison.map((row) => [
      `${row.label}${row.isCheapest ? ' (Lowest)' : ''}`,
      inrAscii(row.computeMonthlyInr),
      inrAscii(row.storageMonthlyInr),
      inrAscii(row.transferMonthlyInr),
      inrAscii(row.totalMonthlyInr),
    ]),
  });

  // @ts-expect-error jspdf-autotable attaches lastAutoTable
  y = doc.lastAutoTable.finalY + 20;

  // Elasticity & Bonus Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Elasticity, Mixed Plan & Break-Even Highlights', margin, y);
  y += 8;

  const paasSim = estimate.elasticity.paas;
  const iaasSim = estimate.elasticity.iaas;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [15, 118, 110] },
    head: [['Metric', 'IaaS (Selected VM)', 'PaaS']],
    body: [
      ['Peak Instances Needed', String(iaasSim.peakInstances), String(paasSim.peakInstances)],
      [
        'Over-provisioning Waste',
        `${iaasSim.overProvisioningWastePct}% (${iaasSim.overProvisioningWasteHoursPerDay} inst-hrs/day)`,
        `${paasSim.overProvisioningWastePct}% (${paasSim.overProvisioningWasteHoursPerDay} inst-hrs/day)`,
      ],
      [
        'Monthly Savings vs Fixed Peak',
        inrAscii(iaasSim.moneySavedMonthlyInr),
        inrAscii(paasSim.moneySavedMonthlyInr),
      ],
      [
        'SLA Breach Hours (1h delay)',
        iaasSim.slaBreachCount > 0
          ? iaasSim.slaBreachHours.map((h) => `${String(h).padStart(2, '0')}:00`).join(', ')
          : 'None',
        paasSim.slaBreachCount > 0
          ? paasSim.slaBreachHours.map((h) => `${String(h).padStart(2, '0')}:00`).join(', ')
          : 'None',
      ],
      [
        'Optimal Mixed Plan (Bonus)',
        `${estimate.mixedPlan.best.reservedCount} reserved + on-demand ${estimate.mixedPlan.best.vmName} = ${inrAscii(estimate.mixedPlan.best.totalMonthlyInr)}/mo`,
        `Saves ${estimate.mixedPlan.savingsPctVsBestPure}% vs best pure IaaS`,
      ],
      [
        'On-Premise Break-Even (Bonus)',
        estimate.breakEven.breakEvenMonthVsCheapestCloud !== null
          ? `Month ${estimate.breakEven.breakEvenMonthVsCheapestCloud} vs ${estimate.breakEven.cheapestCloudLabel}`
          : `No break-even within 120 months vs ${estimate.breakEven.cheapestCloudLabel}`,
        `Upfront: ${inrAscii(estimate.breakEven.onPremiseUpfrontCapexInr)} (${estimate.breakEven.onPremiseServers} server(s))`,
      ],
    ],
  });

  // @ts-expect-error jspdf-autotable attaches lastAutoTable
  y = doc.lastAutoTable.finalY + 20;

  // Hourly traffic compact table on page 2 if close to bottom
  if (y > 600) {
    doc.addPage();
    y = 44;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('4. 24-Hour Elasticity Schedule (Selected IaaS)', margin, y);
  y += 8;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    styles: { fontSize: 7.5, cellPadding: 3 },
    headStyles: { fillColor: [51, 65, 85] },
    head: [['Hour', 'req/s', 'Needed', 'Active', 'Peak', 'Status', 'Hour', 'req/s', 'Needed', 'Active', 'Peak', 'Status']],
    body: Array.from({ length: 12 }, (_, i) => {
      const a = iaasSim.hourly[i];
      const b = iaasSim.hourly[i + 12];
      return [
        a.label,
        String(a.reqPerSec),
        String(a.instancesNeeded),
        String(a.activeInstances),
        String(a.fixedPeakInstances),
        a.isSlaBreach ? 'BREACH' : 'OK',
        b.label,
        String(b.reqPerSec),
        String(b.instancesNeeded),
        String(b.activeInstances),
        String(b.fixedPeakInstances),
        b.isSlaBreach ? 'BREACH' : 'OK',
      ];
    }),
  });

  const footerY = doc.internal.pageSize.getHeight() - 26;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    scenarioUrl
      ? `Shareable link: ${scenarioUrl}`
      : 'All prices simulated from the fictional ABES Cloud rate card. Nothing is actually billed.',
    margin,
    footerY
  );

  const safeName = (estimate.input.name || 'cloudwise-scenario')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  doc.save(`${safeName || 'cloudwise-scenario'}-report.pdf`);
}
