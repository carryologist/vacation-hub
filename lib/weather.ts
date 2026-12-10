// lib/weather.ts
// Weather data fetching library using Open-Meteo API (free, no API key needed)
// Strategy:
//   - Use the available 16-day forecast for each covered trip date.
//   - Use clearly labeled historical averages only for dates beyond that window.

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DayWeather {
  date: string; // "2025-06-02"
  highTemp: number; // °F
  lowTemp: number; // °F
  precipProbability: number | null; // 0-100; null if provider has no probability
  precipInches: number; // expected amount
  windSpeedMph: number; // max wind
  weatherCode: number; // WMO code
  source: "forecast" | "historical_avg" | "historical_actual";
}

export interface WeatherData {
  days: DayWeather[];
  destination: string;
  latitude: number;
  longitude: number;
  source: "forecast" | "historical_avg" | "historical_actual" | "mixed";
  locationName: string;
  timezone: string;
  retrievedAt: string;
  missingDates: string[];
  packingTips: string[];
}

// ---------------------------------------------------------------------------
// WMO weather code descriptions
// ---------------------------------------------------------------------------

const WMO_DESCRIPTIONS: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Foggy",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm w/ slight hail",
  99: "Thunderstorm w/ heavy hail",
};

export function getWeatherDescription(code: number): string {
  return WMO_DESCRIPTIONS[code] ?? "Unknown";
}

export function getWeatherEmoji(code: number): string {
  if (code === 0) return "☀️";
  if (code <= 2) return "🌤️";
  if (code === 3) return "☁️";
  if (code <= 48) return "🌫️";
  if (code <= 57) return "🌦️";
  if (code <= 67) return "🌧️";
  if (code <= 77) return "❄️";
  if (code <= 82) return "🌧️";
  if (code <= 86) return "🌨️";
  return "⛈️";
}

// ---------------------------------------------------------------------------
// Geocoding
// ---------------------------------------------------------------------------

interface GeoResult {
  latitude: number;
  longitude: number;
  name: string;
  country: string;
  timezone: string;
}

