import React from 'react';
import { GameState, PetMood } from '../types';
import { fillPetText, PET_MOOD_LABELS, PET_MOOD_LINES, PET_SPOT_LINES } from '../data/petLife';
import { getFavouriteSpot, getPetMood, isInFavouriteSpot } from '../state/slices/petSlice';
import ActionButton from './ActionButton';
import Reveal from './reveal/Reveal';

const MOOD_COLOURS: Record<PetMood, string> = {
  content: 'text-emerald-400 border-emerald-700',
  curious: 'text-sky-300 border-sky-700',
  aloof: 'text-zinc-300 border-zinc-600',
  agitated: 'text-red-400 border-red-700',
};

/** Stable per mood and per hour, so the line does not flicker every tick. */
const moodLine = (mood: PetMood, name: string, seed: number): string => {
  const lines = PET_MOOD_LINES[mood];
  return fillPetText(lines[Math.abs(seed) % lines.length], name);
};

interface PetInteractionProps {
  state: GameState;
  onAction: (type: string, payload?: Record<string, unknown>) => void;
}

const PetInteraction: React.FC<PetInteractionProps> = ({ state, onAction }) => {
  const { pet, resources, inventory } = state;

  const hasTuna = (resources.canned_tuna || 0) > 0;
  // Check for laser pointer in inventory (it's a tool, so it's a boolean in inventory)

  const hasLaser = inventory.laser_pointer;
  const mood = getPetMood(pet);
  const inSpot = isInFavouriteSpot(pet);
  const favouriteSpot = getFavouriteSpot(pet);
  const hourSeed = Math.floor((state.time?.totalPlayTime || 0) / (60 * 60 * 1000));

  // Determine border color based on trust
  const borderColor =
    pet.trust > 80 ? 'border-emerald-600' : pet.trust > 40 ? 'border-amber-600' : 'border-red-800';
  const bgColor =
    pet.trust > 80 ? 'bg-emerald-950/10' : pet.trust > 40 ? 'bg-amber-950/10' : 'bg-red-950/10';

  return (
    <Reveal
      any={['PET_CAT', 'FEED_CAT', 'PLAY_WITH_CAT']}
      className={`p-4 border-2 ${borderColor} ${bgColor} mb-6 relative  transition-all`}
    >
      {/* Header */}
      <div className="flex justify-between items-center mb-3">
        <h4
          className={`text-xs uppercase tracking-[0.2em] font-bold flex items-center gap-2 ${pet.trust > 40 ? 'text-amber-500' : 'text-red-500'}`}
        >
          {pet.name}
          <div className="flex items-center ml-2 space-x-1 opacity-70">
            <div className="h-1.5 w-16 bg-black/50 border border-current rounded-sm overflow-hidden">
              <div
                className={`h-full ${pet.trust > 80 ? 'bg-emerald-500' : pet.trust > 40 ? 'bg-amber-500' : 'bg-red-500'}`}
                style={{ width: `${pet.trust}%` }}
              />
            </div>
            <span className="text-[9px] font-mono">{pet.trust.toFixed(0)}%</span>
          </div>
        </h4>
        <div className="flex flex-col items-end">
          <span
            className={`text-[9px] font-mono uppercase tracking-tight ${pet.flags.isSleeping ? 'text-zinc-500' : 'text-emerald-400 animate-pulse'}`}
          >
            STATUS: {pet.flags.isSleeping ? 'SLEEPING' : 'ACTIVE'}
          </span>
          {!pet.flags.isSleeping && (
            <span
              className={`mt-0.5 text-[9px] font-mono uppercase tracking-tight border px-1 ${MOOD_COLOURS[mood]}`}
              title="Mood"
            >
              MOOD: {PET_MOOD_LABELS[mood]}
            </span>
          )}
          {pet.hunger > 50 && (
            <span className="text-[8px] text-red-400 font-bold animate-pulse">HUNGRY</span>
          )}
        </div>
      </div>

      {/* Status Description */}
      <div className="text-[10px] text-zinc-400 mb-4 border-l-2 border-zinc-700 pl-3 py-1 bg-black/20">
        "
        {pet.flags.isSleeping
          ? `${pet.name} is curled up on a pile of rags, twitching slightly.`
          : pet.flags.foundGift
            ? `${pet.name} is sitting very straight, holding something small in his mouth. He is waiting for you.`
            : pet.flags.isStaringAtNothing
              ? `${pet.name} is staring intensely at an empty corner of the room. The air feels colder there.`
              : moodLine(mood, pet.name, hourSeed)}
        "
        {inSpot && (
          <span
            className="block mt-1 text-[9px] text-amber-400/90 uppercase tracking-wide"
            data-testid="pet-favourite-spot"
          >
            ★ {PET_SPOT_LINES[favouriteSpot]} Interactions here go further.
          </span>
        )}
      </div>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-3 mt-2">
        <ActionButton
          actionId="PET_CAT"
          label="Pet"
          onClick={() => onAction('PET_CAT')}
          disabled={pet.flags.isSleeping}
          cooldown={pet.cooldowns.pet}
          description="Restore Sanity. Build Trust."
          className="border-amber-700 hover:bg-amber-900/20 text-amber-500"
        />

        {hasTuna ? (
          <ActionButton
            actionId="FEED_CAT"
            label={`Feed Tuna (${resources.canned_tuna})`}
            onClick={() => onAction('FEED_CAT', { itemId: 'canned_tuna' })}
            disabled={pet.flags.isSleeping || pet.hunger < 20}
            description="Greatly increases Trust."
            cost={{ label: 'HUNGER', value: pet.hunger }}
            className="border-emerald-700 hover:bg-emerald-900/20 text-emerald-500"
          />
        ) : (
          <Reveal id="FEED_CAT">
            <div className="opacity-40 text-[9px] uppercase text-center border border-dashed border-zinc-700 p-2 flex flex-col items-center justify-center h-full bg-black/20 text-zinc-500">
              <span>No Food Available</span>
              <span className="text-[8px] mt-1">(Buy at Canteen)</span>
            </div>
          </Reveal>
        )}

        {hasLaser && (
          <ActionButton
            actionId="PLAY_WITH_CAT"
            label="Laser Pointer"
            onClick={() => onAction('PLAY_WITH_CAT', { itemId: 'laser_pointer' })}
            disabled={pet.flags.isSleeping}
            description="Play. +Focus."
            className="border-red-700 hover:bg-red-900/20 text-red-500"
          />
        )}
      </div>
    </Reveal>
  );
};

export default PetInteraction;
