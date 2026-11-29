import { useState } from 'react';
import { Check, Coins, Flame, Lock, Sparkles, X } from 'lucide-react';
import type { PetShopCategory, ZardPetState } from '../types/advisor.ts';
import { getTodayIsoDate } from '../utils/finance.ts';
import {
  DAILY_CHECK_IN_POINTS,
  STREAK_MILESTONE_BONUS,
  STREAK_MILESTONE_DAYS,
  ZARD_SHOP_ITEMS,
  getDaysUntilStreakBonus,
  getEffectiveCheckInStreak,
  getZardPetMood,
  hasCheckedInToday,
  type DailyCheckInResult,
} from '../utils/pet.ts';
import { ShopItemPreview, ZardPetAvatar } from './ZardPetAvatar.tsx';
import { ZardLogo } from './ZardLogo.tsx';

interface ZardPetModalProps {
  isOpen: boolean;
  petState: ZardPetState;
  onClose: () => void;
  onDailyCheckIn: () => DailyCheckInResult;
  onBuyItem: (itemId: string) => { ok: boolean; error?: string };
  onToggleEquipItem: (itemId: string) => void;
  onTogglePlacement: (target: 'chatBubble' | 'brandLogo') => void;
}

export function ZardPetModal({
  isOpen,
  petState,
  onClose,
  onDailyCheckIn,
  onBuyItem,
  onToggleEquipItem,
  onTogglePlacement,
}: ZardPetModalProps) {
  const [shopFilter, setShopFilter] = useState<'all' | PetShopCategory>('all');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const todayIso = getTodayIsoDate();
  const checkedIn = hasCheckedInToday(petState, todayIso);
  const effectiveStreak = getEffectiveCheckInStreak(petState, todayIso);
  const mood = getZardPetMood(petState, todayIso);
  const daysToBonus = getDaysUntilStreakBonus(petState, todayIso);

  const willTriggerMilestoneToday =
    !checkedIn &&
    effectiveStreak > 0 &&
    (effectiveStreak + 1) % STREAK_MILESTONE_DAYS === 0;
  const checkInPreviewPoints = willTriggerMilestoneToday
    ? DAILY_CHECK_IN_POINTS + STREAK_MILESTONE_BONUS
    : DAILY_CHECK_IN_POINTS;

  const filteredItems =
    shopFilter === 'all'
      ? ZARD_SHOP_ITEMS
      : ZARD_SHOP_ITEMS.filter((item) => item.category === shopFilter);

  const handleCheckInClick = () => {
    const res = onDailyCheckIn();
    if (res.alreadyCheckedIn) {
      setFeedback({
        type: 'error',
        text: 'You already checked in today. Come back tomorrow!',
      });
      return;
    }
    setFeedback({
      type: 'success',
      text:
        res.bonusPoints > 0
          ? `+${res.awardedPoints} pts earned (includes +${res.bonusPoints} 7-day streak bonus)!`
          : `+${res.awardedPoints} pts earned! ${res.state.checkInStreak}-day streak active.`,
    });
  };

  const handleBuyClick = (itemId: string, itemName: string) => {
    const result = onBuyItem(itemId);
    if (!result.ok) {
      setFeedback({
        type: 'error',
        text: result.error ?? `Could not unlock ${itemName}.`,
      });
      return;
    }
    setFeedback({
      type: 'success',
      text: `Unlocked and equipped ${itemName}!`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zard-pet-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-[#1f302b] dark:bg-[#111a18]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-[#1f302b]">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-teal-700 dark:text-emerald-400" />
            <h2
              id="zard-pet-modal-title"
              className="font-display text-base font-bold text-slate-900 dark:text-slate-50"
            >
              Zard Pet Profile &amp; Shop
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Zard pet profile"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1a2925] dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Pet Showcase & Daily Check-In */}
          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#243833] dark:bg-[#0d1412]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <ZardPetAvatar
                  backdropId={petState.equippedBackdropId}
                  accessoryId={petState.equippedAccessoryId}
                  className="h-24 w-24 shrink-0"
                />
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                      Zard
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        mood.tone === 'emerald'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : mood.tone === 'amber'
                            ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'border-slate-200 bg-white text-slate-700 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-300'
                      }`}
                    >
                      {mood.label}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {mood.message}
                  </p>
                </div>
              </div>

              {/* Points, Streak & Daily Check-In Action */}
              <div className="flex flex-col gap-2.5 sm:ml-auto sm:items-end shrink-0">
                <div className="flex items-center gap-2">
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-[#243833] dark:bg-[#111a18]">
                    <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Points
                    </span>
                    <span
                      data-testid="zard-pet-points"
                      className="inline-flex items-center gap-1 font-mono text-sm font-bold text-slate-900 dark:text-slate-50 tabular-nums"
                    >
                      <Coins className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      {petState.zardPoints} pts
                    </span>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-[#243833] dark:bg-[#111a18]">
                    <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Streak
                    </span>
                    <span
                      data-testid="zard-pet-streak"
                      className="inline-flex items-center gap-1 font-mono text-sm font-bold text-slate-900 dark:text-slate-50 tabular-nums"
                    >
                      <Flame className="h-3.5 w-3.5 text-teal-700 dark:text-emerald-400" />
                      {effectiveStreak} {effectiveStreak === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={checkedIn}
                  onClick={handleCheckInClick}
                  data-testid="daily-checkin-btn"
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    checkedIn
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-default'
                      : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                  }`}
                >
                  {checkedIn ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Checked In Today</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Daily Check-In (+{checkInPreviewPoints} pts)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Streak Milestone Progress Footer */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 text-[11px] text-slate-500 dark:border-[#1f302b] dark:text-slate-400">
              <span>
                Earn +{DAILY_CHECK_IN_POINTS} pts once per day (+{STREAK_MILESTONE_BONUS} pts bonus every {STREAK_MILESTONE_DAYS} consecutive days).
              </span>
              <span className="font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                {daysToBonus} {daysToBonus === 1 ? 'day' : 'days'} to +{STREAK_MILESTONE_BONUS} bonus
              </span>
            </div>

            {feedback && (
              <div
                role="status"
                className={`mt-3 rounded-lg border px-3 py-2 text-xs font-medium ${
                  feedback.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300'
                }`}
              >
                {feedback.text}
              </div>
            )}
          </section>

          {/* Avatar Display Toggles */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1f302b] dark:bg-[#0d1412]">
            <div className="mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                Avatar Display
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Choose where to show your customized Zard instead of the starter lizard icon.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                role="switch"
                aria-checked={petState.showPetOnBrandLogo}
                data-testid="toggle-pet-brand-logo"
                onClick={() => onTogglePlacement('brandLogo')}
                className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                  petState.showPetOnBrandLogo
                    ? 'border-teal-600 bg-teal-50/45 dark:border-emerald-500 dark:bg-emerald-950/35'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 dark:border-[#243833] dark:bg-[#111a18] dark:hover:bg-[#15211e]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {petState.showPetOnBrandLogo ? (
                    <ZardPetAvatar
                      backdropId={petState.equippedBackdropId}
                      accessoryId={petState.equippedAccessoryId}
                      className="h-8 w-8 shrink-0"
                    />
                  ) : (
                    <ZardLogo className="h-8 w-8 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-slate-50">
                      Top-Left Brand Logo
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {petState.showPetOnBrandLogo ? 'Custom Zard active' : 'Starter lizard icon'}
                    </span>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    petState.showPetOnBrandLogo
                      ? 'bg-teal-700 dark:bg-emerald-500'
                      : 'bg-slate-300 dark:bg-[#2a3f39]'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      petState.showPetOnBrandLogo ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={petState.showPetOnChatBubble}
                data-testid="toggle-pet-chat-bubble"
                onClick={() => onTogglePlacement('chatBubble')}
                className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                  petState.showPetOnChatBubble
                    ? 'border-teal-600 bg-teal-50/45 dark:border-emerald-500 dark:bg-emerald-950/35'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/70 dark:border-[#243833] dark:bg-[#111a18] dark:hover:bg-[#15211e]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {petState.showPetOnChatBubble ? (
                    <ZardPetAvatar
                      backdropId={petState.equippedBackdropId}
                      accessoryId={petState.equippedAccessoryId}
                      roundedFull
                      className="h-8 w-8 shrink-0"
                    />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-700 text-white dark:bg-emerald-600">
                      <ZardLogo variant="mark" className="h-5 w-5" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-slate-50">
                      Floating Chat Bubble
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {petState.showPetOnChatBubble ? 'Custom Zard active' : 'Starter lizard icon'}
                    </span>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    petState.showPetOnChatBubble
                      ? 'bg-teal-700 dark:bg-emerald-500'
                      : 'bg-slate-300 dark:bg-[#2a3f39]'
                  }`}
                >
                  <span
                    className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      petState.showPetOnChatBubble ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>
          </section>

          {/* Mini-Shop */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Zard Shop
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Unlock accessories and backdrops using your check-in points.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Filter Zard Shop items"
                className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-[#243833] dark:bg-[#0d1412]"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'accessory', label: 'Accessories' },
                    { id: 'backdrop', label: 'Backdrops' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={shopFilter === tab.id}
                    onClick={() => setShopFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      shopFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#15211e] dark:text-slate-50'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredItems.map((item) => {
                const isOwned = petState.ownedPetItems.includes(item.id);
                const isEquipped =
                  item.category === 'accessory'
                    ? petState.equippedAccessoryId === item.id
                    : petState.equippedBackdropId === item.id;
                const canAfford = petState.zardPoints >= item.price;

                return (
                  <div
                    key={item.id}
                    data-testid={`shop-item-${item.id}`}
                    className={`flex h-full items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                      isEquipped
                        ? 'border-teal-600 bg-teal-50/40 dark:border-emerald-500 dark:bg-emerald-950/30'
                        : 'border-slate-200 bg-white dark:border-[#1f302b] dark:bg-[#0d1412]'
                    }`}
                  >
                    <ShopItemPreview item={item} className="h-14 w-14 shrink-0" />
                    <div className="flex h-full min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="truncate text-xs font-semibold text-slate-900 dark:text-slate-50">
                            {item.name}
                          </h4>
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                            {isOwned ? 'Owned' : `${item.price} pts`}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {item.description}
                        </p>
                      </div>

                      <div className="mt-2.5 pt-1">
                        {isOwned ? (
                          <button
                            type="button"
                            onClick={() => onToggleEquipItem(item.id)}
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              isEquipped
                                ? 'border border-teal-700 bg-teal-700 text-white hover:bg-teal-800 dark:border-emerald-500 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-200 dark:hover:bg-[#1c2b27]'
                            }`}
                          >
                            {isEquipped ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>Equipped (Unequip)</span>
                              </>
                            ) : (
                              <span>Equip</span>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => handleBuyClick(item.id, item.name)}
                            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                              canAfford
                                ? 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                                : 'border border-slate-200 bg-slate-100 text-slate-400 dark:border-[#243833] dark:bg-[#15211e] dark:text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {canAfford ? (
                              <>
                                <Coins className="h-3 w-3" />
                                <span>Buy · {item.price} pts</span>
                              </>
                            ) : (
                              <>
                                <Lock className="h-3 w-3" />
                                <span>Need {item.price - petState.zardPoints} more pts</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
