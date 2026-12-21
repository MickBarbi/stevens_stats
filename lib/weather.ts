// Race-day weather (data/weather.json, from scraper/weather.py): types and
// display helpers. Pure, so client and server code can both use it.

export type Sky =
  | "clear" | "partly cloudy" | "cloudy" | "fog" | "drizzle"
  | "rain" | "heavy rain" | "snow" | "thunderstorms";

export type WeatherDay = {
  from: string; // "10:00", local time
  to: string;
  timed: boolean; // the window starts at the scheduled start time
  lo: number; // deg F
  hi: number;
  feels?: number; // at the warmest hour, when 3+ deg off the real one
  hum: number | null; // %
  wind: number | null; // mph
  dir: string | null; // "NW"
  gust: number | null; // mph
  precip: number; // inches
  sky: Sky;
};

export type MeetWeather = {
  sport: "xc" | "track";
  venue: string | null;
  days: Record<string, WeatherDay>;
};

/** "10:00" -> "10 AM", "13:30" -> "1:30 PM". */
export const clock = (hm: string): string => {
  const h = Number(hm.slice(0, 2));
  const m = hm.slice(3);
  const h12 = h % 12 || 12;
  return `${h12}${m === "00" ? "" : `:${m}`} ${h < 12 ? "AM" : "PM"}`;
};

const WET: Sky[] = ["drizzle", "rain", "heavy rain", "snow", "thunderstorms"];

/** The sky to show: the model codes a trace of drizzle or rain (under 0.01
 * in over the window) as wet, which reads wrong for a dry race, so that's
 * shown as cloudy. */
export const shownSky = (d: WeatherDay): Sky =>
  WET.includes(d.sky) && d.sky !== "thunderstorms" && d.precip < 0.01 ? "cloudy" : d.sky;

export const skyLabel = (d: WeatherDay): string => {
  const sky = shownSky(d);
  const s = sky[0].toUpperCase() + sky.slice(1);
  return WET.includes(sky) && d.precip >= 0.01 ? `${s}, ${d.precip.toFixed(2)} in` : s;
};

export const tempLabel = (d: WeatherDay): string =>
  d.lo === d.hi ? `${d.hi}°F` : `${d.lo}–${d.hi}°F`;

export const windLabel = (d: WeatherDay): string | null => {
  if (d.wind == null) return null;
  if (d.wind < 1) return "Calm";
  const gust = d.gust != null && d.gust >= d.wind + 8 ? `, gusts ${d.gust}` : "";
  return `Wind ${d.wind} mph${d.dir ? ` ${d.dir}` : ""}${gust}`;
};

export const windowLabel = (d: WeatherDay): string =>
  d.timed
    ? `From the ${clock(d.from)} start to ${clock(d.to)}`
    : `${clock(d.from)}–${clock(d.to)}, a typical race window (start time not on record)`;
