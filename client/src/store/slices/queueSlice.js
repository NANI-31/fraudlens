import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { apiClient } from '@/lib/apiClient'

export const fetchQueue = createAsyncThunk(
  'queue/list',
  async (params = {}, { rejectWithValue }) => {
    try {
      const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
      )
      const res = await apiClient.get('/queue', { params: cleanParams })
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to load investigation queue.')
    }
  },
)

export const fetchAlertDetail = createAsyncThunk(
  'queue/detail',
  async (alertId, { rejectWithValue }) => {
    try {
      const res = await apiClient.get(`/queue/${alertId}`)
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to load alert detail.')
    }
  },
)

export const claimAlert = createAsyncThunk(
  'queue/claim',
  async (alertId, { rejectWithValue }) => {
    try {
      const res = await apiClient.patch(`/queue/${alertId}/claim`)
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to claim alert.')
    }
  },
)

export const resolveAlert = createAsyncThunk(
  'queue/resolve',
  async ({ alertId, outcome, reason_code, notes }, { rejectWithValue }) => {
    try {
      const res = await apiClient.post(`/queue/${alertId}/resolve`, {
        outcome,
        reason_code,
        notes,
      })
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to resolve alert.')
    }
  },
)

export const generateCaseBrief = createAsyncThunk(
  'queue/brief',
  async (alertId, { rejectWithValue }) => {
    try {
      const res = await apiClient.post(`/queue/${alertId}/brief`)
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to generate case brief.')
    }
  },
)

export const fetchFeedbackSummary = createAsyncThunk(
  'queue/feedbackSummary',
  async (_, { rejectWithValue }) => {
    try {
      const res = await apiClient.get('/analytics/feedback')
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to load feedback metrics.')
    }
  },
)

const queueSlice = createSlice({
  name: 'queue',
  initialState: {
    items: [],
    total: 0,
    skip: 0,
    limit: 25,
    loading: false,
    error: null,
    selectedDetail: null,
    detailLoading: false,
    actionLoading: false,
    briefLoading: false,
    briefResult: null,
    feedbackSummary: null,
  },
  reducers: {
    clearSelectedAlert(state) {
      state.selectedDetail = null
      state.briefResult = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchQueue.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchQueue.fulfilled, (state, action) => {
        state.loading = false
        state.items = action.payload.items
        state.total = action.payload.total
        state.skip = action.payload.skip
        state.limit = action.payload.limit
      })
      .addCase(fetchQueue.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload
      })
      .addCase(fetchAlertDetail.pending, (state) => {
        state.detailLoading = true
        state.briefResult = null
      })
      .addCase(fetchAlertDetail.fulfilled, (state, action) => {
        state.detailLoading = false
        state.selectedDetail = action.payload
      })
      .addCase(fetchAlertDetail.rejected, (state, action) => {
        state.detailLoading = false
        state.error = action.payload
      })
      .addCase(claimAlert.pending, (state) => {
        state.actionLoading = true
      })
      .addCase(claimAlert.fulfilled, (state, action) => {
        state.actionLoading = false
        if (state.selectedDetail?.alert?.id === action.payload.id) {
          state.selectedDetail.alert = action.payload
        }
        state.items = state.items.map((item) =>
          item.id === action.payload.id ? action.payload : item,
        )
      })
      .addCase(claimAlert.rejected, (state, action) => {
        state.actionLoading = false
        state.error = action.payload
      })
      .addCase(resolveAlert.pending, (state) => {
        state.actionLoading = true
      })
      .addCase(resolveAlert.fulfilled, (state, action) => {
        state.actionLoading = false
        const updatedAlert = action.payload.alert
        if (state.selectedDetail?.alert?.id === updatedAlert.id) {
          state.selectedDetail.alert = updatedAlert
          state.selectedDetail.investigation = action.payload.investigation
        }
        state.items = state.items.map((item) =>
          item.id === updatedAlert.id ? updatedAlert : item,
        )
      })
      .addCase(resolveAlert.rejected, (state, action) => {
        state.actionLoading = false
        state.error = action.payload
      })
      .addCase(generateCaseBrief.pending, (state) => {
        state.briefLoading = true
      })
      .addCase(generateCaseBrief.fulfilled, (state, action) => {
        state.briefLoading = false
        state.briefResult = action.payload
      })
      .addCase(generateCaseBrief.rejected, (state, action) => {
        state.briefLoading = false
        state.error = action.payload
      })
      .addCase(fetchFeedbackSummary.fulfilled, (state, action) => {
        state.feedbackSummary = action.payload
      })
  },
})

export const { clearSelectedAlert } = queueSlice.actions
export default queueSlice.reducer
