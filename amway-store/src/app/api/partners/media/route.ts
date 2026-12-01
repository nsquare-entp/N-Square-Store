import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { verifyAdminRequest } from '../../../../utils/adminAuth';
import { getWritableDataDir } from '../../../../utils/dataPath';

export const dynamic = 'force-dynamic';

function getMediaDir(): string {
  const dir = path.join(getWritableDataDir(), 'partner_media');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export async function GET(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const dir = getMediaDir();
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile())
    .map((e) => {
      const stat = fs.statSync(path.join(dir, e.name));
      return {
        filename: e.name,
        url: `/api/partners/media/${encodeURIComponent(e.name)}`,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return NextResponse.json({ success: true, mediaDir: dir, files });
}

export async function POST(request: Request) {
  if (!verifyAdminRequest(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const assetId = (formData.get('assetId') as string | null) || '';

    if (!file) {
      return NextResponse.json({ error: 'No media file provided.' }, { status: 400 });
    }

    const originalName = path.basename(file.name || 'module.mp4');
    const ext = path.extname(originalName).toLowerCase() || '.mp4';
    const allowedExts = ['.mp4', '.webm', '.mov', '.m4v', '.mp3', '.m4a', '.wav', '.ogg', '.pdf'];
    if (!allowedExts.includes(ext)) {
      return NextResponse.json(
        { error: `Unsupported media format (${ext}). Allowed: ${allowedExts.join(', ')}` },
        { status: 400 }
      );
    }

    const baseSanitized = path
      .basename(originalName, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 60);

    const prefix = assetId ? `${assetId.replace(/[^a-zA-Z0-9_-]/g, '')}_` : `${Date.now()}_`;
    const finalName = `${prefix}${baseSanitized}${ext}`;

    const dir = getMediaDir();
    const targetPath = path.join(dir, finalName);

    const arrayBuffer = await file.arrayBuffer();
    fs.writeFileSync(targetPath, Buffer.from(arrayBuffer));

    const url = `/api/partners/media/${encodeURIComponent(finalName)}`;
    return NextResponse.json(
      {
        success: true,
        filename: finalName,
        url,
        sizeBytes: arrayBuffer.byteLength,
        ext,
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to upload media file.' },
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
    const safeName = path.basename(String(body?.filename || ''));
    if (!safeName) {
      return NextResponse.json({ error: 'filename is required.' }, { status: 400 });
    }

    const targetPath = path.join(getMediaDir(), safeName);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Delete failed.' }, { status: 500 });
  }
}
