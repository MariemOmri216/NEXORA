// Shared API and domain types used by both the server and the React client.

import type { StadiumLayoutConfig } from './layout.js';

export type Role = 'user' | 'admin';
export type TierKey = 'lower' | 'premium' | 'upper';
export type SeatCategory = 'standard' | 'premium' | 'vip';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired';
export type EventStatus = 'on_sale' | 'sold_out' | 'completed' | 'cancelled';
export type PaymentProvider = 'demo' | 'stripe';
export type PaymentStatus = 'pending' | 'demo_paid' | 'paid' | 'failed' | 'refunded';

export type SeatState = 0 | 1 | 2; // 0 = available, 1 = reserved/sold, 2 = blocked

/** Compact seat record: [id, sectionIndex, row, number, x, y, z, rotationY, state, priceCents] */
export type SeatTuple = [
  id: number,
  sectionIndex: number,
  row: string,
  seatNumber: number,
  x: number,
  y: number,
  z: number,
  rot: number,
  state: SeatState,
  priceCents: number,
];

export interface UserDto {
  id: number;
  name: string;
  email: string;
  role: Role;
  phone: string | null;
  createdAt: string;
}

export interface TeamDto {
  id: number;
  name: string;
  shortName: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
}

export interface CompetitionDto {
  id: number;
  name: string;
  shortName: string;
  country: string;
  color: string;
}

export interface StadiumDto {
  id: number;
  slug: string;
  name: string;
  city: string;
  country: string;
  capacity: number;
  description: string;
  image: string;
  accent: string;
  eventCount?: number;
  nextEvent?: EventCardDto | null;
}

export interface EventCardDto {
  id: number;
  slug: string;
  title: string;
  sport: string;
  status: EventStatus;
  kickoffAt: string;
  featured: boolean;
  priceFactor: number;
  priceFromCents: number;
  priceToCents: number;
  capacity: number;
  sold: number;
  available: number;
  competition: CompetitionDto;
  homeTeam: TeamDto;
  awayTeam: TeamDto;
  stadium: StadiumDto;
}

export interface EventDetailDto extends EventCardDto {
  description: string;
  sections: SectionSummaryDto[];
}

export interface SectionSummaryDto {
  id: number;
  code: string;
  tier: TierKey;
  category: SeatCategory;
  basePriceCents: number;
  priceCents: number;
  total: number;
  available: number;
  center: [number, number, number];
  focus: [number, number, number];
}

export interface StadiumLayoutDto {
  event: EventCardDto;
  stadium: StadiumDto;
  layoutConfig: StadiumLayoutConfig;
  sections: SectionSummaryDto[];
  seats: SeatTuple[];
  webgl: true;
}

export interface BookingSeatDto {
  id: number;
  seatId: number;
  sectionCode: string;
  sectionCategory: SeatCategory;
  tier: TierKey;
  row: string;
  number: number;
  priceCents: number;
}

export interface TicketDto {
  id: number;
  ticketCode: string;
  bookingId: number;
  eventId: number;
  seatId: number;
  sectionCode: string;
  sectionCategory: SeatCategory;
  tier: TierKey;
  row: string;
  number: number;
  eventTitle: string;
  eventSlug: string;
  kickoffAt: string;
  stadiumName: string;
  stadiumCity: string;
  homeTeam: TeamDto;
  awayTeam: TeamDto;
  competitionName: string;
  qrDataUrl?: string;
  createdAt: string;
}

export interface BookingDto {
  id: number;
  reference: string;
  eventId: number;
  status: BookingStatus;
  totalCents: number;
  currency: string;
  expiresAt: string;
  createdAt: string;
  event?: EventCardDto;
  seats: BookingSeatDto[];
  payment?: {
    id: number;
    provider: PaymentProvider;
    status: PaymentStatus;
    amountCents: number;
  } | null;
  tickets?: TicketDto[];
}

export interface ApiError {
  error: string;
  fields?: Record<string, string>;
}
