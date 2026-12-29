import { lazy, Suspense } from 'react';
import { SketchScreen } from '@/features/progression/SketchScreen';
import type { BackendHealth } from './useBackendHealth';
import { useBackendHealth } from './useBackendHealth';
import './app.css';

// The earlier screen (the workbench of two tabs) stays at ?workbench, frozen
// until the owner decides on it (docs/product/screen-promise.md). It loads
// only when asked for, so that it does not weigh on the sketch screen.
const ProgressionScreen = lazy(() =>
  import('@/features/progression/ProgressionScreen').then((m) => ({
    default: m.ProgressionScreen,
  })),
);

function wantsWorkbench(): boolean {
  return new URLSearchParams(window.location.search).has('workbench');
}

/** Words only when something is wrong or not known yet: a server that answers needs none. */
function statusText(health: BackendHealth): string {
  switch (health.state) {
    case 'checking':
      return 'サーバーを確認しています。';
    case 'connected':
      return '';
    case 'unreachable':
      return 'サーバーにつながりません。';
  }
}

/** The application shell: whether the API server answers, and the screen. */
export function App() {
  const health = useBackendHealth();
  const workbench = wantsWorkbench();

  return (
    <main>
      <header className="app-header">
        <h1>chord-rambler</h1>
        <p role="status">{statusText(health)}</p>
        {/* The way between the two screens is at the top right on both (#444). */}
        {workbench ? (
          <a className="app-switch" href="./">
            スケッチ帳に戻る
          </a>
        ) : (
          <a className="app-switch" href="?workbench">
            以前の画面を開く
          </a>
        )}
      </header>
      {workbench ? (
        <Suspense fallback={<p>以前の画面を読み込んでいます。</p>}>
          <ProgressionScreen />
        </Suspense>
      ) : (
        <SketchScreen />
      )}
    </main>
  );
}
