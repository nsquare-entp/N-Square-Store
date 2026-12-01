import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../utils/adminAuth';
import {
  getAllPartners,
  createPartnerCandidate,
  updatePartnerCandidate,
  deletePartnerCandidate,
  launchPartnerAccount,
  addPartnerPvOrder,
  deletePartnerPvOrder,
  getAllDamLogs,
} from '../../../services/partnerService';
import { IngestionChannel, LaunchKycData } from '../../../types/partner';

export async function GET(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const partners = getAllPartners();
  const damLogs = getAllDamLogs();
  return NextResponse.json({ success: true, partners, damLogs });
}

export async function POST(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (!body?.name || !body?.mobile) {
      return NextResponse.json(
        { error: 'Candidate name and mobile number are required.' },
        { status: 400 }
      );
    }

    const channel: IngestionChannel = body.channel || 'INBOUND_JOB_SOCIAL';
    const created = createPartnerCandidate({
      ...body,
      channel,
    });

    return NextResponse.json({ success: true, partner: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to create candidate.' },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (!body?.id) {
      return NextResponse.json({ error: 'Partner id is required.' }, { status: 400 });
    }

    if (body.action === 'LAUNCH_PARTNER' && body.launchKyc) {
      const launched = launchPartnerAccount(body.id, body.launchKyc as LaunchKycData);
      if (!launched) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, partner: launched });
    }

    if (body.action === 'ADD_PV_ORDER') {
      const pv = Number(body.pv);
      if (!Number.isFinite(pv) || pv <= 0) {
        return NextResponse.json({ error: 'Order PV must be greater than 0.' }, { status: 400 });
      }
      const updated = addPartnerPvOrder(body.id, {
        date: body.date || new Date().toISOString().slice(0, 10),
        orderType: body.orderType === 'RETAIL' ? 'RETAIL' : 'PERSONAL',
        pv,
        amountInr: body.amountInr ? Number(body.amountInr) : undefined,
        note: body.note,
      });
      if (!updated) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, partner: updated });
    }

    if (body.action === 'DELETE_PV_ORDER' && body.orderId) {
      const updated = deletePartnerPvOrder(body.id, body.orderId);
      if (!updated) {
        return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
      }
      return NextResponse.json({ success: true, partner: updated });
    }

    const { id, ...patch } = body;
    const updated = updatePartnerCandidate(id, patch);
    if (!updated) {
      return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, partner: updated });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to update candidate.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (!body?.id) {
      return NextResponse.json({ error: 'Partner id is required.' }, { status: 400 });
    }

    const deleted = deletePartnerCandidate(body.id);
    if (!deleted) {
      return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to delete candidate.' },
      { status: 500 }
    );
  }
}
