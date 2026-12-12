import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureCustomerForUser, getLiveSupabaseAdmin, nextSupabasePrefixedId } from '@/lib/data';
import { getDemoDb, nextPrefixedId, saveDemoDb } from '@/lib/demo-store';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const customer = await ensureCustomerForUser(user);
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: addresses } = await admin
      .from('customer_addresses')
      .select('*')
      .eq('customer_id', customer.customer_id)
      .eq('status', 'Active')
      .order('created_at', { ascending: false });
    return NextResponse.json({ addresses: addresses || [] });
  }

  const db = getDemoDb();
  const addresses = db.addresses.filter((a) => a.customer_id === customer.customer_id && a.status === 'Active');
  return NextResponse.json({ addresses });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const fullName = String(body.full_name || '').trim();
  const contactNo = String(body.contact_no || '').trim();
  const streetAddress = String(body.street_address || '').trim();
  const barangay = String(body.barangay || '').trim();
  const city = String(body.city || '').trim();
  const province = String(body.province || '').trim();
  const postalCode = String(body.postal_code || '').trim();
  const isDefault = Boolean(body.is_default);

  if (!fullName || !contactNo || !streetAddress || !barangay || !city || !province) {
    return NextResponse.json({ error: 'Please complete all required address fields.' }, { status: 400 });
  }

  const customer = await ensureCustomerForUser(user);
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    if (isDefault) {
      await admin
        .from('customer_addresses')
        .update({ is_default: false })
        .eq('customer_id', customer.customer_id);
    }

    const addressId = await nextSupabasePrefixedId(admin, 'customer_addresses', 'address_id', 'ADDR-');
    const newAddr = {
      address_id: addressId,
      customer_id: customer.customer_id,
      full_name: fullName,
      contact_no: contactNo,
      street_address: streetAddress,
      barangay,
      city,
      province,
      postal_code: postalCode || null,
      is_default: isDefault,
      status: 'Active' as const,
    };
    const { error } = await admin.from('customer_addresses').insert(newAddr);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ address: newAddr }, { status: 201 });
  }

  const db = getDemoDb();
  if (isDefault) {
    db.addresses
      .filter((a) => a.customer_id === customer.customer_id)
      .forEach((a) => {
        a.is_default = false;
      });
  }

  const newAddr = {
    address_id: nextPrefixedId('ADDR-', db.addresses.map((a) => a.address_id), 1),
    customer_id: customer.customer_id,
    full_name: fullName,
    contact_no: contactNo,
    street_address: streetAddress,
    barangay,
    city,
    province,
    postal_code: postalCode || null,
    is_default: isDefault,
    status: 'Active' as const,
  };

  db.addresses.push(newAddr);
  saveDemoDb(db);
  return NextResponse.json({ address: newAddr }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const addressId = String(body.address_id || '');

  const customer = await ensureCustomerForUser(user);
  const admin = getLiveSupabaseAdmin();
  if (admin) {
    const { data: addr } = await admin
      .from('customer_addresses')
      .select('*')
      .eq('address_id', addressId)
      .eq('customer_id', customer.customer_id)
      .eq('status', 'Active')
      .maybeSingle();
    if (!addr) return NextResponse.json({ error: 'Address not found.' }, { status: 404 });

    if (body.status === 'Inactive') {
      const { data: updated } = await admin
        .from('customer_addresses')
        .update({ status: 'Inactive', is_default: false })
        .eq('address_id', addressId)
        .select('*')
        .single();
      return NextResponse.json({ address: updated });
    }

    const patch: Record<string, unknown> = {};
    if (typeof body.full_name === 'string' && body.full_name.trim()) patch.full_name = body.full_name.trim();
    if (typeof body.contact_no === 'string' && body.contact_no.trim()) patch.contact_no = body.contact_no.trim();
    if (typeof body.street_address === 'string' && body.street_address.trim()) patch.street_address = body.street_address.trim();
    if (typeof body.barangay === 'string' && body.barangay.trim()) patch.barangay = body.barangay.trim();
    if (typeof body.city === 'string' && body.city.trim()) patch.city = body.city.trim();
    if (typeof body.province === 'string' && body.province.trim()) patch.province = body.province.trim();
    if (typeof body.postal_code === 'string') patch.postal_code = body.postal_code.trim() || null;

    if (body.is_default === true) {
      await admin
        .from('customer_addresses')
        .update({ is_default: false })
        .eq('customer_id', customer.customer_id);
      patch.is_default = true;
    }

    const { data: updated, error } = await admin
      .from('customer_addresses')
      .update(patch)
      .eq('address_id', addressId)
      .select('*')
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ address: updated });
  }

  const db = getDemoDb();
  const addr = db.addresses.find(
    (a) => a.address_id === addressId && a.customer_id === customer.customer_id && a.status === 'Active'
  );
  if (!addr) return NextResponse.json({ error: 'Address not found.' }, { status: 404 });

  if (body.status === 'Inactive') {
    addr.status = 'Inactive';
    addr.is_default = false;
    saveDemoDb(db);
    return NextResponse.json({ address: addr });
  }

  if (typeof body.full_name === 'string' && body.full_name.trim()) addr.full_name = body.full_name.trim();
  if (typeof body.contact_no === 'string' && body.contact_no.trim()) addr.contact_no = body.contact_no.trim();
  if (typeof body.street_address === 'string' && body.street_address.trim()) addr.street_address = body.street_address.trim();
  if (typeof body.barangay === 'string' && body.barangay.trim()) addr.barangay = body.barangay.trim();
  if (typeof body.city === 'string' && body.city.trim()) addr.city = body.city.trim();
  if (typeof body.province === 'string' && body.province.trim()) addr.province = body.province.trim();
  if (typeof body.postal_code === 'string') addr.postal_code = body.postal_code.trim() || null;

  if (body.is_default === true) {
    db.addresses
      .filter((a) => a.customer_id === customer.customer_id)
      .forEach((a) => {
        a.is_default = a.address_id === addr.address_id;
      });
  }

  saveDemoDb(db);
  return NextResponse.json({ address: addr });
}
