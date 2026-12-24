import { useState, useEffect } from 'react'
import { API_BASE_URL } from './constants/api'
import LandingScreen from './features/scan/components/LandingScreen'
import ScanScreen from './features/scan/components/ScanScreen'
import ResultsScreen from './features/results/components/ResultsScreen'
import { scanEmail, startEmailVerification } from './services/apiClient'
import { useAsyncData } from './hooks/useAsyncData'

export default function App() {
  useEffect(() => {
    fetch(`${API_BASE_URL}/health`).catch(() => {})
    const token = new URLSearchParams(window.location.search).get('verification')
    if (token) {
      sessionStorage.setItem('privacyMirrorVerification', token)
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, [])
  const [phase, setPhase] = useState('landing')
  const [email, setEmail] = useState('')
  const [data, setData] = useState(null)
  const [scanError, setScanError] = useState('')
  const [scanData, setScanData] = useState(null)
  const scanRequest = useAsyncData(
    ({ signal }, value) => scanEmail(value, signal),
    { retries: 3, baseDelay: 500 }
  )

  async function handleScan(inputEmail) {
    setEmail(inputEmail)
    setData(null)
    setScanError('')
    setScanData(null)
    setPhase('scanning')
    const startedAt = Date.now()

    try {
      const result = await scanRequest.execute(inputEmail)
      if (result?.data) {
        setScanData(result.data)
        await new Promise(resolve => setTimeout(resolve, Math.max(0, 1500 - (Date.now() - startedAt))))
        setData(result.data)
        setPhase('results')
      }
    } catch (error) {
      if (error.status === 403 && error.message.includes('Verify this email')) {
        try {
          await startEmailVerification(inputEmail)
          setScanError('A verification link was sent. Open it on this device, then scan again.')
        } catch {
          setScanError('Email verification is enabled, but a delivery provider is not configured.')
        }
        setPhase('landing')
        return
      }
      setScanError(error.message || 'Scan failed. Please retry.')
      setPhase('landing')
    }
  }

  function handleReset() {
    setPhase('landing')
    setEmail('')
    setData(null)
    setScanError('')
    scanRequest.reset()
  }

  return (
    <>
      {phase === 'landing' && <LandingScreen onScan={handleScan} serverError={scanError} />}
      {phase === 'scanning' && <ScanScreen email={email} sourcesChecked={scanData?.sourcesChecked} />}
      {phase === 'results' && data && (
        <ResultsScreen email={email} data={data} onReset={handleReset} />
      )}
    </>
  )
}
