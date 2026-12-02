import type { CampaignResult } from './campaignResults.ts';
import { campaignsFromEvents, type Audience } from './campaigns.ts';
import { quietRegulars } from './customerInsights.ts';
import {
  crmSummary, DEFAULT_SEGMENT_RULES, favouritesFromEvents, segmentsOf, statsOf, visitsFromEvents,
  type Customer, type CustomerSource, type Segment, type SegmentRules,
} from './customers.ts';
import type { SyncEvent } from './sync.ts';
import type { Cents } from './types.ts';

/**
 * The customer list for the owner's ChatGPT (owner, 2026-12-02: "put full CRM data there too").
 * Unlike the rest of the owner's digest, this names people: name, mobile, what they spent and like,
 * so he can ask "who are my VIPs?" or "who stopped coming?". It is the owner's decision; the cloud
 * keeps it sealed (cloud/src/mcp.ts) and only his signed-in ChatGPT reads it.
 *
 * Built on the shop PC from its own customer list (server/crm/), only while the CRM module is on and
 * ChatGPT is connected; everything else is folded from the event log, like the Customers screen.
 */

/** What the shop server hands the digest: its list, who has the app, and each campaign's result. */
export interface CrmInput {
  customers: Customer[];
  withApp: string[];
  results: Record<string, CampaignResult>;
}

export interface DigestCustomer {
  name: string | null;
  /** +947XXXXXXXX */
  phone: string;
  segment: Segment;
  orders: number;
  spentCents: Cents;
  firstVisitAt: number | null;
  lastVisitAt: number | null;
  /** Their three most-bought dishes, "Name (size)". */
  favourites: { item: string; qty: number }[];
  hasApp: boolean;
  /** Asked for no messages: never suggest messaging them. */
  optedOut: boolean;
  source: CustomerSource;
  addedAt: number;
}

export interface DigestCampaign {
  sentAt: number;
  audience: Audience;
  kind: 'campaign' | 'auto';
  title: string;
  body: string;
  delivered: number;
  /** Null for the automatic message, and for campaigns sent before results were kept. */
  result: CampaignResult | null;
}

export interface DigestCustomers {
  rules: SegmentRules;
  total: number;
  newThisMonth: number;
  active: number;
  inactive: number;
  repeatRate: number | null;
  bySegment: Record<Segment, number>;
  withApp: number;
  optedOut: number;
  /** Most spent first. */
  customers: DigestCustomer[];
  /** Customers left out of `customers` to keep the digest under the cloud's size limit (the least spent). */
  leftOut: number;
  /** Regulars staying away much longer than their own rhythm (customerInsights.ts), worth most first. */
  quietRegulars: { name: string | null; phone: string; visits: number; spentCents: Cents; usualDays: number; awayDays: number }[];
  /** Newest first. */
  campaigns: DigestCampaign[];
}

/** About 250 characters each: 3000 keeps a whole digest well inside the cloud's 1 MB. */
export const MAX_DIGEST_CUSTOMERS = 3000;
const MAX_CAMPAIGNS = 20;

export const buildCustomerDigest = (input: CrmInput, events: readonly SyncEvent[], now: number, max = MAX_DIGEST_CUSTOMERS): DigestCustomers => {
  const rules = DEFAULT_SEGMENT_RULES;
  const visits = visitsFromEvents(events);
  const segments = segmentsOf(input.customers, visits, rules, now);
  const summary = crmSummary(input.customers, visits, rules, now, 0);
  const favourites = favouritesFromEvents(events);
  const app = new Set(input.withApp);
  const byId = new Map(input.customers.map((c) => [c.id, c]));

  const all = input.customers.map((c): DigestCustomer => {
    const s = statsOf(c.id, visits.get(c.id) ?? []);
    return {
      name: c.name,
      phone: c.phone,
      segment: segments.get(c.id)!,
      orders: s?.orders ?? 0,
      spentCents: s?.spent ?? 0,
      firstVisitAt: s?.firstVisitAt ?? null,
      lastVisitAt: s?.lastVisitAt ?? null,
      favourites: favourites.get(c.id) ?? [],
      hasApp: app.has(c.id),
      optedOut: c.optedOut,
      source: c.source,
      addedAt: c.createdAt,
    };
  }).sort((a, b) => b.spentCents - a.spentCents || b.orders - a.orders || (b.lastVisitAt ?? 0) - (a.lastVisitAt ?? 0));

  return {
    rules,
    total: summary.total,
    newThisMonth: summary.newThisMonth,
    active: summary.active,
    inactive: summary.inactive,
    repeatRate: summary.repeatRate,
    bySegment: summary.bySegment,
    withApp: input.customers.filter((c) => app.has(c.id)).length,
    optedOut: input.customers.filter((c) => c.optedOut).length,
    customers: all.slice(0, max),
    leftOut: Math.max(0, all.length - max),
    // Only customers still on the list: someone erased stays erased.
    quietRegulars: quietRegulars(events, now).flatMap((q) => {
      const c = byId.get(q.customerId);
      return c ? [{ name: c.name, phone: c.phone, visits: q.visits, spentCents: q.spent, usualDays: q.usualDays, awayDays: q.awayDays }] : [];
    }),
    campaigns: campaignsFromEvents(events).slice(0, MAX_CAMPAIGNS).map((c) => ({
      sentAt: c.at, audience: c.audience, kind: c.kind, title: c.title, body: c.body, delivered: c.delivered, result: input.results[c.id] ?? null,
    })),
  };
};
