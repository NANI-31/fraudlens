import { configureStore } from '@reduxjs/toolkit'
import { registerUnauthorizedHandler } from '@/lib/apiClient'
import analyticsReducer from '@/store/slices/analyticsSlice'
import authReducer, { clearSession } from '@/store/slices/authSlice'
import queueReducer from '@/store/slices/queueSlice'
import transactionsReducer from '@/store/slices/transactionsSlice'

export const store = configureStore({
  reducer: {
    auth: authReducer,
    transactions: transactionsReducer,
    analytics: analyticsReducer,
    queue: queueReducer,
  },
})

registerUnauthorizedHandler(() => {
  store.dispatch(clearSession())
})
