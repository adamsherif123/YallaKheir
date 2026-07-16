import { resolveInitialRoute } from './routerState';

describe('resolveInitialRoute', () => {
  it('returns null while auth is still loading', () => {
    expect(resolveInitialRoute({ loading: true, session: null })).toBeNull();
  });

  it('redirects signed-in users to the tabs group', () => {
    expect(resolveInitialRoute({ loading: false, session: { user: { id: 'user-1' } } })).toBe('/(tabs)');
  });

  it('redirects signed-out users to the sign-in route', () => {
    expect(resolveInitialRoute({ loading: false, session: null })).toBe('/(auth)/sign-in');
  });
});
