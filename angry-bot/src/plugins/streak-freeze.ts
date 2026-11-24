import { getPowerUpdate, getUser, User, updateUser } from "@helpers";
import { isToday } from "@woife5/shared";
import type { Client } from "discord.js";

const FREEZE: "tarot-streak-freeze" = "tarot-streak-freeze";
const DAY = 24 * 60 * 60 * 1000;

let lastRun: Date | null = null;

/**
 * Whether the nightly streak freeze job already ran today. If not (shortly after midnight or after a restart),
 * missed days have to be handled when the user requests their next tarot.
 */
export function hasRunToday(): boolean {
    return lastRun != null && isToday(lastRun);
}

/**
 * Nightly job: applies streak freezes for every user that missed at least one tarot day.
 */
export async function applyStreakFreezes(client: Client) {
    const yesterdayMidnight = new Date();
    yesterdayMidnight.setDate(yesterdayMidnight.getDate() - 1);
    yesterdayMidnight.setHours(0, 0, 0, 0);

    const candidates = await User.find({
        lastTarot: { $lt: yesterdayMidnight },
        tarotStreak: { $gt: 0 },
        [`powers.${FREEZE}`]: { $gt: 0 },
    }).exec();

    for (const candidate of candidates) {
        await applyStreakFreeze(client, candidate.userId);
    }

    lastRun = new Date();
}

/**
 * Consumes one freeze per missed day, but only if the user owns enough freezes to cover all of them.
 * The last tarot date is moved to yesterday so the streak continues, the streak number itself is not increased.
 */
export async function applyStreakFreeze(client: Client, userId: string) {
    const user = await getUser(userId);
    if (!user || user.tarotStreak <= 0) {
        return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lastTarotDay = new Date(user.lastTarot);
    lastTarotDay.setHours(0, 0, 0, 0);

    const missedDays = Math.round((today.getTime() - lastTarotDay.getTime()) / DAY) - 1;
    if (missedDays <= 0 || (user.powers?.[FREEZE] ?? 0) < missedDays) {
        return;
    }

    const lastTarot = new Date(today);
    lastTarot.setDate(lastTarot.getDate() - 1);
    lastTarot.setHours(12, 0, 0, 0);

    const { powers } = await getPowerUpdate(userId, FREEZE, -missedDays);
    await updateUser(userId, { powers, lastTarot });

    const days = missedDays === 1 ? "yesterday" : `for ${missedDays} days`;
    const freezes = missedDays === 1 ? "one of your streak freezes" : `${missedDays} of your streak freezes`;

    try {
        const member = await client.users.fetch(userId);
        await member.send(
            `Wow. You forgot your tarot ${days}. Pathetic. 😒\nLucky for you, I melted ${freezes} 🧊 to save your 🔥 ${user.tarotStreak} streak. You have ${powers[FREEZE]} left. Don't make me do this again, you lazy ass! 😡`,
        );
    } catch {
        // ignored -> user has disabled direct messages
    }
}
