import weatherJson from "@/data/weather.json";
import type { MeetWeather } from "../weather";

const weather = weatherJson as unknown as Record<string, MeetWeather>;

/** The race-day weather for a meet, or null (indoor, no venue, not fetched
 * yet). Days are in date order. */
export const meetWeather = (meetId: string, sport: "xc" | "track"): { venue: string | null; days: [string, MeetWeather["days"][string]][] } | null => {
  const w = weather[meetId];
  if (!w || w.sport !== sport) return null;
  const days = Object.entries(w.days).sort(([a], [b]) => a.localeCompare(b));
  return days.length ? { venue: w.venue, days } : null;
};
