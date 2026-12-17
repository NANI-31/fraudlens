import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import {
  apiClient,
  readStoredSession,
  setAuthToken,
  writeStoredSession,
} from '@/lib/apiClient'

const initialSession = readStoredSession()
if (initialSession?.tokens?.access_token) {
  setAuthToken(initialSession.tokens.access_token)
}

export const loginUser = createAsyncThunk('auth/login', async (payload, { rejectWithValue }) => {
  try {
    const res = await apiClient.post('/auth/login', payload)
    writeStoredSession(res.data)
    setAuthToken(res.data?.tokens?.access_token)
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.detail || 'Login failed. Check your credentials.')
  }
})

export const registerOrg = createAsyncThunk(
  'auth/register',
  async (payload, { rejectWithValue }) => {
    try {
      const res = await apiClient.post('/auth/register', payload)
      writeStoredSession(res.data)
      setAuthToken(res.data?.tokens?.access_token)
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Organization registration failed.')
    }
  },
)

export const fetchMe = createAsyncThunk('auth/me', async (_, { rejectWithValue }) => {
  try {
    const res = await apiClient.get('/auth/me')
    return res.data
  } catch (err) {
    return rejectWithValue(err.response?.data?.detail || 'Session verification failed.')
  }
})

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try {
    await apiClient.post('/auth/logout')
  } catch {
    // Clear local session even if token already expired
  }
  writeStoredSession(null)
  setAuthToken(null)
})

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: initialSession?.user || null,
    organization: initialSession?.organization || null,
    tokens: initialSession?.tokens || null,
    loading: false,
    error: null,
  },
  reducers: {
    clearSession(state) {
      state.user = null
      state.organization = null
      state.tokens = null
      state.error = null
      writeStoredSession(null)
      setAuthToken(null)
    },
    clearAuthError(state) {
      state.error = null
    },
    setOrgPolicyThresholds(state, action) {
      if (state.organization) {
        state.organization.review_threshold = action.payload.review_threshold
        state.organization.block_threshold = action.payload.block_threshold
        const stored = readStoredSession()
        if (stored) {
          writeStoredSession({
            ...stored,
            organization: state.organization,
          })
        }
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false
        state.user = action.payload.user
        state.organization = action.payload.organization
        state.tokens = action.payload.tokens
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload
      })
      .addCase(registerOrg.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(registerOrg.fulfilled, (state, action) => {
        state.loading = false
        state.user = action.payload.user
        state.organization = action.payload.organization
        state.tokens = action.payload.tokens
      })
      .addCase(registerOrg.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload
      })
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.user = action.payload.user
        state.organization = action.payload.organization
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null
        state.organization = null
        state.tokens = null
        state.error = null
      })
  },
})

export const { clearSession, clearAuthError, setOrgPolicyThresholds } = authSlice.actions
export default authSlice.reducer
