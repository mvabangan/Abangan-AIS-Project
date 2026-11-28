import type { PetShopItem, ZardPetState } from '../types/advisor.ts';
import { getTodayIsoDate, isIsoDateString } from './finance.ts';

export const DAILY_CHECK_IN_POINTS = 10;
export const STREAK_MILESTONE_DAYS = 7;
export const STREAK_MILESTONE_BONUS = 50;

export const ZARD_SHOP_ITEMS: PetShopItem[] = [
  {
    id: 'acc-cap',
    name: 'Emerald Cap',
    category: 'accessory',
    price: 10,
    description: 'Crisp storekeeper cap with a bright teal brim.',
  },
  {
    id: 'acc-shades',
    name: 'Cool Shades',
    category: 'accessory',
    price: 20,
    description: 'Sleek tinted sunglasses for sharp market days.',
  },
  {
    id: 'acc-scarf',
    name: 'Merchant Scarf',
    category: 'accessory',
    price: 30,
    description: 'Woven teal neckerchief with a gold trim.',
  },
  {
    id: 'acc-crown',
    name: 'Coin Crown',
    category: 'accessory',
    price: 60,
    description: 'Three-point golden crown for milestone savers.',
  },
  {
    id: 'bg-sunrise',
    name: 'Market Sunrise',
    category: 'backdrop',
    price: 10,
    description: 'Warm morning horizon glow behind Zard.',
  },
  {
    id: 'bg-canopy',
    name: 'Forest Canopy',
    category: 'backdrop',
    price: 20,
    description: 'Layered botanical leaves in deep emerald.',
  },
  {
    id: 'bg-counter',
    name: 'Shop Awning',
    category: 'backdrop',
    price: 30,
    description: 'Classic striped store awning and timber counter.',
  },
  {
    id: 'bg-vault',
    name: 'Emerald Vault',
    category: 'backdrop',
    price: 50,
    description: 'Midnight-teal vault aura with subtle geometric rings.',
  },
];

export function createDefaultZardPetState(): ZardPetState {
  return {
    zardPoints: 0,
    checkInStreak: 0,
    lastCheckInDate: null,
    ownedPetItems: [],
    equippedAccessoryId: null,
    equippedBackdropId: null,
    showPetOnChatBubble: false,
    showPetOnBrandLogo: false,
  };
}

export function normalizeZardPetState(raw?: Partial<ZardPetState> | null): ZardPetState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultZardPetState();
  }
  const validItemIds = new Set(ZARD_SHOP_ITEMS.map((item) => item.id));
  const ownedPetItems = Array.isArray(raw.ownedPetItems)
    ? Array.from(
        new Set(
          raw.ownedPetItems.filter(
            (id): id is string => typeof id === 'string' && validItemIds.has(id),
          ),
        ),
      )
    : [];

  const ownedSet = new Set(ownedPetItems);
  const equippedAccessoryId =
    typeof raw.equippedAccessoryId === 'string' &&
    ownedSet.has(raw.equippedAccessoryId) &&
    ZARD_SHOP_ITEMS.some(
      (i) => i.id === raw.equippedAccessoryId && i.category === 'accessory',
    )
      ? raw.equippedAccessoryId
      : null;

  const equippedBackdropId =
    typeof raw.equippedBackdropId === 'string' &&
    ownedSet.has(raw.equippedBackdropId) &&
    ZARD_SHOP_ITEMS.some(
      (i) => i.id === raw.equippedBackdropId && i.category === 'backdrop',
    )
      ? raw.equippedBackdropId
      : null;

  const lastCheckInDate =
    typeof raw.lastCheckInDate === 'string' && isIsoDateString(raw.lastCheckInDate)
      ? raw.lastCheckInDate
      : null;

  const zardPoints =
    typeof raw.zardPoints === 'number' && Number.isFinite(raw.zardPoints)
      ? Math.max(0, Math.floor(raw.zardPoints))
      : 0;

  const checkInStreak =
    typeof raw.checkInStreak === 'number' && Number.isFinite(raw.checkInStreak) && lastCheckInDate
      ? Math.max(0, Math.floor(raw.checkInStreak))
      : 0;

  return {
    zardPoints,
    checkInStreak,
    lastCheckInDate,
    ownedPetItems,
    equippedAccessoryId,
    equippedBackdropId,
    showPetOnChatBubble: Boolean(raw.showPetOnChatBubble),
    showPetOnBrandLogo: Boolean(raw.showPetOnBrandLogo),
  };
}

function diffIsoCalendarDays(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((ms2 - ms1) / 86_400_000);
}

export function hasCheckedInToday(
  state: Pick<ZardPetState, 'lastCheckInDate'>,
  todayIso = getTodayIsoDate(),
): boolean {
  return Boolean(state.lastCheckInDate && state.lastCheckInDate === todayIso);
}

export function getEffectiveCheckInStreak(
  state: Pick<ZardPetState, 'lastCheckInDate' | 'checkInStreak'>,
  todayIso = getTodayIsoDate(),
): number {
  if (!state.lastCheckInDate || !isIsoDateString(state.lastCheckInDate)) return 0;
  if (state.checkInStreak <= 0) return 0;
  const diff = diffIsoCalendarDays(state.lastCheckInDate, todayIso);
  if (diff < 0 || diff > 1) return 0;
  return state.checkInStreak;
}

