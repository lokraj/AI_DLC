import React, { createContext, useContext, useMemo } from 'react';
import { playSuccess, playError, playWarning } from '../../utils/sounds';

const SoundContext = createContext(null);

export function SoundFeedbackProvider({ children }) {
  const sounds = useMemo(
    () => ({
      playSuccess,
      playError,
      playWarning,
    }),
    []
  );

  return (
    <SoundContext.Provider value={sounds}>
      {children}
    </SoundContext.Provider>
  );
}

export function useSounds() {
  const context = useContext(SoundContext);
  if (!context) {
    throw new Error('useSounds must be used within a SoundFeedbackProvider');
  }
  return context;
}
