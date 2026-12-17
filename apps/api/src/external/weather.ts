/** Prakiraan cuaca harian untuk planner (Open-Meteo, tanpa API key). */
export interface DailyWeather {
  date: string;
  tempC: number;
  summary: string;
  rainy: boolean;
}

export interface WeatherProvider {
  daily(lat: number, lon: number, dates: string[]): Promise<Map<string, DailyWeather>>;
}

function describe(code: number): { summary: string; rainy: boolean } {
  if (code === 0) return { summary: "Cerah", rainy: false };
  if (code <= 3) return { summary: "Berawan", rainy: false };
  if (code <= 48) return { summary: "Berkabut", rainy: false };
  if (code <= 67 || (code >= 80 && code <= 82)) return { summary: "Hujan, bawa outer", rainy: true };
  if (code >= 95) return { summary: "Badai petir, bawa payung", rainy: true };
  return { summary: "Berawan", rainy: false };
}

export class OpenMeteoWeather implements WeatherProvider {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}
  async daily(lat: number, lon: number, dates: string[]) {
    const out = new Map<string, DailyWeather>();
    if (dates.length === 0) return out;
    const sorted = [...dates].sort();
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&daily=weather_code,temperature_2m_max&timezone=Asia%2FJakarta&start_date=${sorted[0]}&end_date=${sorted[sorted.length - 1]}`;
    try {
      const r = await this.fetchImpl(url);
      if (!r.ok) return out;
      const j = (await r.json()) as { daily?: { time: string[]; weather_code: number[]; temperature_2m_max: number[] } };
      j.daily?.time.forEach((date, i) => {
        const d = describe(j.daily!.weather_code[i] ?? 1);
        out.set(date, { date, tempC: Math.round(j.daily!.temperature_2m_max[i] ?? 31), ...d });
      });
    } catch {
      // cuaca opsional; planner tetap jalan tanpa cuaca
    }
    return out;
  }
}

/** Cuaca tiruan untuk dev/tes: deterministik per tanggal. */
export class MockWeather implements WeatherProvider {
  async daily(_lat: number, _lon: number, dates: string[]) {
    const out = new Map<string, DailyWeather>();
    for (const date of dates) {
      const day = Number(date.slice(-2));
      const rainy = day % 3 === 0;
      out.set(date, { date, tempC: 29 + (day % 4), summary: rainy ? "Hujan sore, bawa outer" : "Cerah", rainy });
    }
    return out;
  }
}
