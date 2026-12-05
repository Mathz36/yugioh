import React, { useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../supabase';
import {
  DEFAULT_SUMMONER_ICONS,
  DEFAULT_SUMMONER_ICON_ID,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  SummonerIconModel,
  UserProfileModel,
  checkNicknameAvailability,
  loadSummonerIcons,
  normalizeNickname,
  resolveSummonerIconById,
  updateUserProfile,
  validateNickname,
} from '../utils/profileService';
import { SummonerAvatar } from './SummonerAvatar';
import {
  CloseIcon,
  CheckIcon,
  AlertTriangleIcon,
  LoaderIcon,
  SaveIcon,
  CloudCheckIcon,
  UserIcon,
  ShieldIcon,
} from './icons/HudIcons';

export interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  userEmail: string;
  userNickname: string;
  summonerIconId?: string | null;
  avatarUrl?: string | null;
  isGuest?: boolean;
  isPt?: boolean;
  onProfileUpdated: (profile: UserProfileModel) => void;
}

type NickCheckState = 'idle' | 'checking' | 'available' | 'same' | 'taken' | 'invalid';

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  userId,
  userEmail,
  userNickname,
  summonerIconId,
  avatarUrl,
  isGuest = false,
  isPt = true,
  onProfileUpdated,
}) => {
  const [nicknameInput, setNicknameInput] = useState(userNickname);
  const [selectedIconId, setSelectedIconId] = useState<string>(
    summonerIconId || DEFAULT_SUMMONER_ICON_ID
  );
  const [icons, setIcons] = useState<SummonerIconModel[]>(DEFAULT_SUMMONER_ICONS);
  const [iconsSource, setIconsSource] = useState<'cloud' | 'fallback'>('fallback');
  const [isLoadingIcons, setIsLoadingIcons] = useState(false);

  const [nickState, setNickState] = useState<NickCheckState>('same');
  const [nickFeedback, setNickFeedback] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const canPersistToCloud = Boolean(!isGuest && userId && isSupabaseConfigured && supabase);

  useEffect(() => {
    if (!isOpen) return;
    setNicknameInput(userNickname);
    setSelectedIconId(summonerIconId || DEFAULT_SUMMONER_ICON_ID);
    setNickState('same');
    setNickFeedback(null);
    setSaveError(null);
    setSaveSuccess(null);

    let active = true;
    setIsLoadingIcons(true);
    loadSummonerIcons(isSupabaseConfigured ? supabase : null)
      .then((res) => {
        if (!active) return;
        setIcons(res.icons);
        setIconsSource(res.source);
      })
      .finally(() => {
        if (active) setIsLoadingIcons(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, userNickname, summonerIconId]);

  // Debounced live uniqueness check against Supabase public.profiles
  useEffect(() => {
    if (!isOpen) return;
    setSaveSuccess(null);

    const validation = validateNickname(nicknameInput);
    if (!validation.valid) {
      setNickState('invalid');
      setNickFeedback(validation.error || null);
      return;
    }

    if (
      normalizeNickname(userNickname).toLowerCase() === validation.normalized.toLowerCase()
    ) {
      setNickState('same');
      setNickFeedback(
        isPt ? 'Este já é o seu nickname atual.' : 'This is your current nickname.'
      );
      return;
    }

    if (!canPersistToCloud) {
      setNickState('idle');
      setNickFeedback(null);
      return;
    }

    setNickState('checking');
    setNickFeedback(
      isPt ? 'Verificando disponibilidade no banco...' : 'Checking database availability...'
    );

    let cancelled = false;
    const timeoutId = window.setTimeout(async () => {
      const check = await checkNicknameAvailability(
        supabase,
        validation.normalized,
        userId,
        userNickname
      );
      if (cancelled) return;

      if (check.isCurrentNickname) {
        setNickState('same');
        setNickFeedback(
          isPt ? 'Este já é o seu nickname atual.' : 'This is your current nickname.'
        );
      } else if (check.available) {
        setNickState('available');
        setNickFeedback(
          isPt
            ? 'Nickname disponível no Reino dos Duelistas!'
            : 'Nickname is available!'
        );
      } else {
        setNickState('taken');
        setNickFeedback(
          check.error ||
            (isPt
              ? 'Este nickname já está em uso por outro duelista.'
              : 'This nickname is already taken.')
        );
      }
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [isOpen, nicknameInput, userNickname, userId, canPersistToCloud, isPt]);

  const selectedIcon = useMemo(
    () => resolveSummonerIconById(selectedIconId, icons),
    [selectedIconId, icons]
  );

  const previewAvatarUrl = useMemo(() => {
    if (selectedIcon.imageUrl) return selectedIcon.imageUrl;
    if (selectedIconId === summonerIconId && avatarUrl) return avatarUrl;
    return null;
  }, [selectedIcon, selectedIconId, summonerIconId, avatarUrl]);

  if (!isOpen) return null;

  const hasChanges =
    normalizeNickname(nicknameInput) !== normalizeNickname(userNickname) ||
    selectedIconId !== (summonerIconId || DEFAULT_SUMMONER_ICON_ID);

  const isSubmitDisabled =
    !canPersistToCloud ||
    !hasChanges ||
    isSaving ||
    nickState === 'invalid' ||
    nickState === 'taken' ||
    nickState === 'checking';

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitDisabled || !userId) return;

    setSaveError(null);
    setSaveSuccess(null);
    setIsSaving(true);

    try {
      const result = await updateUserProfile(supabase, {
        userId,
        currentNickname: userNickname,
        nextNickname: nicknameInput,
        nextIconId: selectedIconId,
        availableIcons: icons,
      });

      if (!result.success || !result.profile) {
        if (result.nicknameTaken) {
          setNickState('taken');
          setNickFeedback(result.error || 'Este nickname já está em uso.');
        }
        setSaveError(result.error || 'Não foi possível atualizar o perfil.');
        return;
      }

      setNicknameInput(result.profile.nickname);
      setSelectedIconId(result.profile.summonerIconId);
      setNickState('same');
      setNickFeedback(
        isPt ? 'Perfil sincronizado no banco de dados.' : 'Profile synced to database.'
      );
      setSaveSuccess(
        isPt
          ? 'Perfil atualizado com sucesso no banco de dados!'
          : 'Profile updated successfully!'
      );
      onProfileUpdated(result.profile);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-[2%] bg-black/85 backdrop-blur-md animate-fadeIn select-none overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="relative w-[min(94%,620px)] max-h-[92dvh] overflow-y-auto overflow-x-hidden bg-[#141210]/95 border-2 border-amber-800/80 rounded-2xl p-[clamp(14px,3vh,28px)] shadow-[0_8px_35px_rgba(0,0,0,0.92)] flex flex-col backdrop-blur-md">
        {/* Glow atmosférico Dark Stone & Aged Gold */}
        <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none">
          <div className="absolute -top-24 -left-24 w-56 h-56 bg-amber-600/10 rounded-full blur-3xl" />
          <div className="absolute -bottom-24 -right-24 w-56 h-56 bg-amber-700/10 rounded-full blur-3xl" />
        </div>

        {/* Botão Fechar */}
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          aria-label={isPt ? 'Fechar perfil' : 'Close profile'}
          className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-[#1c1917] border border-amber-900/60 hover:border-amber-500 text-stone-400 hover:text-amber-300 flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95 disabled:opacity-50"
        >
          <CloseIcon className="w-4 h-4" />
        </button>

        {/* Cabeçalho estilo Perfil de Invocador */}
        <div className="relative z-10 flex items-center gap-3.5 pb-3.5 border-b border-amber-900/50 pr-8">
          <SummonerAvatar
            iconId={selectedIconId}
            imageUrl={previewAvatarUrl}
            nickname={normalizeNickname(nicknameInput) || userNickname}
            sizeClassName="w-[clamp(52px,9vh,72px)] h-[clamp(52px,9vh,72px)]"
            selected
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id="profile-modal-title"
                className="text-[clamp(1rem,2.8vh,1.4rem)] font-black font-serif tracking-wider text-amber-300 uppercase truncate"
              >
                {normalizeNickname(nicknameInput) || userNickname}
              </h2>
              {canPersistToCloud ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/60 border border-emerald-600/40 text-[9px] font-mono text-emerald-400 font-bold uppercase tracking-wider shrink-0">
                  <CloudCheckIcon className="w-3 h-3" />
                  <span>{isPt ? 'CONTA NA NUVEM' : 'CLOUD ACCOUNT'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/60 border border-amber-700/50 text-[9px] font-mono text-amber-300 font-bold uppercase tracking-wider shrink-0">
                  <UserIcon className="w-3 h-3" />
                  <span>{isGuest ? (isPt ? 'CONVIDADO' : 'GUEST') : 'OFFLINE'}</span>
                </span>
              )}
            </div>

            <p className="text-[11px] font-mono text-stone-400 truncate mt-0.5">
              {userEmail}
            </p>
            <p className="text-[10px] font-mono text-amber-200/75 uppercase tracking-wider mt-1">
              {isPt ? 'Ícone:' : 'Icon:'}{' '}
              <span className="text-amber-300 font-bold">
                {isPt ? selectedIcon.namePt : selectedIcon.name}
              </span>
            </p>
          </div>
        </div>

        {/* Aviso para Convidado / Modo Offline */}
        {!canPersistToCloud && (
          <div className="relative z-10 mt-3 px-3 py-2 rounded-xl bg-amber-950/50 border border-amber-700/60 text-amber-200 text-xs font-mono flex items-start gap-2 leading-relaxed">
            <AlertTriangleIcon className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {isGuest
                ? isPt
                  ? 'No modo Convidado não é possível alterar nickname ou salvar ícone de invocador no banco. Faça login com sua conta de duelista para personalizar seu perfil.'
                  : 'Guest mode cannot persist nickname or summoner icon changes. Sign in to customize your profile.'
                : isPt
                  ? 'Serviço Supabase offline. Conecte à nuvem para salvar alterações no perfil.'
                  : 'Supabase service offline. Connect to save profile changes.'}
            </span>
          </div>
        )}

        {saveError && (
          <div className="relative z-10 mt-3 px-3 py-2 bg-red-950/90 border border-red-700/80 rounded-lg text-red-200 text-xs font-mono flex items-center gap-2">
            <AlertTriangleIcon className="w-4 h-4 text-red-400 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {saveSuccess && (
          <div className="relative z-10 mt-3 px-3 py-2 bg-emerald-950/90 border border-emerald-700/80 rounded-lg text-emerald-200 text-xs font-mono flex items-center gap-2">
            <CheckIcon className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{saveSuccess}</span>
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="relative z-10 mt-4 space-y-4">
          {/* Seção 1: Alteração de Nickname Único */}
          <section className="p-3.5 rounded-xl bg-[#1c1917] border border-amber-900/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="profile-nickname-input"
                className="text-[11px] font-mono font-black text-amber-400 uppercase tracking-wider flex items-center gap-1.5"
              >
                <ShieldIcon className="w-3.5 h-3.5" />
                <span>{isPt ? 'Nickname Único de Duelista' : 'Unique Duelist Nickname'}</span>
              </label>
              <span className="text-[10px] font-mono text-stone-400">
                {normalizeNickname(nicknameInput).length}/{NICKNAME_MAX_LENGTH}
              </span>
            </div>

            <input
              id="profile-nickname-input"
              type="text"
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              minLength={NICKNAME_MIN_LENGTH}
              maxLength={NICKNAME_MAX_LENGTH}
              disabled={!canPersistToCloud || isSaving}
              placeholder={isPt ? 'Digite seu novo nickname' : 'Enter your new nickname'}
              className="w-full bg-[#141210] border border-amber-900/70 rounded-lg px-3 py-2 text-xs sm:text-sm text-stone-100 placeholder-stone-600 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/50 transition-all font-mono disabled:opacity-50"
            />

            {nickFeedback && (
              <div
                className={`text-[11px] font-mono flex items-center gap-1.5 ${
                  nickState === 'available'
                    ? 'text-emerald-400'
                    : nickState === 'taken' || nickState === 'invalid'
                      ? 'text-red-400'
                      : nickState === 'checking'
                        ? 'text-amber-300'
                        : 'text-stone-400'
                }`}
              >
                {nickState === 'checking' && <LoaderIcon className="w-3.5 h-3.5 animate-spin shrink-0" />}
                {nickState === 'available' && <CheckIcon className="w-3.5 h-3.5 shrink-0" />}
                {(nickState === 'taken' || nickState === 'invalid') && (
                  <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{nickFeedback}</span>
              </div>
            )}
          </section>

          {/* Seção 2: Seletor de Ícones de Invocador (estilo LoL) */}
          <section className="p-3.5 rounded-xl bg-[#1c1917] border border-amber-900/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-[11px] font-mono font-black text-amber-400 uppercase tracking-wider">
                  {isPt ? 'Ícones de Invocador' : 'Summoner Icons'}
                </h3>
                <p className="text-[10px] font-mono text-stone-400 mt-0.5">
                  {isPt
                    ? 'Escolha o emblema exibido no Menu e na Arena de Duelo.'
                    : 'Choose the emblem displayed in the Menu and Duel Arena.'}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-black/50 border border-amber-900/60 text-[9px] font-mono text-amber-300/90 uppercase tracking-wider">
                {iconsSource === 'cloud'
                  ? `${icons.length} ${isPt ? 'NO BANCO' : 'IN DB'}`
                  : `${icons.length} ${isPt ? 'CLÁSSICOS' : 'CLASSIC'}`}
              </span>
            </div>

            {isLoadingIcons ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs font-mono text-amber-300">
                <LoaderIcon className="w-4 h-4 animate-spin" />
                <span>{isPt ? 'Carregando ícones do banco...' : 'Loading summoner icons...'}</span>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-[220px] overflow-y-auto pr-1 py-1">
                {icons.map((icon) => {
                  const isSelected = icon.id === selectedIconId;
                  const iconLabel = isPt ? icon.namePt : icon.name;
                  return (
                    <button
                      key={icon.id}
                      type="button"
                      onClick={() => setSelectedIconId(icon.id)}
                      disabled={!canPersistToCloud || isSaving}
                      title={`${iconLabel} — ${icon.description}`}
                      aria-pressed={isSelected}
                      className={`group relative flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all cursor-pointer disabled:cursor-not-allowed ${
                        isSelected
                          ? 'bg-amber-950/50 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.3)]'
                          : 'bg-[#141210] border-stone-800 hover:border-amber-700/70'
                      }`}
                    >
                      <div className="relative">
                        <SummonerAvatar
                          iconId={icon.id}
                          imageUrl={icon.imageUrl}
                          nickname={iconLabel}
                          sizeClassName="w-12 h-12 sm:w-14 sm:h-14"
                          selected={isSelected}
                        />
                        {isSelected && (
                          <span className="absolute -top-1 -right-1 z-20 w-4 h-4 rounded-full bg-amber-400 text-stone-950 flex items-center justify-center shadow">
                            <CheckIcon className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[9px] font-mono leading-tight text-center line-clamp-1 w-full ${
                          isSelected ? 'text-amber-300 font-bold' : 'text-stone-400 group-hover:text-stone-200'
                        }`}
                      >
                        {iconLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Descrição do ícone selecionado */}
            <div className="px-3 py-2 rounded-lg bg-[#141210] border border-amber-900/40 flex items-center justify-between gap-2 text-[10.5px] font-mono">
              <div className="min-w-0">
                <span className="text-amber-300 font-bold">
                  {isPt ? selectedIcon.namePt : selectedIcon.name}
                </span>
                {selectedIcon.description && (
                  <p className="text-stone-400 text-[10px] truncate mt-0.5">
                    {selectedIcon.description}
                  </p>
                )}
              </div>
              <span className="px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-800/60 text-[9px] text-amber-300 uppercase shrink-0">
                {selectedIcon.category}
              </span>
            </div>
          </section>

          {/* Rodapé: Ações */}
          <div className="pt-3 border-t border-amber-900/50 flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-lg bg-[#1c1917] hover:bg-[#292524] border border-stone-700 hover:border-amber-700/70 text-stone-300 hover:text-amber-200 font-mono font-bold text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
            >
              {isPt ? 'FECHAR' : 'CLOSE'}
            </button>

            <button
              type="submit"
              disabled={isSubmitDisabled}
              className="px-5 py-2 bg-gradient-to-b from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black font-mono text-xs uppercase tracking-wider rounded-lg shadow-lg border border-amber-300 transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {isSaving ? (
                <>
                  <LoaderIcon className="w-4 h-4 animate-spin text-stone-950" />
                  <span>{isPt ? 'SALVANDO...' : 'SAVING...'}</span>
                </>
              ) : (
                <>
                  <SaveIcon className="w-4 h-4 text-stone-950" />
                  <span>{isPt ? 'SALVAR PERFIL' : 'SAVE PROFILE'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
