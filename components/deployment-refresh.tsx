'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import useSWR from 'swr'

type DeploymentVersion = { version: string }
type SetReloadProtection = (isProtected: boolean) => void

type DeploymentRefreshProviderProps = {
  children: React.ReactNode
  currentVersion: string
}

const DeploymentRefreshProtectionContext = createContext<SetReloadProtection | null>(null)
const VERSION_CHECK_INTERVAL = 5 * 60 * 1000
const EDITABLE_FIELD_SELECTOR = 'input:not([type="hidden"]), textarea, select, [contenteditable="true"]'

async function fetchDeploymentVersion(url: string): Promise<DeploymentVersion> {
  const response = await fetch(url, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    throw new Error('Deployment version check failed')
  }

  const payload: unknown = await response.json()

  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('version' in payload) ||
    typeof payload.version !== 'string'
  ) {
    throw new Error('Invalid deployment version response')
  }

  return { version: payload.version }
}

function DeploymentVersionWatcher({
  currentVersion,
  isProtected,
}: {
  currentVersion: string
  isProtected: boolean
}) {
  const { data } = useSWR<DeploymentVersion>(
    currentVersion === 'local' ? null : '/api/deployment-version',
    fetchDeploymentVersion,
    {
      refreshInterval: VERSION_CHECK_INTERVAL,
      refreshWhenHidden: false,
      refreshWhenOffline: false,
      revalidateOnFocus: true,
      revalidateOnReconnect: true,
    },
  )
  const [isVisible, setIsVisible] = useState(true)
  const [isEditing, setIsEditing] = useState(false)

  useEffect(() => {
    const updateVisibility = () => {
      setIsVisible(document.visibilityState === 'visible')
    }

    updateVisibility()
    document.addEventListener('visibilitychange', updateVisibility)

    return () => document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  useEffect(() => {
    let updateTimeout: number | null = null

    const updateEditingState = () => {
      setIsEditing(document.activeElement instanceof HTMLElement && document.activeElement.matches(EDITABLE_FIELD_SELECTOR))
    }

    const scheduleEditingStateUpdate = () => {
      if (updateTimeout !== null) window.clearTimeout(updateTimeout)
      updateTimeout = window.setTimeout(updateEditingState, 0)
    }

    updateEditingState()
    document.addEventListener('focusin', updateEditingState)
    document.addEventListener('focusout', scheduleEditingStateUpdate, true)

    return () => {
      if (updateTimeout !== null) window.clearTimeout(updateTimeout)
      document.removeEventListener('focusin', updateEditingState)
      document.removeEventListener('focusout', scheduleEditingStateUpdate, true)
    }
  }, [])

  const hasNewVersion = Boolean(data?.version && data.version !== currentVersion)

  useEffect(() => {
    if (!hasNewVersion || isProtected || !isVisible || isEditing) return
    window.location.reload()
  }, [hasNewVersion, isEditing, isProtected, isVisible])

  return null
}

export function DeploymentRefreshProvider({
  children,
  currentVersion,
}: DeploymentRefreshProviderProps) {
  const [isProtected, setIsProtected] = useState(false)

  return (
    <DeploymentRefreshProtectionContext.Provider value={setIsProtected}>
      {children}
      <DeploymentVersionWatcher currentVersion={currentVersion} isProtected={isProtected} />
    </DeploymentRefreshProtectionContext.Provider>
  )
}

export function useDeploymentRefreshProtection(isProtected: boolean) {
  const setIsProtected = useContext(DeploymentRefreshProtectionContext)

  useEffect(() => {
    if (!setIsProtected) return

    setIsProtected(isProtected)
    return () => setIsProtected(false)
  }, [isProtected, setIsProtected])
}
