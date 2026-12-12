import type { Terminology } from "@shared/industry.ts";

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  industry: Terminology["industry"];
  timezone: string;
  terminology: Terminology;
};

export type Me = {
  name: string;
  email: string;
  loginId: string;
  role: "super_admin" | "manager" | "receptionist";
  tenantId: string | null;
  simulated: boolean;
  kind: string;
  aiMode: "live" | "demo";
  model: string;
};

export type Appointment = {
  id: string;
  reference: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceId: string;
  serviceName: string;
  priceCents: number;
  resourceId: string;
  resourceName: string;
  staffName: string | null;
  status: string;
  source: string;
  sourceLabel: string;
  startsAt: string;
  endsAt: string;
  notes: string;
  createdBy: string;
};

export type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  customerType: string;
  status: string;
  tags: string[];
  notes: string;
  registeredAt: string;
  bookingCount: number;
  lastInteraction: string | null;
};

export type Conversation = {
  id: string;
  subject: string;
  channel: string;
  status: string;
  summary: string;
  intent: string;
  aiPaused: boolean;
  unread: number;
  lastMessageAt: string;
  lastMessage: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  assigneeName: string | null;
};

export type InboxMessage = {
  id: string;
  role: string;
  body: string;
  channel: string;
  origin: string;
  toolName: string | null;
  toolPayload: { args?: Record<string, unknown>; ok?: boolean; result?: unknown; error?: string | null } | null;
  createdAt: string;
};

export type Overview = {
  timezone: string;
  cards: {
    customers: number;
    todayBookings: number;
    upcomingBookings: number;
    aiConversations: number;
    pendingHandovers: number;
    estimatedRevenueCents: number;
    currency: string;
  };
  bookingsOverTime: { date: string; count: number }[];
  enquiriesOverTime: { date: string; count: number }[];
  handling: { ai: number; human: number; waiting: number; resolved: number };
  sources: { source: string; label: string; count: number }[];
  resolutionRate: number;
  schedule: { id: string; reference: string; customerName: string; serviceName: string; resourceName: string; status: string; startsAt: string }[];
  recentConversations: { id: string; subject: string; status: string; channel: string; customerName: string; lastMessageAt: string }[];
  recentBookings: { id: string; reference: string; customerName: string; serviceName: string; resourceName: string; status: string; startsAt: string }[];
  activity: { id: string; text: string; at: string }[];
  pendingActions: { id: string; text: string; href: string }[];
};
