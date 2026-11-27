import { NextResponse } from 'next/server';
import { getCatalog } from '../../../../services/catalogService';
import { repriceCartWithCatalog } from '../../../../utils/cartPricing';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const items = body.items;

    if (!Array.isArray(items)) {
      return NextResponse.json({ error: 'items must be an array' }, { status: 400 });
    }

    if (items.length === 0) {
      return NextResponse.json(
        { success: true, items: [], updatedCount: 0, priceChanges: [] },
        {
          headers: {
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Pragma': 'no-cache',
          },
        }
      );
    }

    const catalog = getCatalog();
    const result = repriceCartWithCatalog(items, catalog);

    return NextResponse.json(
      {
        success: true,
        items: result.updatedCart,
        updatedCount: result.priceChanges.length,
        priceChanges: result.priceChanges,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Pragma': 'no-cache',
        },
      }
    );
  } catch (err: any) {
    console.error('Error refreshing cart prices:', err);
    return NextResponse.json({ error: err.message || 'Failed to refresh cart prices' }, { status: 500 });
  }
}
