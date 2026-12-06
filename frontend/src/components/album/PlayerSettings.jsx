import { PLAYBACK_RATES } from './usePlayer';
import { cx } from './utils';

function Choice({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        'h-7 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors',
        active ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20'
      )}
    >
      {children}
    </button>
  );
}

/** Quality and speed choices for videos we play ourselves. */
export default function PlayerSettings({ player }) {
  const { qualities, rate, actions } = player;
  const levels = [...qualities.levels].sort((a, b) => b.height - a.height);
  const activeHeight = qualities.levels[qualities.active]?.height;

  return (
    <div
      data-control
      className="absolute right-[max(0.5rem,env(safe-area-inset-right))] bottom-[max(3.25rem,calc(2.75rem+env(safe-area-inset-bottom)))] z-30 w-[min(360px,calc(100%-16px))] max-h-[calc(100%-60px)] overflow-y-auto touch-pan-y rounded-xl bg-black/90 p-2.5 flex flex-col gap-2 text-white backdrop-blur"
      role="dialog"
      aria-label="Video settings"
    >
      {levels.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">Quality</p>
          <div className="flex flex-wrap gap-1">
            <Choice active={qualities.selected === -1} onClick={() => actions.setQuality(-1)}>
              Auto{qualities.selected === -1 && activeHeight ? ` (${activeHeight}p)` : ''}
            </Choice>
            {levels.map(({ index, height }) => (
              <Choice key={index} active={qualities.selected === index} onClick={() => actions.setQuality(index)}>
                {height}p
              </Choice>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60 mb-1">Speed</p>
        <div className="flex flex-wrap gap-1">
          {PLAYBACK_RATES.map((value) => (
            <Choice key={value} active={rate === value} onClick={() => actions.setRate(value)}>
              {value === 1 ? 'Normal' : `${value}x`}
            </Choice>
          ))}
        </div>
      </div>
    </div>
  );
}
