import { useSelector } from 'react-redux'

export function useAuth() {
  const { user, organization, tokens, loading, error } = useSelector((state) => state.auth)
  const isAuthenticated = Boolean(user && tokens?.access_token)
  return {
    user,
    organization,
    tokens,
    loading,
    error,
    isAuthenticated,
    isAdmin: user?.role === 'admin',
    canInvestigate: user?.role === 'admin' || user?.role === 'investigator',
  }
}
