import { eventsData } from '@/data/events.ts';
import { GameEvent } from '@/types.ts';
import { describe, expect, it } from 'vitest';

/**
 * A random draw from a category hands the player whatever sits in that
 * array. An event filed under the wrong category (a canteen scene in the
 * audit pool, say) shows up at the wrong moment, and is missing from the
 * place it was written for.
 */
describe('event categories', () => {
  // Categories whose arrays hold events of another declared type on purpose.
  const MIXED: Record<string, string[]> = {
    // Ramp and marshalling scenes ride in the incident/accident/eldritch pools.
    incident: ['accident'],
    accident: ['incident'],
    syndicate: ['story_event', 'incident', 'management'],
    union: ['story_event', 'incident', 'management'],
  };

  it('files every event under the category its type names', () => {
    const misfiled: string[] = [];
    for (const [category, events] of Object.entries(eventsData)) {
      for (const event of events as GameEvent[]) {
        if (event.type === category) continue;
        if (MIXED[category]?.includes(event.type)) continue;
        misfiled.push(`${category} <- ${event.id} (${event.type})`);
      }
    }
    expect(misfiled).toEqual([]);
  });

  it('defines each event id once per category', () => {
    for (const [category, events] of Object.entries(eventsData)) {
      const ids = (events as GameEvent[]).map((e) => e.id);
      expect(
        ids.filter((id, i) => ids.indexOf(id) !== i),
        category
      ).toEqual([]);
    }
  });

  it('opens the mezzanine Suits at suspicion 90, not the federal device seizure', () => {
    // tickLogic fires audit:AUDIT_SUITS at 90. The seizure adds 30-150
    // suspicion, so drawing it there was a guaranteed death.
    const suits = (eventsData.audit as GameEvent[]).find((e) => e.id === 'AUDIT_SUITS');
    expect(suits?.title).toBe('Unscheduled Oversight');
  });

  it('keeps the payphone Suit where the payphone looks for it', () => {
    const pool = eventsData.eldritch_manifestation as GameEvent[];
    expect(pool.some((e) => e.id === 'PAYPHONE_SUIT_OBSERVATION')).toBe(true);
  });
});
