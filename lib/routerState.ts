export type InitialRouteState = {
  loading: boolean;
  session: { user: { id: string } } | null;
};

export function resolveInitialRoute(state: InitialRouteState): string | null {
  if (state.loading) {
    return null;
  }

  if (state.session) {
    return '/(tabs)';
  }

  return '/(auth)/sign-in';
}
