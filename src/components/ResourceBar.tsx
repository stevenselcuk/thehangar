import React, { memo } from 'react';
import { resourceTooltips } from '../data/tooltips.ts';
import { useValueHistory } from '../hooks/useValueHistory.ts';
import { getXpForNextLevel } from '../logic/levels';
import { GameFlags, Inventory, ResourceState } from '../types';
import { Tooltip } from './common/Tooltip';
import { Sparkline } from './Sparkline.tsx';
import AnimatedValue from './AnimatedValue.tsx';
import Reveal from './reveal/Reveal.tsx';
import { LEDGER_REVEAL_IDS as LEDGER, VITALS_REVEAL_IDS as VITALS } from '../data/unlocks.ts';

interface Props {
  resources: ResourceState;
  inventory: Inventory;
  hfStats: {
    fatigue: number;
    noiseExposure: number;
    socialStress: number;
    trainingProgress: number;
    temperature: number;
    lightingLevel: number;
    compliancePressureTimer: number;
  };
  flags: GameFlags;
}

const ResourceBarComponent: React.FC<Props> = ({
  resources,
  hfStats,
  inventory: _inventory,
  flags,
}) => {
  const formatNum = (n: number) => Math.floor(n).toString().padStart(3, '0');
  const xpForNextLevel = getXpForNextLevel(resources.level);
  const xpProgress = (resources.experience / xpForNextLevel) * 100;
  const isHighSuspicion = resources.suspicion > 70;

  const suspicionTrend = useValueHistory(resources.suspicion);
  const unionTrend = useValueHistory(resources.unionReputation || 0);
  const syndicateTrend = useValueHistory(resources.syndicateReputation || 0);
  const creditsTrend = useValueHistory(resources.credits, { epsilon: 1 });

  return (
    <div className="bg-[var(--bg)] border-b border-emerald-900 flex flex-col divide-y divide-emerald-900/10">
      {/* Vitals Row */}
      <Reveal any={VITALS}>
        <div className="px-4 py-3 flex items-center justify-between bg-[var(--bg-raised)]">
          <div className="flex space-x-12 overflow-x-auto scrollbar-hide w-full md:w-auto pb-2 md:pb-0">
            <Reveal id="ui.res.health" className="flex-shrink-0">
              {/* Health */}
              <div className="flex flex-col space-y-1 w-48 flex-shrink-0">
                <div className="flex justify-between items-center px-1">
                  <span className="text-red-500 text-[7px] font-bold uppercase tracking-widest">
                    Health
                  </span>
                  <span
                    className={`${resources.health < 20 ? 'text-red-500 animate-pulse font-black' : 'text-red-500'} text-[8px] font-mono`}
                  >
                    {Math.floor(resources.health)}%
                  </span>
                </div>
                <div className="h-1.5 bg-red-950/30 border border-red-900/50">
                  <div
                    className="h-full bg-red-600 transition-[width] duration-500 ease-out"
                    style={{ width: `${resources.health}%` }}
                  />
                </div>
              </div>
            </Reveal>
            <Reveal id="ui.res.sanity" className="flex-shrink-0">
              {/* Sanity */}
              <div className="flex flex-col space-y-1 w-48 flex-shrink-0">
                <div className="flex justify-between items-center px-1">
                  <span className="text-emerald-500 text-[7px] font-bold uppercase tracking-widest">
                    Sanity
                  </span>
                  <span
                    className={`${flags.isAfraid ? 'text-purple-400 animate-pulse' : 'text-emerald-400'} text-[8px] font-mono`}
                  >
                    {Math.floor(resources.sanity)}% {flags.isAfraid && '[ TERRIFIED ]'}
                  </span>
                </div>
                <div className="h-1.5 bg-emerald-950/30 border border-emerald-900/50">
                  <div
                    className={`h-full ${flags.isAfraid ? 'bg-purple-600' : 'bg-emerald-500'}  transition-all`}
                    style={{ width: `${resources.sanity}%` }}
                  />
                </div>
              </div>
            </Reveal>
            <Reveal id="ui.res.suspicion" className="flex-shrink-0">
              {/* Suspicion */}
              <div className="flex flex-col space-y-1 w-48 flex-shrink-0">
                <div className="flex justify-between items-center px-1">
                  <span
                    className={`text-amber-600 text-[7px] font-bold uppercase tracking-widest ${isHighSuspicion ? 'animate-pulse' : ''}`}
                  >
                    Suspicion
                  </span>
                  <span className="flex items-center gap-2">
                    <Reveal id="ui.sparklines">
                      <Sparkline {...suspicionTrend} good="down" label="Suspicion" />
                    </Reveal>
                    <span
                      className={`text-amber-500 text-[8px] font-mono ${isHighSuspicion ? 'animate-pulse font-black' : ''}`}
                    >
                      {Math.floor(resources.suspicion)}%
                    </span>
                  </span>
                </div>
                <div className="h-1.5 bg-amber-950/20 border border-amber-900/30">
                  <div
                    className={`h-full bg-amber-600 transition-all ${isHighSuspicion ? 'animate-pulse' : ''}`}
                    style={{ width: `${resources.suspicion}%` }}
                  />
                </div>
              </div>
            </Reveal>
            <Reveal id="ui.res.focus" className="flex-shrink-0">
              {/* Focus */}
              <div className="flex flex-col space-y-1 w-48 flex-shrink-0">
                <div className="flex justify-between items-center px-1">
                  <span className="text-blue-400 text-[7px] font-bold uppercase tracking-widest">
                    Focus
                  </span>
                  <span className="text-blue-400 text-[8px] font-mono">
                    {Math.floor(resources.focus)}%
                  </span>
                </div>
                <div className="h-1.5 bg-blue-950/20 border border-blue-900/30">
                  <div
                    className="h-full bg-blue-500 transition-[width] duration-500 ease-out"
                    style={{ width: `${resources.focus}%` }}
                  />
                </div>
              </div>
            </Reveal>
          </div>

          {(flags.migraineActive || hfStats.compliancePressureTimer > 0) && (
            <div className="flex space-x-6 items-center border-l border-emerald-900/30 pl-6">
              {flags.migraineActive && (
                <div className="text-[9px] uppercase font-black text-red-500 animate-pulse tracking-widest">
                  [ MIGRAINE ]
                </div>
              )}
              {hfStats.compliancePressureTimer > 0 && (
                <div className="text-[9px] uppercase font-bold text-amber-500 tracking-widest">
                  [ UNDER OBSERVATION ]
                </div>
              )}
            </div>
          )}
        </div>
      </Reveal>

      {/* XP and Materials Row */}
      <Reveal any={LEDGER}>
        <div className="relative">
          {/* XP Bar Background */}
          <Reveal id="ui.res.level">
            <div
              className="absolute top-0 left-0 h-full bg-emerald-950/20 transition-all"
              style={{ width: `${xpProgress}%` }}
            />
          </Reveal>
          <div className="px-4 py-2 flex items-center md:flex-wrap flex-nowrap overflow-x-auto scrollbar-hide gap-x-6 bg-[var(--bg)]/80 text-[9px] font-mono relative">
            <Reveal id="ui.res.level" className="flex-shrink-0">
              <Tooltip
                content={`Next Level: ${Math.floor(resources.experience)} / ${xpForNextLevel} XP`}
              >
                <div className="flex items-center space-x-2 border-r border-emerald-900/30 pr-4 flex-shrink-0">
                  <span className="text-emerald-500 font-bold uppercase text-[10px]">
                    LVL {resources.level}
                  </span>
                </div>
              </Tooltip>
            </Reveal>

            <Reveal id="ui.res.credits" className="flex-shrink-0">
              <Tooltip content={resourceTooltips.credits}>
                <div className="flex items-center space-x-2 flex-shrink-0">
                  <span className="text-emerald-600 font-bold uppercase">CR:</span>
                  <AnimatedValue
                    className="text-emerald-400"
                    value={resources.credits}
                    format={(n) => `$${formatNum(n)}`}
                  />
                  <Reveal id="ui.sparklines">
                    <Sparkline {...creditsTrend} good="up" label="Credits" />
                  </Reveal>
                </div>
              </Tooltip>
            </Reveal>

            <Reveal id="ui.res.materials" className="flex items-center gap-x-6 flex-shrink-0">
              <Tooltip content={resourceTooltips.technicalLogbookHours}>
                <div className="flex items-center space-x-2 flex-shrink-0">
                  <span className="text-emerald-600 font-bold uppercase">LOG:</span>
                  <AnimatedValue
                    className="text-blue-400"
                    value={resources.technicalLogbookHours}
                    format={(n) => `${formatNum(n)}h`}
                  />
                </div>
              </Tooltip>

              <Tooltip content={resourceTooltips.alclad}>
                <div className="flex items-center space-x-2 flex-shrink-0">
                  <span className="text-emerald-600 font-bold">AL:</span>
                  <AnimatedValue
                    className="text-emerald-500"
                    value={resources.alclad}
                    format={formatNum}
                  />
                </div>
              </Tooltip>

              <Tooltip content={resourceTooltips.rivets}>
                <div className="flex items-center space-x-2 flex-shrink-0">
                  <span className="text-emerald-600 font-bold">RIV:</span>
                  <AnimatedValue
                    className="text-emerald-500"
                    value={resources.rivets}
                    format={formatNum}
                  />
                </div>
              </Tooltip>
            </Reveal>

            {resources.crystallineResonators > 0 && (
              <Tooltip content={resourceTooltips.crystallineResonators}>
                <div className="flex items-center space-x-2 flex-shrink-0">
                  <span className="text-blue-400 font-bold">C-RES:</span>
                  <span className="text-blue-400">
                    {formatNum(resources.crystallineResonators)}
                  </span>
                </div>
              </Tooltip>
            )}

            {resources.bioFilament > 0 && (
              <Tooltip content={resourceTooltips.bioFilament}>
                <div className="flex items-center space-x-2 flex-shrink-0">
                  <span className="text-purple-400 font-bold">B-FIL:</span>
                  <span className="text-purple-400">{formatNum(resources.bioFilament)}</span>
                </div>
              </Tooltip>
            )}

            <div className="md:ml-auto flex items-center space-x-4 md:border-l border-emerald-900/20 md:pl-4 flex-shrink-0">
              {(resources.unionReputation || 0) > 0 && (
                <Tooltip content={resourceTooltips.unionReputation}>
                  <div className="flex items-center space-x-2">
                    <span className="text-[7px] text-emerald-500 uppercase">UNION:</span>
                    <span className="text-[7px] text-emerald-300 font-bold px-1 bg-emerald-900/30 border border-emerald-400/20">
                      <AnimatedValue value={resources.unionReputation} />
                    </span>
                    <Reveal id="ui.sparklines">
                      <Sparkline {...unionTrend} good="up" label="Union standing" />
                    </Reveal>
                  </div>
                </Tooltip>
              )}
              {(resources.syndicateReputation || 0) > 0 && (
                <Tooltip content={resourceTooltips.syndicateReputation}>
                  <div className="flex items-center space-x-2">
                    <span className="text-[7px] text-zinc-500 uppercase">SYNDICATE:</span>
                    <span className="text-[7px] text-zinc-200 font-bold px-1 bg-zinc-800/60 border border-zinc-400/20">
                      <AnimatedValue value={resources.syndicateReputation} />
                    </span>
                    <Reveal id="ui.sparklines">
                      <Sparkline {...syndicateTrend} good="up" label="Syndicate standing" />
                    </Reveal>
                  </div>
                </Tooltip>
              )}
              {resources.kardexFragments > 0 && (
                <Tooltip content={resourceTooltips.kardexFragments}>
                  <div className="flex items-center space-x-2">
                    <span className="text-[7px] text-purple-400 uppercase ">K-FRAGS:</span>
                    <span className="text-[7px] text-purple-300 font-bold px-1 bg-purple-900/30 border border-purple-400/20">
                      <AnimatedValue value={resources.kardexFragments} />
                    </span>
                  </div>
                </Tooltip>
              )}

              <Reveal id="ui.res.hf" className="flex items-center space-x-4">
                <Tooltip content={resourceTooltips.fatigue}>
                  <div className="flex items-center space-x-2">
                    <span className="text-emerald-600 uppercase font-bold text-[7px]">
                      Fatigue:
                    </span>
                    <span className="text-amber-600">{Math.round(hfStats.fatigue)}%</span>
                  </div>
                </Tooltip>

                <Tooltip content={resourceTooltips.noiseExposure}>
                  <div className="flex items-center space-x-2">
                    <span className="text-emerald-600 uppercase font-bold text-[7px]">Noise:</span>
                    <span className="text-amber-600">{Math.round(hfStats.noiseExposure)}%</span>
                  </div>
                </Tooltip>

                <Tooltip content={resourceTooltips.socialStress}>
                  <div className="flex items-center space-x-2">
                    <span className="text-emerald-600 uppercase font-bold text-[7px]">Stress:</span>
                    <span className="text-amber-600">{Math.round(hfStats.socialStress)}%</span>
                  </div>
                </Tooltip>

                <Tooltip content={resourceTooltips.temperature}>
                  <div className="flex items-center space-x-2 border-l border-emerald-900/20 pl-4">
                    <span className="text-emerald-600 uppercase font-bold text-[7px]">Temp:</span>
                    <span className="text-emerald-500">{hfStats.temperature.toFixed(1)}°C</span>
                  </div>
                </Tooltip>
              </Reveal>
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  );
};

