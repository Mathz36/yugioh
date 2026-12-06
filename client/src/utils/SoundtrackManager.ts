/**
 * Strangler Fig facade preserving backward compatibility.
 * Implementation now lives in client/src/shared/audio/SoundtrackManager.ts.
 */
export type { MatchMusicTrack } from '../shared/audio/SoundtrackManager';
export { SoundtrackManager, soundtrackManager } from '../shared/audio/SoundtrackManager';
