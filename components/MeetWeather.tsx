import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudRainWind,
  CloudSnow, CloudSun, Sun, type LucideIcon,
} from "lucide-react";
import { meetWeather } from "@/lib/data";
import { shownSky, skyLabel, tempLabel, windLabel, windowLabel, type Sky } from "@/lib/weather";

const ICON: Record<Sky, LucideIcon> = {
  clear: Sun,
  "partly cloudy": CloudSun,
  cloudy: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  "heavy rain": CloudRainWind,
  snow: CloudSnow,
  thunderstorms: CloudLightning,
};

const weekday = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });

/** One line per race day under a meet page's header: temperature, sky,
 * wind, humidity. Historical estimates for the area (Open-Meteo), said so in
 * the note under it. Nothing for a meet with no weather. */
export default function MeetWeather({ meetId, sport }: { meetId: string | number; sport: "xc" | "track" }) {
  const w = meetWeather(String(meetId), sport);
  if (!w) return null;
  const windows = [...new Set(w.days.map(([, d]) => windowLabel(d)))];
  const many = w.days.length > 1;
  return (
    <div className="-mt-5 mb-8 space-y-1 text-sm text-fg-muted">
      {w.days.map(([date, d]) => {
        const Icon = ICON[shownSky(d)];
        const wind = windLabel(d);
        const parts = [
          skyLabel(d),
          wind,
          d.hum != null ? `Humidity ${d.hum}%` : null,
        ].filter(Boolean);
        return (
          // dot-row (globals.css): dots between the parts, none dangling
          <div key={date} className="dot-wrap">
            <p className="dot-row gap-y-0.5">
              <span className="flex items-center gap-2">
                <Icon className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
                {many && <span className="font-medium text-fg">{weekday(date)}</span>}
                <span className="font-medium text-fg">
                  {tempLabel(d)}
                  {d.feels != null && (
                    <span className="font-normal text-fg-muted"> (feels {d.feels}°)</span>
                  )}
                </span>
              </span>
              {parts.map((p) => (
                <span key={p} className="dot whitespace-nowrap">
                  {p}
                </span>
              ))}
              {many && windows.length > 1 && (
                <span className="text-xs text-fg-subtle">({windowLabel(d)})</span>
              )}
            </p>
          </div>
        );
      })}
      <p className="text-xs text-fg-subtle">
        Estimated weather for the area{windows.length === 1 ? `, ${windows[0][0].toLowerCase()}${windows[0].slice(1)}` : ""}.
        {" "}Historical data from{" "}
        <a
          href="https://open-meteo.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="whitespace-nowrap text-link underline"
        >
          Open-Meteo
        </a>
        .
      </p>
    </div>
  );
}
