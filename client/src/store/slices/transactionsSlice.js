import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { apiClient } from '@/lib/apiClient'

export const fetchTransactions = createAsyncThunk(
  'transactions/list',
  async (params = {}, { rejectWithValue }) => {
    try {
      const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
      )
      const res = await apiClient.get('/transactions', { params: cleanParams })
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to load transactions.')
    }
  },
)

export const scoreSingleTransaction = createAsyncThunk(
  'transactions/score',
  async (payload, { rejectWithValue }) => {
    try {
      const res = await apiClient.post('/transactions/score', payload)
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'Failed to score transaction.')
    }
  },
)

export const uploadTransactionsCsv = createAsyncThunk(
  'transactions/uploadCsv',
  async (file, { rejectWithValue }) => {
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await apiClient.post('/transactions/upload-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data
    } catch (err) {
      return rejectWithValue(err.response?.data?.detail || 'CSV batch upload failed.')
    }
  },
)

const transactionsSlice = createSlice({
  name: 'transactions',
  initialState: {
    items: [],
    total: 0,
    skip: 0,
    limit: 50,
    loading: false,
    error: null,
    selectedTransaction: null,
    scoringLoading: false,
    scoringError: null,
    lastScoredResult: null,
    uploadingCsv: false,
    uploadError: null,
    activeJob: null,
  },
  reducers: {
    setSelectedTransaction(state, action) {
      state.selectedTransaction = action.payload
    },
    setActiveJob(state, action) {
      state.activeJob = action.payload
    },
    clearScoringState(state) {
      state.scoringError = null
      state.lastScoredResult = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTransactions.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchTransactions.fulfilled, (state, action) => {
        state.loading = false
        state.items = action.payload.items
        state.total = action.payload.total
        state.skip = action.payload.skip
        state.limit = action.payload.limit
      })
      .addCase(fetchTransactions.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload
      })
      .addCase(scoreSingleTransaction.pending, (state) => {
        state.scoringLoading = true
        state.scoringError = null
      })
      .addCase(scoreSingleTransaction.fulfilled, (state, action) => {
        state.scoringLoading = false
        state.lastScoredResult = action.payload
      })
      .addCase(scoreSingleTransaction.rejected, (state, action) => {
        state.scoringLoading = false
        state.scoringError = action.payload
      })
      .addCase(uploadTransactionsCsv.pending, (state) => {
        state.uploadingCsv = true
        state.uploadError = null
      })
      .addCase(uploadTransactionsCsv.fulfilled, (state, action) => {
        state.uploadingCsv = false
        state.activeJob = action.payload
      })
      .addCase(uploadTransactionsCsv.rejected, (state, action) => {
        state.uploadingCsv = false
        state.uploadError = action.payload
      })
  },
})

export const { setSelectedTransaction, setActiveJob, clearScoringState } =
  transactionsSlice.actions
export default transactionsSlice.reducer
