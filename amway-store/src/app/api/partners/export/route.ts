import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../utils/adminAuth';
import {
  getAllPartners,
  getAllDamLogs,
  computeMonthlyPvTotals,
} from '../../../../services/partnerService';
import { getPartnerConfig } from '../../../../services/partnerConfigService';
import { buildXlsxBuffer } from '../../../../utils/xlsxBuilder';

export async function GET(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const partners = getAllPartners();
  const damLogs = getAllDamLogs();
  const config = getPartnerConfig();
  const orderedSteps = [...config.steps].filter((s) => s.active).sort((a, b) => a.order - b.order);

  // Sheet 1: Prospective Partner Tracker
  const trackerHeaders = [
    'Partner ID',
    'Name',
    'Mobile',
    'Channel',
    'City',
    'Profession',
    'Current Stage',
    'Overall Score',
    'Humble',
    'Appreciative',
    'Smart',
    'Hungry',
    'FDS (Why)',
    ...orderedSteps.map((s) => `${s.shortCode} Date/Status`),
    'Created At',
  ];

  const trackerRows = partners.map((p) => [
    p.id,
    p.name,
    p.mobile,
    p.channel,
    p.location?.city || '',
    p.profession || '',
    p.status,
    p.overallScore ?? '',
    p.ghashRatings?.humble ?? '',
    p.ghashRatings?.appreciative ?? '',
    p.ghashRatings?.smart ?? '',
    p.ghashRatings?.hungry ?? '',
    p.futureDesiredState || '',
    ...orderedSteps.map((s) => {
      const rec = p.stepRecords?.[s.id];
      if (!rec) return '';
      if (rec.skipped) return 'SKIPPED';
      return rec.completedDate || rec.scheduledDate || (rec.stepScore ? `Score ${rec.stepScore}` : 'ACTIVE');
    }),
    p.createdAt.slice(0, 10),
  ]);

  // Sheet 2: CoreRun_HTP_Habits (30 / 90 / 90+ Days)
  const dcrHeaders = [
    'Partner ID',
    'Partner Name',
    'Core Run Horizon',
    'Core Run Phase',
    'Current Streak (Days)',
    'Longest Streak',
    'Total DAM Submissions',
    'Week-1 HTP Achieved',
    'Monthly PPV',
    'Monthly Retail (INR)',
    'Preferred Customers',
    'Last DAM Date',
  ];

  const currentMonth = new Date().toISOString().slice(0, 7);
  const launchedPartners = partners.filter((p) => p.status === 'LAUNCHED_ACTIVE' || p.incubation);
  const dcrRows: Array<Array<string | number | boolean>> = launchedPartners.map((p) => {
    const pvMonth = p.incubation?.pvEntries
      ? computeMonthlyPvTotals(p.incubation.pvEntries, currentMonth)
      : null;
    return [
      p.id,
      p.name,
      p.incubation?.coreRunTrack === 'ABOVE_90_DAY'
        ? '90+ Day Ongoing'
        : p.incubation?.coreRunTrack === '90_DAY'
          ? '90-Day Core Run'
          : '30-Day Core Run',
      p.incubation?.currentPhase || 'PHASE_A',
      p.incubation?.coreRunStreak ?? 0,
      p.incubation?.longestStreak ?? 0,
      p.incubation?.totalDamSubmissions ?? 0,
      p.incubation?.firstWeekHtpAchieved ? 'YES' : 'NO',
      pvMonth ? pvMonth.totalPv : (p.incubation?.monthlyPpv ?? 0),
      pvMonth ? pvMonth.retailAmountInr : (p.incubation?.monthlyRetailVolume ?? 0),
      pvMonth ? Math.max(p.incubation?.retailCustomersCount ?? 0, pvMonth.retailOrderCount) : (p.incubation?.retailCustomersCount ?? 0),
      p.incubation?.lastDamDate || '',
    ];
  });

  if (dcrRows.length > 0) {
    const lastRow = dcrRows.length + 1;
    // Append summary row with Excel formulas
    const summaryRow: any[] = [
      { value: 'TOTALS', bold: true },
      { value: `${dcrRows.length} Partners`, bold: true },
      '',
      '',
      '',
      '',
      { formula: `SUM(G2:G${lastRow})`, value: 0, bold: true },
      '',
      { formula: `SUM(I2:I${lastRow})`, value: 0, bold: true },
      { formula: `SUM(J2:J${lastRow})`, value: 0, bold: true },
      { formula: `SUM(K2:K${lastRow})`, value: 0, bold: true },
      '',
    ];
    dcrRows.push(summaryRow);
  }

  // Sheet 3: DAM Daily Logs
  const damHeaders = [
    'Date',
    'Partner Name',
    'Core Run Day #',
    'Audio Completed',
    'Audio Title',
    'Book Completed',
    'Book Title',
    'Meetings Attended',
    'Activity & Retail',
    'Daily Score (0-3)',
    'Coach Verified',
  ];

  const damRows = damLogs.map((l) => [
    l.date,
    l.partnerName,
    l.dayNumber,
    l.audioCompleted ? 'YES' : 'NO',
    l.audioTitle || '',
    l.bookCompleted ? 'YES' : 'NO',
    l.bookTitle || '',
    l.meetingsAttended || '',
    l.activityDetails || '',
    l.score,
    l.verifiedByCoach ? 'YES' : 'PENDING',
  ]);

  // Sheet 4: Huddle & Long-Term Memory Log
  const memoryHeaders = [
    'Partner ID',
    'Partner Name',
    'Category',
    'Source',
    'Speaker',
    'Pinned',
    'Memory Insight',
    'Updated Date',
  ];

  const memoryRows = partners.flatMap((p) =>
    (p.memoryTimeline || []).map((m) => [
      p.id,
      p.name,
      m.category,
      m.source,
      m.speaker || '',
      m.pinned ? 'PINNED' : '',
      m.content,
      m.updatedAt.slice(0, 10),
    ])
  );

  const buffer = buildXlsxBuffer([
    { name: 'Prospective Partner Tracker', headers: trackerHeaders, rows: trackerRows },
    { name: '30DCR_HTP Habits', headers: dcrHeaders, rows: dcrRows },
    { name: 'DAM Daily Logs', headers: damHeaders, rows: damRows },
    { name: 'Huddle & AI Memory', headers: memoryHeaders, rows: memoryRows },
  ]);

  const fileName = `India_IBO_Tracking_Export_${new Date().toISOString().slice(0, 10)}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'no-store',
    },
  });
}