export interface DailyCheckInResult {
  state: ZardPetState;
  alreadyCheckedIn: boolean;
  awardedPoints: number;
  basePoints: number;
  bonusPoints: number;
}

export function performDailyCheckIn(
  state: ZardPetState,
  todayIso = getTodayIsoDate(),
): DailyCheckInResult {
  const safeToday = isIsoDateString(todayIso) ? todayIso : getTodayIsoDate();

  if (state.lastCheckInDate === safeToday) {
    return {
      state,
      alreadyCheckedIn: true,
      awardedPoints: 0,
      basePoints: 0,
      bonusPoints: 0,
    };
  }

  const isConsecutive =
    Boolean(state.lastCheckInDate) &&
    isIsoDateString(state.lastCheckInDate as string) &&
    diffIsoCalendarDays(state.lastCheckInDate as string, safeToday) === 1;

  const nextStreak =
    isConsecutive && state.checkInStreak > 0 ? state.checkInStreak + 1 : 1;
  const basePoints = DAILY_CHECK_IN_POINTS;
  const bonusPoints =
    nextStreak % STREAK_MILESTONE_DAYS === 0 ? STREAK_MILESTONE_BONUS : 0;
  const awardedPoints = basePoints + bonusPoints;

  return {
    state: {
      ...state,
      zardPoints: Math.max(0, state.zardPoints) + awardedPoints,
      checkInStreak: nextStreak,
      lastCheckInDate: safeToday,
    },
    alreadyCheckedIn: false,
    awardedPoints,
    basePoints,
    bonusPoints,
  };
}

export interface ZardPetMood {
  label: string;
  message: string;
  tone: 'emerald' | 'amber' | 'slate';
}

export function getZardPetMood(
  state: ZardPetState,
  todayIso = getTodayIsoDate(),
): ZardPetMood {
  const checkedIn = hasCheckedInToday(state, todayIso);
  const effectiveStreak = getEffectiveCheckInStreak(state, todayIso);

  if (checkedIn && effectiveStreak >= STREAK_MILESTONE_DAYS) {
    return {
      label: 'Milestone Streak',
      message: `${effectiveStreak}-day streak active! Zard is energized and cheering on your store.`,
      tone: 'emerald',
    };
  }
  if (checkedIn) {
    return {
      label: 'Checked In Today',
      message: 'Happy and energized for the day. Come back tomorrow to grow your streak.',
      tone: 'emerald',
    };
  }
  if (effectiveStreak > 0) {
    return {
      label: 'Ready for Check-In',
      message: `Your ${effectiveStreak}-day streak is waiting—check in today for +${DAILY_CHECK_IN_POINTS} pts.`,
      tone: 'amber',
    };
  }
  return {
    label: 'Ready to Start',
    message: `Tap Daily Check-In to earn +${DAILY_CHECK_IN_POINTS} pts and start your streak with Zard.`,
  tone: 'slate',
  };
}

export function getDaysUntilStreakBonus(
  state: Pick<ZardPetState, 'lastCheckInDate' | 'checkInStreak'>,
  todayIso = getTodayIsoDate(),
): number {
  const effective = getEffectiveCheckInStreak(state, todayIso);
  const remainder = effective % STREAK_MILESTONE_DAYS;
  return remainder === 0 && effective > 0
    ? STREAK_MILESTONE_DAYS
    : STREAK_MILESTONE_DAYS - remainder;
}

export function buyZardShopItem(
  state: ZardPetState,
  itemId: string,
): { ok: boolean; state: ZardPetState; error?: string } {
  const item = ZARD_SHOP_ITEMS.find((entry) => entry.id === itemId);
  if (!item) {
    return { ok: false, state, error: 'Shop item not found.' };
  }
  if (state.ownedPetItems.includes(item.id)) {
    return { ok: false, state, error: `You already unlocked ${item.name}.` };
  }
  if (state.zardPoints < item.price) {
    const needed = item.price - state.zardPoints;
    return {
      ok: false,
      state,
      error: `Need ${needed} more ${needed === 1 ? 'pt' : 'pts'} to unlock ${item.name}.`,
    };
  }

  const nextOwned = [...state.ownedPetItems, item.id];
  return {
    ok: true,
    state: {
      ...state,
      zardPoints: state.zardPoints - item.price,
      ownedPetItems: nextOwned,
      equippedAccessoryId:
        item.category === 'accessory' ? item.id : state.equippedAccessoryId,
      equippedBackdropId:
        item.category === 'backdrop' ? item.id : state.equippedBackdropId,
    },
  };
}

export function toggleEquipZardShopItem(
  state: ZardPetState,
  itemId: string,
): ZardPetState {
  const item = ZARD_SHOP_ITEMS.find((entry) => entry.id === itemId);
  if (!item || !state.ownedPetItems.includes(item.id)) {
    return state;
  }
  if (item.category === 'accessory') {
    return {
      ...state,
      equippedAccessoryId: state.equippedAccessoryId === item.id ? null : item.id,
    };
  }
  return {
    ...state,
    equippedBackdropId: state.equippedBackdropId === item.id ? null : item.id,
  };
}

export function togglePetAvatarPlacement(
  state: ZardPetState,
  target: 'chatBubble' | 'brandLogo',
): ZardPetState {
  if (target === 'chatBubble') {
    return {
      ...state,
      showPetOnChatBubble: !state.showPetOnChatBubble,
    };
  }
  return {
    ...state,
    showPetOnBrandLogo: !state.showPetOnBrandLogo,
  };
}
