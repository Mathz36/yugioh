/**
 * Strangler Fig facade preserving backward compatibility.
 * Implementation now lives in client/src/modules/auth/PasswordRecoveryModal.tsx.
 */
export type {
  RecoveryModalStage,
  PasswordRecoveryModalProps,
} from '../modules/auth/PasswordRecoveryModal';
export { PasswordRecoveryModal } from '../modules/auth/PasswordRecoveryModal';
