import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_CHECK_IN_POINTS,
  STREAK_MILESTONE_BONUS,
  ZARD_SHOP_ITEMS,
  buyZardShopItem,
  createDefaultZardPetState,
  getDaysUntilStreakBonus,
  getEffectiveCheckInStreak,
  getZardPetMood,
  hasCheckedInToday,
  normalizeZardPetState,
  performDailyCheckIn,
  toggleEquipZardShopItem,
  togglePetAvatarPlacement,
} from './pet.ts';

test('performDailyCheckIn awards +10 pts strictly once per calendar day', () => {
  const initial = createDefaultZardPetState();
  assert.equal(initial.showPetOnChatBubble, false);
  assert.equal(initial.showPetOnBrandLogo, false);
  const first = performDailyCheckIn(initial, '2026-11-28');

  assert.equal(first.alreadyCheckedIn, false);
  assert.equal(first.basePoints, DAILY_CHECK_IN_POINTS);
  assert.equal(first.bonusPoints, 0);
  assert.equal(first.awardedPoints, 10);
  assert.equal(first.state.zardPoints, 10);
  assert.equal(first.state.checkInStreak, 1);
  assert.equal(first.state.lastCheckInDate, '2026-11-28');
  assert.equal(hasCheckedInToday(first.state, '2026-11-28'), true);

  // Second check-in on the same date does nothing
  const duplicate = performDailyCheckIn(first.state, '2026-11-28');
  assert.equal(duplicate.alreadyCheckedIn, true);
  assert.equal(duplicate.awardedPoints, 0);
  assert.equal(duplicate.state.zardPoints, 10);
  assert.equal(duplicate.state.checkInStreak, 1);
});

test('consecutive daily check-ins award +50 milestone bonus every 7 days and missed days reset streak to 1', () => {
  let pet = createDefaultZardPetState();
  const dates = [
    '2026-11-20',
    '2026-11-21',
    '2026-11-22',
    '2026-11-23',
    '2026-11-24',
    '2026-11-25',
    '2026-11-26',
  ];

  for (let i = 0; i < dates.length; i++) {
    const res = performDailyCheckIn(pet, dates[i]);
    pet = res.state;
    if (i < 6) {
      assert.equal(res.bonusPoints, 0);
      assert.equal(res.awardedPoints, 10);
    } else {
      assert.equal(res.basePoints, 10);
      assert.equal(res.bonusPoints, STREAK_MILESTONE_BONUS);
      assert.equal(res.awardedPoints, 60);
    }
  }

  // 6 * 10 + (10 + 50) = 120 pts
  assert.equal(pet.zardPoints, 120);
  assert.equal(pet.checkInStreak, 7);
  assert.equal(getEffectiveCheckInStreak(pet, '2026-11-26'), 7);
  assert.equal(getEffectiveCheckInStreak(pet, '2026-11-27'), 7);
  assert.equal(getZardPetMood(pet, '2026-11-26').label, 'Milestone Streak');

  // Skipping 2026-11-27 and checking in on 2026-11-28 resets streak to 1
  assert.equal(getEffectiveCheckInStreak(pet, '2026-11-28'), 0);
  const afterGap = performDailyCheckIn(pet, '2026-11-28');
  assert.equal(afterGap.state.checkInStreak, 1);
  assert.equal(afterGap.state.zardPoints, 130);
  assert.equal(getDaysUntilStreakBonus(afterGap.state, '2026-11-28'), 6);
});

test('shop catalog has 6-8 items and handles buying, insufficient pts, duplicate purchases, and equip/unequip', () => {
  assert.ok(ZARD_SHOP_ITEMS.length >= 6 && ZARD_SHOP_ITEMS.length <= 8);

  const day1 = performDailyCheckIn(createDefaultZardPetState(), '2026-11-28').state;
  assert.equal(day1.zardPoints, 10);

  // Cannot buy a 50 pt item with 10 pts
  const tooExpensive = buyZardShopItem(day1, 'bg-vault');
  assert.equal(tooExpensive.ok, false);
  assert.equal(tooExpensive.state.zardPoints, 10);

  // Can buy 10 pt Emerald Cap and it auto-equips
  const boughtCap = buyZardShopItem(day1, 'acc-cap');
  assert.equal(boughtCap.ok, true);
  assert.equal(boughtCap.state.zardPoints, 0);
  assert.deepEqual(boughtCap.state.ownedPetItems, ['acc-cap']);
  assert.equal(boughtCap.state.equippedAccessoryId, 'acc-cap');

  // Cannot buy same item twice
  const dupBuy = buyZardShopItem(boughtCap.state, 'acc-cap');
  assert.equal(dupBuy.ok, false);

  // Toggle equip off then back on
  const unequipped = toggleEquipZardShopItem(boughtCap.state, 'acc-cap');
  assert.equal(unequipped.equippedAccessoryId, null);
  const reEquipped = toggleEquipZardShopItem(unequipped, 'acc-cap');
  assert.equal(reEquipped.equippedAccessoryId, 'acc-cap');

  // Normalize drops invalid item IDs and keeps valid ones + placement flags
  const normalized = normalizeZardPetState({
    zardPoints: 45,
    checkInStreak: 3,
    lastCheckInDate: '2026-11-28',
    ownedPetItems: ['acc-cap', 'invalid-id'],
    equippedAccessoryId: 'acc-cap',
    equippedBackdropId: 'acc-cap', // wrong category for backdrop
    showPetOnChatBubble: true,
    showPetOnBrandLogo: false,
  });
  assert.deepEqual(normalized.ownedPetItems, ['acc-cap']);
  assert.equal(normalized.equippedAccessoryId, 'acc-cap');
  assert.equal(normalized.equippedBackdropId, null);
  assert.equal(normalized.showPetOnChatBubble, true);
  assert.equal(normalized.showPetOnBrandLogo, false);

  const withLogo = togglePetAvatarPlacement(normalized, 'brandLogo');
  assert.equal(withLogo.showPetOnBrandLogo, true);
  assert.equal(withLogo.showPetOnChatBubble, true);
  const withoutBubble = togglePetAvatarPlacement(withLogo, 'chatBubble');
  assert.equal(withoutBubble.showPetOnChatBubble, false);
});
