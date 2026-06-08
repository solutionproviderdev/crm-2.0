import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';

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

  const cookieStore = await cookies();
  const sessionClient = createClient(cookieStore);
  const {
    data: { user },
    error: authError,
  } = await sessionClient.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ leads: [], error: 'Authentication required.' }, { status: 401 });
  }

  const supabase = createAdminClient();
  const { data: profile } = await supabase
    .from('users')
    .select('type')
    .eq('id', user.id)
    .maybeSingle();
  const isAdmin = profile?.type === 'Admin';
  const safeQuery = q.replace(/[{},]/g, ' ');
  const filters = [
    `name.ilike.%${safeQuery}%`,
    `cid.ilike.%${safeQuery}%`,
  ];

  if (/^[+\d\s()-]+$/.test(q)) {
    filters.push(`phones.cs.{${q.replace(/[{}"]/g, '')}}`);
  }

  let allowedLeadIds: string[] | null = null;

  if (!isAdmin) {
    const [{ data: ownedLeads }, { data: assignedLeads }] = await Promise.all([
      supabase
        .from('leads')
        .select('id')
        .or(
          [
            `created_by.eq.${user.id}`,
            `current_owner_id.eq.${user.id}`,
            `cre_id.eq.${user.id}`,
            `sales_executive_id.eq.${user.id}`,
          ].join(','),
        ),
      supabase
        .from('lead_assignments')
        .select('lead_id')
        .eq('assigned_to', user.id)
        .eq('is_current', true),
    ]);

    allowedLeadIds = Array.from(
      new Set([
        ...((ownedLeads || []) as { id: string }[]).map(lead => lead.id),
        ...((assignedLeads || []) as { lead_id: string }[]).map(assignment => assignment.lead_id),
      ]),
    );

    if (allowedLeadIds.length === 0) {
      return NextResponse.json({ leads: [] });
    }
  }

  let query = supabase
    .from('leads')
    .select('id, name, cid, phones, address, source, status')
    .or(filters.join(','))
    .order('created_at', { ascending: false })
    .limit(10);

  if (allowedLeadIds) {
    query = query.in('id', allowedLeadIds);
  }

  const { data, error } = await query;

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