async function geocodeDestination(
  destination: string
): Promise<GeoResult | null> {
  const query = destination.trim();
  // The municipality shares a name with a Spanish village. Resolve this common
  // destination to its actual resort city rather than the first global match.
  if (/^los cabos(?:,?\s*(?:mexico|méxico|bcs|baja california sur))?$/i.test(query)) {
    return geocodeQuery('Cabo San Lucas', 'MX');
  }

  // Strategy 1: Try the full destination string
  const fullResult = await geocodeQuery(query);
  if (fullResult) return fullResult;

  // Strategy 2: Open-Meteo geocoding only handles city names well.
  // If the destination has a comma (e.g., "Nashville, Tennessee"), try just
  // the city part and then match the region from the results.
  const commaIndex = query.indexOf(',');
  if (commaIndex > 0) {
    const city = query.substring(0, commaIndex).trim();
    const region = query.substring(commaIndex + 1).trim().toLowerCase();

    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=10&language=en`;
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return null;

    const data = await res.json();
    if (!data.results || data.results.length === 0) return null;

    // Try to find a result whose admin1 (state) or country matches the region
    const match = data.results.find(
      (r: Record<string, unknown>) =>
        (typeof r.admin1 === 'string' && r.admin1.toLowerCase().includes(region)) ||
        (typeof r.country === 'string' && r.country.toLowerCase().includes(region))
    );

    const r = match ?? data.results[0]; // Fall back to top result
    return {
      latitude: r.latitude as number,
      longitude: r.longitude as number,
      name: r.name as string,
      country: (r.country as string) ?? '',
      timezone: (r.timezone as string) ?? 'UTC',
    };
  }

  // Strategy 3: Try just the first word (handles "Nashville Tennessee" without comma)
  const firstWord = query.split(/\s+/)[0];
  if (firstWord && firstWord !== query) {
    const fallbackResult = await geocodeQuery(firstWord);
    if (fallbackResult) return fallbackResult;
  }

  return null;
}

async function geocodeQuery(query: string, countryCode?: string): Promise<GeoResult | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en${countryCode ? `&countryCode=${countryCode}` : ''}`;
  const res = await fetch(url, { next: { revalidate: 86400 } });
  if (!res.ok) return null;

  const data = await res.json();
  if (!data.results || data.results.length === 0) return null;

  const r = data.results[0];
  if (countryCode && r.country_code !== countryCode) return null;
  return {
    latitude: r.latitude,
    longitude: r.longitude,
    name: r.name,
    country: r.country ?? '',
    timezone: r.timezone ?? 'UTC',
  };
}

// ---------------------------------------------------------------------------
// Forecast fetch (available 16-day window)
// ---------------------------------------------------------------------------

async function fetchForecast(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
  timezone: string
): Promise<DayWeather[]> {
  // Request the provider's available window rather than an out-of-range trip
  // end date, which causes the API to reject even the covered days.
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}&forecast_days=16&timezone=${encodeURIComponent(timezone)}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,weathercode` +
    `&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch`;
  try {
    const res = await fetch(url, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const data = await res.json();
    const d = data.daily;
    if (!d || !Array.isArray(d.time)) return [];
    return d.time.flatMap((date: string, i: number): DayWeather[] => {
      if (date < startDate || date > endDate) return [];
      const high = d.temperature_2m_max?.[i];
      const low = d.temperature_2m_min?.[i];
      const precip = d.precipitation_sum?.[i];
      const wind = d.wind_speed_10m_max?.[i];
      const code = d.weathercode?.[i];
      if (![high, low, precip, wind, code].every(Number.isFinite)) return [];
      const probability = d.precipitation_probability_max?.[i];
      return [{ date, highTemp: Math.round(high), lowTemp: Math.round(low),
        precipProbability: Number.isFinite(probability) ? probability : null,
        precipInches: Math.round(precip * 100) / 100,
        windSpeedMph: Math.round(wind), weatherCode: code, source: 'forecast' }];
    });
  } catch { return []; }
}

// ---------------------------------------------------------------------------
// Historical averages for dates without an available forecast
// ---------------------------------------------------------------------------

interface ArchiveDaily {
  time: string[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_sum: number[];
  wind_speed_10m_max: number[];
  weathercode: number[];
}

async function fetchHistoricalAverage(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string
): Promise<DayWeather[]> {
  const currentYear = new Date().getFullYear();
  const yearsBack = [1, 2, 3];

  const allYears = await Promise.all(
    yearsBack.map(async (offset): Promise<ArchiveDaily | null> => {
      const start = startDate.replace(/^\d{4}/, String(currentYear - offset));
      const end = endDate.replace(/^\d{4}/, String(currentYear - offset));

      const url =
        `https://archive-api.open-meteo.com/v1/archive` +
        `?latitude=${lat}&longitude=${lon}` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,weathercode` +
        `&start_date=${start}&end_date=${end}` +
        `&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch`;

      const res = await fetch(url, { next: { revalidate: 86400 } }); // cache 24h
      if (!res.ok) return null;

      const data = await res.json();
      return data.daily as ArchiveDaily | null;
    })
  );

  const validYears = allYears.filter(
    (d): d is ArchiveDaily => d !== null && d.time?.length > 0
  );
  if (validYears.length === 0) return [];

  const dayCount = validYears[0].time.length;
  const startParts = startDate.split("-");
  const baseDate = new Date(Date.UTC(Number(startParts[0]), Number(startParts[1]) - 1, Number(startParts[2])));

  return Array.from({ length: dayCount }, (_, i): DayWeather => {
    const avgHigh =
      validYears.reduce(
        (sum, y) => sum + (y.temperature_2m_max?.[i] ?? 0),
        0
      ) / validYears.length;
    const avgLow =
      validYears.reduce(
        (sum, y) => sum + (y.temperature_2m_min?.[i] ?? 0),
        0
      ) / validYears.length;
    const avgPrecip =
      validYears.reduce(
        (sum, y) => sum + (y.precipitation_sum?.[i] ?? 0),
        0
      ) / validYears.length;
    const avgWind =
      validYears.reduce(
        (sum, y) => sum + (y.wind_speed_10m_max?.[i] ?? 0),
        0
      ) / validYears.length;

    // Rain probability: % of years that had > 0.01 inches
    const rainDays = validYears.filter(
      (y) => (y.precipitation_sum?.[i] ?? 0) > 0.01
    ).length;
    const precipProb = Math.round((rainDays / validYears.length) * 100);

    // Most common weather code (mode)
    const codes = validYears.map((y) => y.weathercode?.[i] ?? 0);
    const modeCode =
      codes
        .sort(
          (a: number, b: number) =>
            codes.filter((v: number) => v === a).length -
            codes.filter((v: number) => v === b).length
        )
        .pop() ?? 0;

    const d = new Date(baseDate);
    d.setUTCDate(d.getUTCDate() + i);
    const dateStr = d.toISOString().split("T")[0];

    return {
      date: dateStr,
      highTemp: Math.round(avgHigh),
      lowTemp: Math.round(avgLow),
      precipProbability: precipProb,
      precipInches: Math.round(avgPrecip * 100) / 100,
      windSpeedMph: Math.round(avgWind),
      weatherCode: modeCode,
      source: "historical_avg" as const,
    };
  });
}

// ---------------------------------------------------------------------------
// Packing tips generator
// ---------------------------------------------------------------------------

function generatePackingTips(days: DayWeather[]): string[] {
  const tips: string[] = [];

  const avgHigh = days.reduce((s, d) => s + d.highTemp, 0) / days.length;
  const maxWind = Math.max(...days.map((d) => d.windSpeedMph));
  const rainyDays = days.filter((d) => (d.precipProbability ?? 0) > 40).length;
  const totalPrecip = days.reduce((s, d) => s + d.precipInches, 0);
  const hasSnow = days.some(
    (d) => d.weatherCode >= 71 && d.weatherCode <= 77
  );
  const hasThunderstorms = days.some((d) => d.weatherCode >= 95);
  const highestTemp = Math.max(...days.map((d) => d.highTemp));
  const lowestTemp = Math.min(...days.map((d) => d.lowTemp));

  // Temperature-based tips
  if (avgHigh >= 90) {
    tips.push(
      "🥵 Expect hot weather — pack lightweight, breathable clothing and stay hydrated"
    );
    tips.push(
      "🧴 Bring sunscreen (SPF 30+) and a hat for sun protection"
    );
  } else if (avgHigh >= 80) {
    tips.push(
      "☀️ Warm weather ahead — pack shorts, t-shirts, and light layers"
    );
    tips.push(
      "🧴 Sunscreen recommended — UV can be strong even on partly cloudy days"
    );
  } else if (avgHigh >= 65) {
    tips.push("🌤️ Mild temperatures — pack layers you can add or remove");
  } else if (avgHigh >= 50) {
    tips.push("🧥 Cool weather expected — bring a jacket and long pants");
  } else {
    tips.push(
      "🧣 Cold weather — pack warm layers, a heavy coat, and gloves"
    );
  }

  // Temperature swing
  if (highestTemp - lowestTemp > 30) {
    tips.push(
      "🌡️ Big temperature swings — dress in layers to handle " +
        lowestTemp +
        "°F lows and " +
        highestTemp +
        "°F highs"
    );
  }

  // Rain
  if (rainyDays >= days.length * 0.5) {
    tips.push(
      "☔ Rain is likely on most days — pack a rain jacket or umbrella"
    );
    tips.push("👟 Waterproof shoes recommended");
  } else if (rainyDays >= 2) {
    tips.push(
      "🌦️ Some rainy days expected — bring a compact umbrella or rain jacket"
    );
  }

  if (totalPrecip > 2) {
    tips.push(
      "💧 Heavy rainfall expected — waterproof bag or dry sack for electronics"
    );
  }

  // Wind
  if (maxWind >= 25) {
    tips.push(
      "💨 Strong winds expected — secure loose items and bring a windbreaker"
    );
  } else if (maxWind >= 15) {
    tips.push(
      "🍃 Breezy conditions — a light windbreaker could be handy"
    );
  }

  // Snow
  if (hasSnow) {
    tips.push("❄️ Snow is possible — pack warm, waterproof boots");
  }

  // Thunderstorms
  if (hasThunderstorms) {
    tips.push(
      "⛈️ Thunderstorms possible — plan indoor alternatives and check forecasts daily"
    );
  }

  // Ensure at least 2 tips
  if (tips.length < 2) {
    tips.push(
      "👍 Weather looks comfortable — standard packing should be fine"
    );
  }

  return tips;
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export async function getWeatherForTrip(
  destination: string,
  startDate: string,
  endDate: string
): Promise<WeatherData | null> {
  try {
    const geo = await geocodeDestination(destination);
    if (!geo) return null;

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: geo.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (endDate < today) {
      const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${geo.latitude}&longitude=${geo.longitude}&start_date=${startDate}&end_date=${endDate}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,weathercode&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch`;
      const response = await fetch(url, { next: { revalidate: 86400 } });
      if (!response.ok) return null;
      const { daily: d } = await response.json();
      if (!d?.time?.length) return null;
      const days: DayWeather[] = d.time.map((date: string, i: number) => ({ date, highTemp: Math.round(d.temperature_2m_max[i]), lowTemp: Math.round(d.temperature_2m_min[i]), precipProbability: null, precipInches: d.precipitation_sum[i], windSpeedMph: Math.round(d.wind_speed_10m_max[i]), weatherCode: d.weathercode[i], source: 'historical_actual' }));
      return { days, destination, latitude: geo.latitude, longitude: geo.longitude, source: 'historical_actual', locationName: `${geo.name}, ${geo.country}`, timezone: geo.timezone, retrievedAt: new Date().toISOString(), missingDates: [], packingTips: generatePackingTips(days) };
    }

    const forecast = await fetchForecast(geo.latitude, geo.longitude, startDate, endDate, geo.timezone);
    const expected: string[] = [];
    for (const date = new Date(startDate + 'T00:00:00Z'); date.toISOString().slice(0, 10) <= endDate; date.setUTCDate(date.getUTCDate() + 1)) {
      expected.push(date.toISOString().slice(0, 10));
      if (expected.length > 366) return null;
    }
    const forecastByDate = new Map(forecast.map(day => [day.date, day]));
    const missing = expected.filter(date => !forecastByDate.has(date));
    let history: DayWeather[] = [];
    if (missing.length) {
      try { history = await fetchHistoricalAverage(geo.latitude, geo.longitude, missing[0], missing[missing.length - 1]); } catch { /* Keep available forecast if archive is unavailable. */ }
    }
    const historyByDate = new Map(history.map(day => [day.date, day]));
    const days = expected.flatMap(date => {
      const day = forecastByDate.get(date) ?? historyByDate.get(date);
      return day ? [day] : [];
    });
    const hasForecast = days.some(day => day.source === 'forecast');
    const hasHistory = days.some(day => day.source === 'historical_avg');
    const source = hasForecast && hasHistory ? 'mixed' : hasForecast ? 'forecast' : 'historical_avg';

    if (days.length === 0) return null;

    const packingTips = generatePackingTips(days);

    return {
      days,
      destination,
      latitude: geo.latitude,
      longitude: geo.longitude,
      source,
      locationName: `${geo.name}, ${geo.country}`,
      timezone: geo.timezone,
      retrievedAt: new Date().toISOString(),
      missingDates: expected.filter(date => !days.some(day => day.date === date)),
      packingTips,
    };
  } catch {
    return null;
  }
}
