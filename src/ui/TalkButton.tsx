import type { PttPhase } from './usePushToTalk';

/** The on-screen twin of the Space bar: press and hold to talk (touch screens, switch users). */
export function TalkButton({
  phase,
  onDown,
  onUp,
  label,
  disabled,
}: {
  phase: PttPhase;
  onDown: () => void;
  onUp: () => void;
  label: { idle: string; live: string };
  disabled?: boolean;
}) {
  const live = phase === 'live' || phase === 'opening';
  return (
    <button
      type="button"
      className={`talk ${phase}`}
      disabled={disabled}
      aria-pressed={live}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        onDown();
      }}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onKeyDown={(e) => e.key === ' ' && e.preventDefault()}
    >
      <span className="talk-dot" aria-hidden="true" />
      <span className="talk-label">
        {phase === 'processing' ? '…' : live ? label.live : label.idle}
      </span>
      <kbd>Space</kbd>
    </button>
  );
}
