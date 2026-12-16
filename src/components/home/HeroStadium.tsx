import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { StadiumLayoutDto } from '@shared/types';
import { api } from '../../lib/api';
import { supportsWebGL } from '../../lib/webgl';
import { SceneErrorBoundary } from '../SceneErrorBoundary';
import { StadiumPoster } from '../StadiumPoster';
import { heroGoal } from '../../stadium/camera';

const StadiumCanvas = lazy(() => import('../../stadium/StadiumCanvas'));

const EMPTY_SELECTION = new Set<number>();

function HeroFallback({ variant }: { variant: 'arena' | 'lumen' | 'prisma' }) {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <StadiumPoster variant={variant} className="h-full w-full scale-105" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_45%,transparent_10%,rgba(3,5,4,0.55)_70%,#030504_100%)]" />
    </div>
  );
}

/** Live, auto-orbiting 3D stadium used as the homepage hero background. */
export function HeroStadium({ eventId }: { eventId: number | null | undefined }) {
  const [layout, setLayout] = useState<StadiumLayoutDto | null>(null);
  const [failed, setFailed] = useState(false);
  const webgl = useMemo(() => supportsWebGL(), []);
  const goal = useMemo(() => heroGoal(), []);

  useEffect(() => {
    if (!eventId || !webgl) return;
    let cancelled = false;
    setLayout(null);
    setFailed(false);
    api<StadiumLayoutDto>(`/events/${eventId}/layout`)
      .then((res) => { if (!cancelled) setLayout(res); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [eventId, webgl]);

  if (!webgl || failed || !layout) {
    return <HeroFallback variant="arena" />;
  }

  return (
    <SceneErrorBoundary resetKey={String(eventId)} fallback={<HeroFallback variant="arena" />}>
      <Suspense fallback={<HeroFallback variant="arena" />}>
        <StadiumCanvas
          layout={layout}
          cameraGoal={goal}
          interactive={false}
          autoRotate
          autoRotateSpeed={0.36}
          selectedSeatIds={EMPTY_SELECTION}
          focusedSection={null}
          hoveredSeatId={null}
        />
      </Suspense>
    </SceneErrorBoundary>
  );
}
