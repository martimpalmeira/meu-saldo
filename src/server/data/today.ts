import "server-only"

import { eq } from "drizzle-orm"
import { type IsoDate, todayInTimeZone } from "@/lib/dates"
import { userPreferences } from "@/server/db/schema"
import type { Executor } from "./invoice-core"

export const DEFAULT_TIME_ZONE = "America/Sao_Paulo"

/** Today in the user's time zone. */
export async function userToday(ex: Executor, userId: string): Promise<IsoDate> {
  const [prefs] = await ex
    .select({ timezone: userPreferences.timezone })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
  return todayInTimeZone(prefs?.timezone ?? DEFAULT_TIME_ZONE)
}
