import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../utils/adminAuth';
import {
  getAllDamLogs,
  getDamLogsByPartner,
  submitDamLog,
  verifyOrCommentDamLog,
} from '../../../../services/partnerService';

export async function GET(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const partnerId = searchParams.get('partnerId');
  const logs = partnerId ? getDamLogsByPartner(partnerId) : getAllDamLogs();
  return NextResponse.json({ success: true, logs });
}

export async function POST(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (!body?.partnerId || !body?.date) {
      return NextResponse.json(
        { error: 'partnerId and date (YYYY-MM-DD) are required.' },
        { status: 400 }
      );
    }

    const result = submitDamLog({
      partnerId: body.partnerId,
      partnerName: body.partnerName || '',
      date: body.date,
      audioCompleted: Boolean(body.audioCompleted),
      audioTitle: body.audioTitle,
      audioMinutes: body.audioMinutes ? Number(body.audioMinutes) : undefined,
      audioTakeaways: body.audioTakeaways,
      bookCompleted: Boolean(body.bookCompleted),
      bookTitle: body.bookTitle,
      bookMinutes: body.bookMinutes ? Number(body.bookMinutes) : undefined,
      bookTakeaways: body.bookTakeaways,
      meetingsAttended: body.meetingsAttended,
      activityDetails: body.activityDetails,
      ppvLogged: body.ppvLogged ? Number(body.ppvLogged) : 0,
      retailLogged: body.retailLogged ? Number(body.retailLogged) : 0,
      customDamFields: body.customDamFields,
      coachFeedback: body.coachFeedback,
      verifiedByCoach: true,
      isAdminException: Boolean(body.isAdminException),
      exceptionReason: body.exceptionReason ? String(body.exceptionReason).trim() : undefined,
    });

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to log DAM.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (!body?.id) {
      return NextResponse.json({ error: 'DAM log id is required.' }, { status: 400 });
    }

    const updated = verifyOrCommentDamLog(body.id, {
      verifiedByCoach: body.verifiedByCoach,
      coachFeedback: body.coachFeedback,
    });

    if (!updated) {
      return NextResponse.json({ error: 'DAM log not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, log: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update DAM log.' }, { status: 500 });
  }
}
