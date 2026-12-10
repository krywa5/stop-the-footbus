import { act, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppHeader } from '@/components/layout/AppHeader';
import { RoundActiveBoard } from '@/components/game/RoundActiveBoard';
import { useActiveRoundHudStore } from '@/store/useActiveRoundHudStore';

function renderWithRouter(showBoard: boolean) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const startedAt = new Date().toISOString();

  const rootRoute = createRootRoute({
    component: () => (
      <div>
        <AppHeader />
        <Outlet />
      </div>
    ),
  });

  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () =>
      showBoard ? (
        <RoundActiveBoard
          mode="single"
          roundNumber={1}
          totalRounds={5}
          letter="L"
          activeCategories={['player', 'club', 'stadium']}
          roundStartedAt={startedAt}
          roundDurationSeconds={60}
          onStopFootbus={vi.fn()}
          onTimeExpired={vi.fn()}
        />
      ) : (
        <div>Lobby</div>
      ),
  });

  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe('Mobile Sticky Header Active-Round HUD', () => {
  afterEach(() => {
    useActiveRoundHudStore.getState().clearRoundHud();
  });

  it('shows drawn letter and remaining countdown seconds in sticky header while round is active and hides them on unmount', async () => {
    const view = renderWithRouter(true);

    const hud = await screen.findByTestId('mobile-header-round-hud');
    expect(hud).toBeInTheDocument();
    expect(hud).toHaveTextContent('L');
    expect(hud).toHaveTextContent(/60s|59s/);

    // Simulate urgent state (e.g. 7s left)
    act(() => {
      useActiveRoundHudStore.getState().setRoundHud({
        letter: 'L',
        remainingSeconds: 7,
        isUrgent: true,
      });
    });

    expect(screen.getByTestId('mobile-header-round-hud')).toHaveTextContent(
      '7s',
    );

    // Unmounting active board clears the header HUD
    view.unmount();
    expect(useActiveRoundHudStore.getState().isActive).toBe(false);
    expect(useActiveRoundHudStore.getState().letter).toBeNull();
  });

  it('does not render round HUD in header when no round is active', async () => {
    renderWithRouter(false);
    expect(await screen.findByText('Lobby')).toBeInTheDocument();
    expect(
      screen.queryByTestId('mobile-header-round-hud'),
    ).not.toBeInTheDocument();
  });
});
