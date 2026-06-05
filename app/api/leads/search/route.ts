import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';

interface LeadSearchRow {
  id: string;
  name: string;
  cid: string | null;
  phones: string[] | null;
  address:
    | {
        division?: string;
        district?: string;
        area?: string;
        address?: string;
      }
    | string
    | null;
  source: string | null;
  status: string | null;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();

  if (!q || q.length < 2) {
    return NextResponse.json({ leads: [] });
  }

  const supabase = createAdminClient();
  const safeQuery = q.replace(/[{},]/g, ' ');
  const filters = [
    `name.ilike.%${safeQuery}%`,
    `cid.ilike.%${safeQuery}%`,
  ];

  if (/^[+\d\s()-]+$/.test(q)) {
    filters.push(`phones.cs.{${q.replace(/[{}"]/g, '')}}`);
  }

  const { data, error } = await supabase
    .from('leads')
    .select('id, name, cid, phones, address, source, status')
    .or(filters.join(','))
    .order('created_at', { ascending: false })
    .limit(10);

  if (error) {
    console.error('[lead-search] Failed to search leads', error);
    return NextResponse.json({ leads: [], error: error.message }, { status: 500 });
  }

  const leads = ((data || []) as LeadSearchRow[]).map((lead) => ({
    id: lead.id,
    name: lead.name,
    cid: lead.cid || '',
    phone: Array.isArray(lead.phones) ? lead.phones[0] || '' : '',
    address: formatAddress(lead.address),
    source: lead.source || '',
    status: lead.status || '',
  }));

  return NextResponse.json({ leads });
}

function formatAddress(address: LeadSearchRow['address']) {
  if (!address) return '';
  if (typeof address === 'string') return address;
  return [address.area, address.district, address.division, address.address]
    .filter(Boolean)
    .join(', ');
}
