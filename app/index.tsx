import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/AuthProvider';
import { resolveInitialRoute } from '@/lib/routerState';

export default function IndexRoute() {
  const { session, loading } = useAuth();
  const target = resolveInitialRoute({ loading, session });

  if (target === null) {
    return null;
  }

  return <Redirect href={target} />;
}
