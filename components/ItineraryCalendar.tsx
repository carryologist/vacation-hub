"use client";

import { useState, useEffect, useRef } from 'react';
import { localDateKey, tripClock, formatTripTime } from '@/lib/trip-time';

interface ItineraryEvent {
  id: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  location?: string;
  url?: string;
  category: string;
  color: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

interface ItineraryCalendarProps {
  events: ItineraryEvent[];
  timezone: string;
  startDate: Date;
  endDate: Date;
  onTimeSlotClick: (date: string, time: string) => void;
  onEventClick: (event: ItineraryEvent) => void;
}

export default function ItineraryCalendar({
  events,
  timezone,
  startDate,
  endDate,
  onTimeSlotClick,
  onEventClick
}: ItineraryCalendarProps) {
  const [viewMode, setViewMode] = useState<'week' | 'day'>('day');
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    // If today is one of the trip days, start there
    const today = new Date(tripClock(new Date(), timezone).date + 'T00:00:00');
    today.setHours(0, 0, 0, 0);
    const s = new Date(startDate); s.setHours(0, 0, 0, 0);
    const e = new Date(endDate); e.setHours(0, 0, 0, 0);
    return today >= s && today <= e ? today : startDate;
  });
  const timeGridRef = useRef<HTMLDivElement>(null);
  const activePillRef = useRef<HTMLButtonElement>(null);

  // Default to day view on mobile, week on desktop
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)');
    setViewMode(mql.matches ? 'week' : 'day');
    const handler = (e: MediaQueryListEvent) => setViewMode(e.matches ? 'week' : 'day');
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  // Auto-scroll: time grid to current hour, day pill into view
  useEffect(() => {
    // Scroll the active day pill into view (mobile)
    if (activePillRef.current) {
      activePillRef.current.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    // Scroll the time grid so the current hour is visible
    const now = new Date();
    const isToday = localDateKey(selectedDate) === tripClock(now, timezone).date;
    if (isToday && timeGridRef.current) {
      const currentHour = tripClock(now, timezone).hour;
      const firstSlotHour = 6; // grid starts at 6 AM
      const slotIndex = Math.max(0, currentHour - firstSlotHour);
      // Each slot row is 64px (h-16). Scroll so the current hour is near the top.
      const scrollTarget = slotIndex * 64;
      timeGridRef.current.scrollTo({ top: scrollTarget, behavior: 'smooth' });
    }
  }, [selectedDate, timezone]);

  // Generate array of dates for the trip
  const generateDates = () => {
    const dates = [];
    const current = new Date(startDate);
    
    while (current <= endDate) {
      dates.push(new Date(current));
      current.setDate(current.getDate() + 1);
    }
    
    return dates;
  };

  // Generate time slots (6 AM to 11 PM)
  const generateTimeSlots = () => {
    const slots = [];
    for (let hour = 6; hour <= 23; hour++) {
      const time12 = hour > 12 ? `${hour - 12}:00 PM` : hour === 12 ? '12:00 PM' : `${hour}:00 AM`;
      const time24 = `${hour.toString().padStart(2, '0')}:00`;
      slots.push({ display: time12, value: time24, hour });
    }
    return slots;
  };

  // Get events that start in a specific time slot
  const getEventsStartingInSlot = (date: Date, timeSlot: string) => {
    const dateStr = localDateKey(date);
    return events.filter(event => {
      const eventStart = new Date(event.startTime);
      const eventDateStr = tripClock(eventStart, timezone).date;
      
      if (eventDateStr !== dateStr) return false;
      
      const eventHour = tripClock(eventStart, timezone).hour;
      const slotHour = parseInt(timeSlot.split(':')[0]);
      
      return eventHour === slotHour;
    });
  };

  // Match the 64px hourly grid rows.
  const calculateEventHeight = (event: ItineraryEvent) => {
    const start = new Date(event.startTime);
    const end = new Date(event.endTime);
    const durationHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
    return Math.max(durationHours * 64, 30);
  };

  // Calculate event position within the hour
  const calculateEventPosition = (event: ItineraryEvent) => {
    const start = new Date(event.startTime);
    const minutes = tripClock(start, timezone).minute;
    return (minutes / 60) * 64;
  };

  // Format time for event display
  const formatEventTime = (startTime: string, endTime: string) => {
    const start = new Date(startTime);
    const end = new Date(endTime);
    const fmt = (d: Date) => formatTripTime(d, timezone);
    return `${fmt(start)} – ${fmt(end)}`;
  };

  // Format date for display
  const formatDate = (date: Date) => {
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  };

  // Format date for API
  const formatDateForAPI = (date: Date) => {
    return localDateKey(date);
  };

  const dates = generateDates();
  const timeSlots = generateTimeSlots();
  const displayDates = viewMode === 'week' ? dates : [selectedDate];

  // Get all events for a given date, sorted by start time
  const getEventsForDate = (date: Date) => {
    const dateStr = localDateKey(date);
    return events
      .filter(event => {
        const eventDate = tripClock(event.startTime, timezone).date;
        return eventDate === dateStr;
      })
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  };

  // Navigate to prev/next day
  const goToPrevDay = () => {
    const prevDay = new Date(selectedDate);
    prevDay.setDate(prevDay.getDate() - 1);
    if (prevDay >= startDate) setSelectedDate(prevDay);
  };
  const goToNextDay = () => {
    const nextDay = new Date(selectedDate);
    nextDay.setDate(nextDay.getDate() + 1);
    if (nextDay <= endDate) setSelectedDate(nextDay);
  };

  // ─── Mobile List View (day mode on small screens) ───
  const renderMobileListView = () => {
    const dayEvents = getEventsForDate(selectedDate);

    return (
      <div>
        {/* Day pill selector */}
        <div className="flex gap-1.5 overflow-x-auto pb-3 mb-4 -mx-1 px-1 scrollbar-hide">
          {dates.map((date, i) => {
            const isActive = date.toDateString() === selectedDate.toDateString();
            const count = getEventsForDate(date).length;
            return (
              <button
                key={i}
                ref={isActive ? activePillRef : undefined}
                onClick={() => setSelectedDate(date)}
                className="flex-shrink-0 flex flex-col items-center px-3 py-2 rounded-xl text-center transition-all min-w-[56px]"
                style={{
                  background: isActive ? 'var(--brand)' : 'var(--bg-elevated)',
                  color: isActive ? 'white' : 'var(--text-secondary)',
                  border: isActive ? 'none' : '1px solid var(--border-subtle)',
                }}
              >
                <span className="text-[10px] uppercase font-semibold tracking-wide">
                  {date.toLocaleDateString('en-US', { weekday: 'short' })}
                </span>
                <span className="text-lg font-bold leading-tight">{date.getDate()}</span>
                {count > 0 && (
                  <span
                    className="text-[9px] font-medium mt-0.5 rounded-full px-1.5"
                    style={{
                      background: isActive ? 'rgba(255,255,255,0.25)' : 'var(--brand-light)',
                      color: isActive ? 'white' : 'var(--brand)',
                    }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Events list */}
        {dayEvents.length === 0 ? (
          <div
            className="text-center py-12 rounded-xl"
            style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
          >
            <p className="text-lg mb-1">No events</p>
            <p className="text-sm">Tap a time slot below to add one</p>
          </div>
        ) : (
          <div className="space-y-2">
            {dayEvents.map(event => (
              <button
                key={event.id}
                className="w-full text-left rounded-xl p-3.5 flex gap-3 items-start transition-all active:scale-[0.98]"
                style={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
                onClick={() => onEventClick(event)}
              >
                {/* Color bar */}
                <div
                  className="w-1 self-stretch rounded-full flex-shrink-0"
                  style={{ backgroundColor: event.color }}
                />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-[15px] leading-tight" style={{ color: 'var(--text-primary)' }}>
                    {event.title}
                  </div>
                  <div className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
                    {formatEventTime(event.startTime, event.endTime)}
                  </div>
                  {event.location && (
                    <div className="text-xs mt-1 truncate" style={{ color: 'var(--text-muted)' }}>
                      📍 {event.location}
                    </div>
                  )}
                </div>
                {/* Series color dot */}
                <div
                  className="w-3 h-3 rounded-full flex-shrink-0 mt-1"
                  style={{ backgroundColor: event.color }}
                />
              </button>
            ))}
          </div>
        )}

        {/* Quick-add button */}
        <button
          className="w-full mt-3 py-3 rounded-xl text-sm font-medium transition-all"
          style={{
            background: 'var(--bg-elevated)',
            border: '1px dashed var(--border)',
            color: 'var(--text-muted)',
          }}
          onClick={() => onTimeSlotClick(formatDateForAPI(selectedDate), '12:00')}
        >
          + Add Event
        </button>
      </div>
    );
  };

  // ─── Desktop Grid View (week mode) ───
  const renderDesktopGridView = () => (
    <div className="overflow-x-auto">
      <div style={{ minWidth: `${80 + displayDates.length * 160}px` }}>
        {/* Date Headers */}
        <div
          className="grid grid-cols-[80px_1fr] gap-0"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div
            className="p-3 font-display text-sm font-medium"
            style={{ color: 'var(--text-muted)' }}
          >
            Time
          </div>
          <div className="grid gap-0" style={{ gridTemplateColumns: `repeat(${displayDates.length}, minmax(0, 1fr))` }}>
            {displayDates.map((date, index) => (
              <div
                key={index}
                data-calendar-header={localDateKey(date)}
                className="p-3 text-center font-medium cursor-pointer transition-colors"
                style={{ borderLeft: '1px solid var(--border)' }}
                onClick={() => {
                  setSelectedDate(date);
                  setViewMode('day');
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-elevated)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <div className="text-sm" style={{ color: 'var(--text-primary)' }}>{formatDate(date)}</div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  {getEventsForDate(date).length} events
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Time Slots */}
        <div ref={timeGridRef} className="relative max-h-[70vh] overflow-y-auto">
          {timeSlots.map((timeSlot, timeIndex) => (
            <div
              key={timeIndex}
              className="grid grid-cols-[80px_1fr] gap-0"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}
            >
              {/* Time Label */}
              <div
                className="p-3 text-sm font-display font-medium"
                style={{
                  color: 'var(--text-muted)',
                  borderRight: '1px solid var(--border)'
                }}
              >
                {timeSlot.display}
              </div>
              
              {/* Date Columns */}
              <div className="grid gap-0" style={{ gridTemplateColumns: `repeat(${displayDates.length}, minmax(0, 1fr))` }}>
                {displayDates.map((date, dateIndex) => {
                  const slotEvents = getEventsStartingInSlot(date, timeSlot.value);
                  
                  return (
                    <div
                      key={dateIndex}
                      data-calendar-date={localDateKey(date)}
                      className="relative h-16 transition-colors cursor-pointer group"
                      style={{ borderLeft: '1px solid var(--border-subtle)' }}
                      onClick={() => onTimeSlotClick(formatDateForAPI(date), timeSlot.value)}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--brand-light)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      {/* Add Event Hint */}
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <span
                          className="text-xs font-medium"
                          style={{ color: 'var(--brand)' }}
                        >
                          + Add Event
                        </span>
                      </div>
                      
                      {/* Events */}
                      {slotEvents.map((event, eventIndex) => {
                        const height = calculateEventHeight(event);
                        const position = calculateEventPosition(event);
                        
                        return (
                          <div
                            key={event.id}
                            className="absolute left-1 right-1 rounded px-2 py-1 text-xs font-medium cursor-pointer hover:shadow-md transition-all z-10"
                            style={{
                              backgroundColor: event.color,
                              color: 'white',
                              height: `${height}px`,
                              top: `${position}px`,
                              marginLeft: `${eventIndex * 4}px`
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              onEventClick(event);
                            }}
                            title={`${event.title}${event.location ? ` - ${event.location}` : ''}`}
                          >
                            <div className="truncate font-semibold">{event.title}</div>
                            {event.location && (
                              <div className="truncate opacity-90 text-xs">{event.location}</div>
                            )}
                            <div className="text-xs opacity-75">
                              {formatTripTime(event.startTime, timezone)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="card-travel p-4 md:p-6">
      {/* Calendar Header */}
      <div className="flex items-center justify-between mb-4 md:mb-6 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-xl md:text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>
            {viewMode === 'week' ? 'Week View' : formatDate(selectedDate)}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {/* Day nav arrows (day view only) */}
          {viewMode === 'day' && (
            <>
              <button
                onClick={goToPrevDay}
                disabled={selectedDate <= startDate}
                className="btn btn-sm btn-outline"
              >
                ←
              </button>
              <button
                onClick={goToNextDay}
                disabled={selectedDate >= endDate}
                className="btn btn-sm btn-outline"
              >
                →
              </button>
            </>
          )}
          {/* View toggle — hidden on small screens since we force day view */}
          <div className="hidden md:flex items-center gap-2">
            <button
              onClick={() => setViewMode('week')}
              className={`btn btn-sm ${viewMode === 'week' ? 'btn-primary' : 'btn-outline'}`}
            >
              Week
            </button>
            <button
              onClick={() => setViewMode('day')}
              className={`btn btn-sm ${viewMode === 'day' ? 'btn-primary' : 'btn-outline'}`}
            >
              Day
            </button>
          </div>
        </div>
      </div>

      <p className="text-sm mb-3" style={{ color: 'var(--text-muted)' }}>All times in {timezone.replaceAll('_', ' ')}.</p>
      {/* Render the appropriate view */}
      {viewMode === 'day' ? renderMobileListView() : renderDesktopGridView()}

      {/* Legend */}
      <div className="mt-6 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 md:gap-4 text-xs md:text-sm" style={{ color: 'var(--text-secondary)' }}>
            <span>📌 Tap to add an event</span>
            <span>✏️ Tap events to edit</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span style={{ color: 'var(--text-secondary)' }}>Total Events:</span>
            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{events.length}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
