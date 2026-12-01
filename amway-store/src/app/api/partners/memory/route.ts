import { NextResponse } from 'next/server';
import { verifyAdminRequest } from '../../../../utils/adminAuth';
import {
  addPartnerMemoryEntries,
  updatePartnerMemoryEntry,
  deletePartnerMemoryEntry,
} from '../../../../services/partnerService';

export async function POST(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { partnerId, category, content, speaker, pinned } = body;
    if (!partnerId || !content?.trim()) {
      return NextResponse.json(
        { error: 'partnerId and memory content are required.' },
        { status: 400 }
      );
    }

    const partner = addPartnerMemoryEntries(partnerId, [
      {
        source: 'ADMIN_MANUAL',
        category: category || 'PERSONAL_CONTEXT',
        speaker: speaker || 'Admin',
        content: content.trim(),
        pinned: Boolean(pinned),
        editedByAdmin: true,
      },
    ]);

    if (!partner) {
      return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, partner });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to add memory.' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { partnerId, memoryId, ...patch } = body;
    if (!partnerId || !memoryId) {
      return NextResponse.json(
        { error: 'partnerId and memoryId are required.' },
        { status: 400 }
      );
    }

    const partner = updatePartnerMemoryEntry(partnerId, memoryId, patch);
    if (!partner) {
      return NextResponse.json({ error: 'Partner or memory item not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, partner });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update memory.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { partnerId, memoryId } = body;
    if (!partnerId || !memoryId) {
      return NextResponse.json(
        { error: 'partnerId and memoryId are required.' },
        { status: 400 }
      );
    }

    const partner = deletePartnerMemoryEntry(partnerId, memoryId);
    if (!partner) {
      return NextResponse.json({ error: 'Partner not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, partner });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to delete memory.' }, { status: 500 });
  }
}