// Memoized export with custom comparison function
// Only re-render when displayed values actually change
export default memo(ResourceBarComponent, (prevProps, nextProps) => {
  // Check core vitals that are always displayed
  const resourcesUnchanged =
    prevProps.resources.sanity === nextProps.resources.sanity &&
    prevProps.resources.health === nextProps.resources.health &&
    prevProps.resources.suspicion === nextProps.resources.suspicion &&
    prevProps.resources.focus === nextProps.resources.focus &&
    prevProps.resources.experience === nextProps.resources.experience &&
    prevProps.resources.level === nextProps.resources.level &&
    prevProps.resources.credits === nextProps.resources.credits &&
    prevProps.resources.alclad === nextProps.resources.alclad &&
    prevProps.resources.rivets === nextProps.resources.rivets &&
    prevProps.resources.technicalLogbookHours === nextProps.resources.technicalLogbookHours;

  // Check optional displayed resources
  const optionalResourcesUnchanged =
    prevProps.resources.kardexFragments === nextProps.resources.kardexFragments &&
    prevProps.resources.unionReputation === nextProps.resources.unionReputation &&
    prevProps.resources.syndicateReputation === nextProps.resources.syndicateReputation &&
    prevProps.resources.crystallineResonators === nextProps.resources.crystallineResonators &&
    prevProps.resources.bioFilament === nextProps.resources.bioFilament;

  // Check hfStats that are displayed
  const hfStatsUnchanged =
    prevProps.hfStats.fatigue === nextProps.hfStats.fatigue &&
    prevProps.hfStats.noiseExposure === nextProps.hfStats.noiseExposure &&
    prevProps.hfStats.socialStress === nextProps.hfStats.socialStress &&
    prevProps.hfStats.temperature === nextProps.hfStats.temperature &&
    prevProps.hfStats.compliancePressureTimer === nextProps.hfStats.compliancePressureTimer;

  // Check flags that affect display
  const flagsUnchanged =
    prevProps.flags.isAfraid === nextProps.flags.isAfraid &&
    prevProps.flags.migraineActive === nextProps.flags.migraineActive;

  // Return true to skip re-render if nothing changed
  return resourcesUnchanged && optionalResourcesUnchanged && hfStatsUnchanged && flagsUnchanged;
});
