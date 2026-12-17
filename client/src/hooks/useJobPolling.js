import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { apiClient } from '@/lib/apiClient'
import { setActiveJob } from '@/store/slices/transactionsSlice'

export function useJobPolling(activeJob, onCompleted) {
  const dispatch = useDispatch()

  useEffect(() => {
    if (!activeJob?.id) return undefined
    if (activeJob.status === 'completed' || activeJob.status === 'failed') {
      return undefined
    }

    let cancelled = false
    const timer = window.setInterval(async () => {
      try {
        const res = await apiClient.get(`/jobs/${activeJob.id}`)
        if (cancelled) return
        dispatch(setActiveJob(res.data))
        if (res.data.status === 'completed' || res.data.status === 'failed') {
          window.clearInterval(timer)
          if (res.data.status === 'completed' && onCompleted) {
            onCompleted(res.data)
          }
        }
      } catch {
        // Keep polling transiently until network settles
      }
    }, 1500)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activeJob?.id, activeJob?.status, dispatch, onCompleted])
}
