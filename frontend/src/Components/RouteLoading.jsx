// Shown while the next page's code downloads: the same loop as the opening screen, with a light running round it.
// It only fades in after a short pause, so fast connections never see it flash.
const LOOP = 'M120 60 C 100 28, 52 28, 52 60 C 52 92, 100 92, 120 60 C 140 28, 188 28, 188 60 C 188 92, 140 92, 120 60';

const RouteLoading = () => (
  <div className="route-loading" role="status" aria-label="Loading">
    <svg viewBox="0 0 240 120" aria-hidden="true">
      <path className="rl-track" d={LOOP} />
      <path className="rl-run rl-run--soft" pathLength="1" d={LOOP} />
      <path className="rl-run" pathLength="1" d={LOOP} />
    </svg>
  </div>
);

export default RouteLoading;
