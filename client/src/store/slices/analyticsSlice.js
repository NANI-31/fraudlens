import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { apiClient } from '@/lib/apiClient'
import { setOrgPolicyThresholds } from '@/store/slices/authSlice'

export const fetchOverviewAnalytics = createAsyncThunk(
  'analytics/overview',
  async (_, { rejectWithValue }) => {
    try {
      const res = await apiClient.get('/analytics/overview')
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to load dashboard KPIs.')
    }
  },
)

export const fetchClustersAnalytics = createAsyncThunk(
  'analytics/clusters',
  async (_, { rejectWithValue }) => {
    try {
      const res = await apiClient.get('/analytics/clusters')
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to load segments & anomalies.')
    }
  },
)

export const fetchDriftAnalytics = createAsyncThunk(
  'analytics/drift',
  async (_, { rejectWithValue }) => {
    try {
      const res = await apiClient.get('/analytics/drift')
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to load PSI drift report.')
    }
  },
)

export const fetchModelsOverview = createAsyncThunk(
  'analytics/models',
  async (_, { rejectWithValue }) => {
    try {
      const res = await apiClient.get('/models')
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to load model telemetry.')
    }
  },
)

export const simulateCostThresholds = createAsyncThunk(
  'analytics/simulateThresholds',
  async (payload, { rejectWithValue }) => {
    try {
      const res = await apiClient.post('/models/threshold-simulate', payload)
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Cost policy simulation failed.')
    }
  },
)

export const saveOrgCostPolicy = createAsyncThunk(
  'analytics/savePolicy',
  async (payload, { dispatch, rejectWithValue }) => {
    try {
      const res = await apiClient.patch('/models/policy', payload)
      dispatch(
        setOrgPolicyThresholds({
          review_threshold: res.data.cost_policy.review_threshold,
          block_threshold: res.data.cost_policy.block_threshold,
        }),
      )
      return res.data.cost_policy
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to save organization policy.')
    }
  },
)

const analyticsSlice = createSlice({
  name: 'analytics',
  initialState: {
    overview: null,
    overviewLoading: false,
    overviewError: null,
    clustersData: null,
    clustersLoading: false,
    driftData: null,
    driftLoading: false,
    modelsData: null,
    modelsLoading: false,
    simulation: null,
    simulating: false,
    savingPolicy: false,
    policyMessage: null,
    error: null,
  },
  reducers: {
    clearPolicyMessage(state) {
      state.policyMessage = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchOverviewAnalytics.pending, (state) => {
        state.overviewLoading = true
        state.overviewError = null
      })
      .addCase(fetchOverviewAnalytics.fulfilled, (state, action) => {
        state.overviewLoading = false
        state.overview = action.payload
      })
      .addCase(fetchOverviewAnalytics.rejected, (state, action) => {
        state.overviewLoading = false
        state.overviewError = action.payload
      })
      .addCase(fetchClustersAnalytics.pending, (state) => {
        state.clustersLoading = true
        state.error = null
      })
      .addCase(fetchClustersAnalytics.fulfilled, (state, action) => {
        state.clustersLoading = false
        state.clustersData = action.payload
      })
      .addCase(fetchClustersAnalytics.rejected, (state, action) => {
        state.clustersLoading = false
        state.error = action.payload
      })
      .addCase(fetchDriftAnalytics.pending, (state) => {
        state.driftLoading = true
      })
      .addCase(fetchDriftAnalytics.fulfilled, (state, action) => {
        state.driftLoading = false
        state.driftData = action.payload
      })
      .addCase(fetchDriftAnalytics.rejected, (state, action) => {
        state.driftLoading = false
        state.error = action.payload
      })
      .addCase(fetchModelsOverview.pending, (state) => {
        state.modelsLoading = true
        state.error = null
      })
      .addCase(fetchModelsOverview.fulfilled, (state, action) => {
        state.modelsLoading = false
        state.modelsData = action.payload
      })
      .addCase(fetchModelsOverview.rejected, (state, action) => {
        state.modelsLoading = false
        state.error = action.payload
      })
      .addCase(simulateCostThresholds.pending, (state) => {
        state.simulating = true
      })
      .addCase(simulateCostThresholds.fulfilled, (state, action) => {
        state.simulating = false
        state.simulation = action.payload
      })
      .addCase(simulateCostThresholds.rejected, (state, action) => {
        state.simulating = false
        state.error = action.payload
      })
      .addCase(saveOrgCostPolicy.pending, (state) => {
        state.savingPolicy = true
        state.policyMessage = null
      })
      .addCase(saveOrgCostPolicy.fulfilled, (state, action) => {
        state.savingPolicy = false
        if (state.modelsData) {
          state.modelsData.active_cost_policy = action.payload
        }
        state.policyMessage = `Active policy saved (Review ≥ ${action.payload.review_threshold}, Block ≥ ${action.payload.block_threshold}).`
      })
      .addCase(saveOrgCostPolicy.rejected, (state, action) => {
        state.savingPolicy = false
        state.error = action.payload
      })
  },
})

export const { clearPolicyMessage } = analyticsSlice.actions
export default analyticsSlice.reducer
