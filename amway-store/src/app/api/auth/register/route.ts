import { NextResponse } from 'next/server';
import { getUserByLoginKey, createUser } from '../../../../services/userService';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, mobile, password, email, address } = body;

    // Validate mandatory fields
    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json(
        { error: 'Full name is required.' },
        { status: 400 }
      );
    }

    if (!mobile || typeof mobile !== 'string') {
      return NextResponse.json(
        { error: 'Mobile number is required.' },
        { status: 400 }
      );
    }

    const cleanDigits = mobile.replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      return NextResponse.json(
        { error: 'Please enter a valid 10-digit mobile number.' },
        { status: 400 }
      );
    }

    // Keep the last 10 digits as standard primary mobile in India (+91 or leading 0 omitted)
    const normalizedMobile = cleanDigits.length > 10 ? cleanDigits.slice(-10) : cleanDigits;

    if (!password || typeof password !== 'string' || password.trim().length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters long.' },
        { status: 400 }
      );
    }

    // Check if account already exists with this mobile number
    const existing = getUserByLoginKey(normalizedMobile);
    if (existing) {
      return NextResponse.json(
        {
          error: 'An account with this mobile number already exists. Please log in directly.',
          existingId: existing.id,
        },
        { status: 409 }
      );
    }

    // Also check email duplicate if email provided
    if (email && typeof email === 'string' && email.trim()) {
      const existingEmail = getUserByLoginKey(email.trim());
      if (existingEmail) {
        return NextResponse.json(
          { error: 'An account with this email address already exists. Please log in.' },
          { status: 409 }
        );
      }
    }

    // Create user with PENDING_APPROVAL status
    const newUser = createUser({
      name: name.trim(),
      mobile: normalizedMobile,
      password: password.trim(),
      email: email && typeof email === 'string' ? email.trim() : undefined,
      address: address && typeof address === 'object' ? {
        street: address.street?.trim() || undefined,
        city: address.city?.trim() || undefined,
        state: address.state?.trim() || undefined,
        pincode: address.pincode?.trim() || undefined,
      } : undefined,
      status: 'PENDING_APPROVAL',
      notes: 'Self-registered customer account (Pending Admin Approval)',
    });

    const { password: _, ...safeUser } = newUser;

    return NextResponse.json(
      {
        success: true,
        message: 'Account created successfully and submitted for admin approval.',
        user: safeUser,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('[Register API] Error:', err);
    return NextResponse.json(
      { error: err.message || 'Internal server error while registering account.' },
      { status: 500 }
    );
  }
}
