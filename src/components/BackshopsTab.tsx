import React from 'react';
import { GameState } from '../types.ts';
import ActionButton from './ActionButton.tsx';
import Reveal from './reveal/Reveal.tsx';

import { locationTriggers } from '../data/locationTriggers';
import { hasOverhaulCandidate } from '../logic/rotableIdentity.ts';
import { OVERHAUL_TARGETS } from '../state/slices/backshopSlice.ts';

const BackshopsTab: React.FC<{
  state: GameState;
  onAction: (t: string, p?: Record<string, unknown>) => void;
}> = ({ state, onAction }) => {
  React.useEffect(() => {
    if (Math.random() > 0.3) return;
    const relevantTriggers = locationTriggers.filter((t) => t.location === 'BACKSHOPS');
    const trigger = relevantTriggers.find((t) => Math.random() < t.chance);
    if (trigger) onAction('LOG_FLAVOR', { text: trigger.text });
  }, [onAction]);

  // Enabled exactly when the reducer would find a candidate: same predicate,
  // same table. These four buttons once carried their own copy of the check,
  // and it was wrong in the same way the reducer's was — agreeing with each
  // other is what let all four actions sit dead through review.
  const canOverhaul = (actionId: string) =>
    hasOverhaulCandidate(state.rotables, OVERHAUL_TARGETS[actionId].templateId);

  const hasBrokenIdg = canOverhaul('OVERHAUL_IDG');
  const hasBrokenHpValve = canOverhaul('REPAIR_HP_VALVE');
  const hasBrokenAdirs = canOverhaul('RECONFIGURE_ADIRS');
  const hasBrokenGalley = canOverhaul('REPAIR_GALLEY_UNIT');

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center border-b border-zinc-700/30 pb-2">
        <h3 className="text-xs text-zinc-400 uppercase tracking-widest">
          Backshops - Component Overhaul
        </h3>
      </div>
      <p className="text-[10px] text-zinc-500">
        The air here is cold and still, thick with the smell of hydraulic fluid and ozone. The only
        sounds are the hum of a distant transformer and the scuttling of unseen things in the walls.
        Every camera seems to follow you. Nobody works here at night.
      </p>

      {/* Special Projects Section */}
      <Reveal
        any={['DECONSTRUCT_FDR', 'XRAY_WELDS', 'CLEAN_ULD']}
        className="p-5 border-2 border-red-900/60 bg-black/40"
      >
        <h4 className="text-[10px] text-red-500 uppercase mb-4 font-bold tracking-widest border-l-2 border-red-600 pl-3">
          Special Projects & Analysis
        </h4>
        <div className="space-y-3">
          <ActionButton
            actionId="DECONSTRUCT_FDR"
            label="Deconstruct Flight Data Recorder"
            onClick={() => onAction('DECONSTRUCT_FDR')}
            description="EXTREME RISK. Pry open a recovered FDR using a Kardex Fragment as a decryption key. The data within is likely corrupted and dangerous to your mental state."
            disabled={state.resources.kardexFragments < 1}
            className="border-purple-700 text-purple-400"
          />
          <ActionButton
            actionId="XRAY_WELDS"
            label="X-Ray Weld Seams"
            onClick={() => onAction('XRAY_WELDS')}
            cost={{ label: 'FOCUS', value: 50 }}
            description="HIGH RISK. Use the industrial X-Ray machine to inspect decommissioned fuselage sections. Sometimes, you find things that shouldn't be there."
            cooldown={60000}
            className="border-amber-800 text-amber-500"
          />
          <ActionButton
            actionId="CLEAN_ULD"
            label="Clean 'Containment' ULD"
            onClick={() => onAction('CLEAN_ULD')}
            cost={{ label: 'FOCUS', value: 40 }}
            description="HIGH RISK. A ULD from a 'special' flight needs to be decontaminated. The manifest is redacted. The pay is good, but the risk is unknown."
            cooldown={90000}
          />
        </div>
      </Reveal>

      {/* Hydraulic Shop */}
      <Reveal id="OVERHAUL_IDG" className="p-5 border border-blue-900/60 bg-blue-950/10">
        <h4 className="text-[10px] text-blue-400 uppercase mb-4 font-bold tracking-widest border-l-2 border-blue-500 pl-3">
          Hydraulic Shop
        </h4>
        <ActionButton
          actionId="OVERHAUL_IDG"
          label="Overhaul IDG"
          onClick={() => onAction('OVERHAUL_IDG')}
          cost={{ label: 'FOCUS', value: 80 }}
          description="Requires a red-tagged IDG and significant resources. A complex, high-reward job."
          disabled={!hasBrokenIdg}
          cooldown={120000}
        />
      </Reveal>

      {/* Pneumatic Shop */}
      <Reveal id="REPAIR_HP_VALVE" className="p-5 border border-amber-900/60 bg-amber-950/10">
        <h4 className="text-[10px] text-amber-400 uppercase mb-4 font-bold tracking-widest border-l-2 border-amber-500 pl-3">
          Pneumatic Shop
        </h4>
        <ActionButton
          actionId="REPAIR_HP_VALVE"
          label="Repair HP Shutoff Valve"
          onClick={() => onAction('REPAIR_HP_VALVE')}
          cost={{ label: 'FOCUS', value: 60 }}
          description="Requires a red-tagged HP Shutoff Valve. Precision work."
          disabled={!hasBrokenHpValve}
          cooldown={90000}
        />
      </Reveal>

      {/* Avionics Shop */}
      <Reveal id="RECONFIGURE_ADIRS" className="p-5 border border-purple-900/60 bg-purple-950/10">
        <h4 className="text-[10px] text-purple-400 uppercase mb-4 font-bold tracking-widest border-l-2 border-purple-500 pl-3">
          Avionics Shop
        </h4>
        <ActionButton
          actionId="RECONFIGURE_ADIRS"
          label="Reconfigure ADIRS"
          onClick={() => onAction('RECONFIGURE_ADIRS')}
          cost={{ label: 'FOCUS', value: 90 }}
          description="Requires a red-tagged ADIRS. Delicate and dangerous work."
          disabled={!hasBrokenAdirs}
          cooldown={150000}
        />
      </Reveal>

      {/* Battery and Harness Shop */}
      <Reveal id="RENEW_DATABUS" className="p-5 border border-zinc-700/60 bg-zinc-950/20">
        <h4 className="text-[10px] text-zinc-400 uppercase mb-4 font-bold tracking-widest border-l-2 border-zinc-500 pl-3">
          Battery and Harness
        </h4>
        <ActionButton
          actionId="RENEW_DATABUS"
          label="Renew Burnt Databus"
          onClick={() => onAction('RENEW_DATABUS')}
          cost={{ label: 'FOCUS', value: 40 }}
          description="A tedious but necessary task. Consumes Steel Wire."
          cooldown={60000}
        />
      </Reveal>

      {/* Equipment and Furnishing */}
      <Reveal
        any={['WASH_CUSHIONS', 'REPAIR_GALLEY_UNIT']}
        className="p-5 border border-emerald-900/40 bg-black/20"
      >
        <h4 className="text-[10px] text-emerald-600 uppercase mb-4 font-bold tracking-widest border-l-2 border-emerald-700 pl-3">
          Equipment & Furnishing
        </h4>
        <div className="grid grid-cols-2 gap-4">
          <ActionButton
            actionId="WASH_CUSHIONS"
            label="Wash Seat Cushions"
            onClick={() => onAction('WASH_CUSHIONS')}
            cost={{ label: 'FOCUS', value: 10 }}
            description="Mind-numbing work. A chance to clear your head."
            cooldown={30000}
          />
          <ActionButton
            actionId="REPAIR_GALLEY_UNIT"
            label="Repair Galley Unit"
            onClick={() => onAction('REPAIR_GALLEY_UNIT')}
            cost={{ label: 'FOCUS', value: 50 }}
            description="Requires a red-tagged Galley Coffee Maker."
            disabled={!hasBrokenGalley}
            cooldown={75000}
          />
        </div>
      </Reveal>
    </div>
  );
};

export default BackshopsTab;
