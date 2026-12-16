import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, MapPin } from 'lucide-react';
import type { EventCardDto } from '@shared/types';
import { formatEventDate, formatMoney } from '@shared/format';
import { TeamCrest } from '../brand/TeamCrest';
import { StadiumPoster, posterVariantForSlug } from '../StadiumPoster';

export function EventCard({ event, className = '' }: { event: EventCardDto; className?: string }) {
  const d = formatEventDate(event.kickoffAt);
  const soldOut = event.available === 0 || event.status !== 'on_sale';
  const availabilityPct = event.capacity > 0 ? Math.max(0, Math.min(100, Math.round((event.available / event.capacity) * 100))) : 0;
  const low = availabilityPct < 15;

  return (
    <article className={`card card-hover group flex flex-col overflow-hidden ${className}`}>
      {/* Visual header */}
      <div className="relative h-[188px] overflow-hidden bg-carbon">
        <StadiumPoster
          variant={posterVariantForSlug(event.stadium.slug)}
          accent={event.stadium.accent}
          className="absolute inset-0 h-full w-full opacity-90 transition-transform duration-[900ms] ease-out group-hover:scale-[1.06]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070b08] via-[#070b08]/25 to-black/25" />

        <div className="absolute inset-x-4 top-4 flex items-start justify-between gap-2">
          <span className="glass inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-mist">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: event.competition.color }} />
            {event.competition.name}
          </span>
          <span className="glass flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 font-mono text-[0.6rem] uppercase tracking-[0.1em] text-mist">
            <CalendarDays size={11} className="text-lime" />
            <strong className="text-xs text-lime">{d.day}</strong> {d.month} · {d.time}
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-3 flex items-end justify-center gap-4 px-4">
          <div className="flex flex-1 flex-col items-end gap-1">
            <TeamCrest shortName={event.homeTeam.shortName} primaryColor={event.homeTeam.primaryColor} secondaryColor={event.homeTeam.secondaryColor} name={event.homeTeam.name} className="h-[58px] w-[58px] drop-shadow-[0_8px_18px_rgba(0,0,0,0.55)]" />
            <span className="max-w-[130px] truncate text-right text-[0.7rem] font-bold text-mist/90">{event.homeTeam.name}</span>
          </div>
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-full border border-white/20 bg-black/50 font-display text-[0.66rem] font-bold tracking-widest text-lime backdrop-blur-md">
            VS
          </div>
          <div className="flex flex-1 flex-col items-start gap-1">
            <TeamCrest shortName={event.awayTeam.shortName} primaryColor={event.awayTeam.primaryColor} secondaryColor={event.awayTeam.secondaryColor} name={event.awayTeam.name} className="h-[58px] w-[58px] drop-shadow-[0_8px_18px_rgba(0,0,0,0.55)]" />
            <span className="max-w-[130px] truncate text-[0.7rem] font-bold text-mist/90">{event.awayTeam.name}</span>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-[1.32rem] font-bold leading-tight tracking-tight text-mist">
            {event.homeTeam.name} <span className="text-ash/60">vs</span> {event.awayTeam.name}
          </h3>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.72rem] text-ash">
          <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} className="text-ash/70" /> {d.weekday} {d.day} {d.month} · {d.time}</span>
          <span className="inline-flex items-center gap-1.5"><MapPin size={13} className="text-ash/70" /> {event.stadium.name}, {event.stadium.city}</span>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-[0.68rem]">
            <span className={`font-semibold ${soldOut ? 'text-ash' : low ? 'text-gold' : 'text-mist/85'}`}>
              {soldOut ? 'Sold out' : low ? `Almost gone · ${event.available.toLocaleString()} left` : `${event.available.toLocaleString()} seats available`}
            </span>
            <span className="font-mono text-[0.6rem] uppercase tracking-[0.1em] text-ash/70">{event.capacity.toLocaleString()} capacity</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${soldOut ? 100 : Math.max(3, availabilityPct)}%`, background: soldOut ? '#3b463f' : low ? '#ffc857' : 'linear-gradient(90deg,#8fd41f,#c8ff3d)' }}
            />
          </div>
        </div>

        <div className="mt-5 flex items-end justify-between gap-3 border-t border-white/[0.06] pt-4">
          <div>
            <p className="font-mono text-[0.55rem] uppercase tracking-[0.16em] text-ash">Tickets from</p>
            <p className="font-display text-[1.55rem] font-bold leading-none text-mist">{formatMoney(event.priceFromCents)}</p>
          </div>
          <Link
            to={`/events/${event.slug}`}
            className={`btn btn-sm ${soldOut ? 'btn-secondary' : 'btn-primary'}`}
            aria-label={`View tickets for ${event.title}`}
          >
            {soldOut ? 'Match details' : 'View Tickets'} <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
