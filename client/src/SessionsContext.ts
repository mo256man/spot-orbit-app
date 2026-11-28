import { createContext, useContext } from 'react'
import type { Session } from './Session'

type SessionsState = {
  sessions: readonly Session[]
  isLoadingSessions: boolean
  sessionsError: string
}

export const SessionsContext = createContext<SessionsState | undefined>(undefined)

export function useSessions(): SessionsState {
  const state = useContext(SessionsContext)
  if (state === undefined) {
    throw new Error('useSessions must be used inside SessionsContext.Provider.')
  }
  return state
}
