import type {
  CatalogShortlist,
  CustomAssetSpec,
  ScenePlan,
  ScenePlanScene,
  ScenePlanSubstitution,
  ScriptToVideoOptions,
  TimeOfDay,
  WeatherType
} from './types';

/**
 * Simple language detector covering English, Hindi (Devanagari), and Hinglish.
 */
export function detectLanguage(text: string): string {
  if (/[\u0900-\u097f]/.test(text)) return 'hi';
  const hinglishMarkers = /\b(hai|hain|tha|the|ke|ki|ka|aur|mein|raat|aag|bhaag|kood|gaddha|ek|do|log)\b/i;
  if (hinglishMarkers.test(text)) return 'hinglish';
  return 'en';
}

/**
 * Split a script into narrative beats/scenes using sentences, conjunctions,
 * and time/location transitions.
 */
export function splitIntoBeats(script: string, options: ScriptToVideoOptions): string[] {
  const normalized = script.replace(/\r\n/g, '\n').trim();
  const rawSentences = normalized
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let beats: string[] = [];
  for (const s of rawSentences) {
    // Split dramatic causal clauses so short 1-sentence prompts still yield 3 vivid scenes
    if (rawSentences.length === 1) {
      const clauses = s
        .split(/\b(?:because|while|and then|then|suddenly|after that|meanwhile|and\s+(?=jumps?|lands?|falls?|runs?)|lekin|phir|kyunki)\b/i)
        .map((c) => c.trim())
        .filter((c) => c.length > 3);
      if (clauses.length >= 2) {
        beats.push(...clauses);
        continue;
      }
      // Still split a single compound sentence into intro / action / ending beats
      const words = s.split(/\s+/);
      if (words.length >= 9) {
        const t = Math.ceil(words.length / 3);
        beats = [
          words.slice(0, t).join(' '),
          words.slice(t, t * 2).join(' '),
          words.slice(t * 2).join(' ')
        ];
        continue;
      }
    }
    beats.push(s);
  }

  if (options.sceneCountMode === 'fixed' && options.fixedSceneCount >= 1) {
    const target = Math.min(20, options.fixedSceneCount);
    while (beats.length < target && beats.length > 0) {
      beats.push(beats[beats.length - 1]!);
    }
    if (beats.length > target) {
      beats = beats.slice(0, target);
    }
  }

  return beats.length > 0 ? beats : [normalized || 'Welcome to VidCast!'];
}

function inferCount(text: string): number {
  const lower = text.toLowerCase();
  if (/\b(two|2|do|pair|both|couple)\b/.test(lower)) return 2;
  if (/\b(three|3|teen)\b/.test(lower)) return 3;
  if (/\b(four|4|char|several|crowd)\b/.test(lower)) return 4;
  return 1;
}

function inferTimeOfDay(text: string): TimeOfDay {
  const lower = text.toLowerCase();
  if (/\b(night|midnight|raat|dark|moon|late night)\b/.test(lower)) return 'night';
  if (/\b(sunset|evening|dusk|shaam)\b/.test(lower)) return 'sunset';
  if (/\b(dawn|morning|subah|sunrise)\b/.test(lower)) return 'dawn';
  if (/\b(office|hospital|classroom|school|kitchen|room|inside|indoor)\b/.test(lower)) return 'indoor';
  return 'day';
}

function inferWeather(text: string): WeatherType {
  const lower = text.toLowerCase();
  if (/\b(rain|raining|baarish|storm|thunder)\b/.test(lower)) return 'rain';
  if (/\b(snow|winter|barf|blizzard)\b/.test(lower)) return 'snow';
  if (/\b(fog|mist|kohra)\b/.test(lower)) return 'fog';
  return 'none';
}

function inferCharacterId(text: string, shortlist: CatalogShortlist): string {
  const lower = text.toLowerCase();
  const pick = (needle: string): string | undefined =>
    shortlist.characters.find((c) => c.id.includes(needle) || c.tags.some((t) => t.includes(needle)))?.id;

  if (/\b(worker|workers|builder|majdoor|mazdoor|construction|labour)\b/.test(lower)) {
    return pick('construction') ?? pick('engineer') ?? shortlist.characters[0]?.id ?? 'construction_worker';
  }
  if (/\b(doctor|daktar|hospital|medical|patient|surgeon)\b/.test(lower)) {
    return pick('doctor') ?? shortlist.characters[0]?.id ?? 'doctor';
  }
  if (/\b(engineer|blueprint|site)\b/.test(lower)) {
    return pick('engineer') ?? shortlist.characters[0]?.id ?? 'engineer';
  }
  if (/\b(teacher|school|class|student|shikshak|professor)\b/.test(lower)) {
    return pick('teacher') ?? shortlist.characters[0]?.id ?? 'teacher';
  }
  if (/\b(lawyer|court|judge|attorney|vakil)\b/.test(lower)) {
    return pick('lawyer') ?? shortlist.characters[0]?.id ?? 'lawyer';
  }
  return shortlist.characters[0]?.id ?? 'doctor';
}

function inferAnimationId(text: string, shortlist: CatalogShortlist): string {
  const lower = text.toLowerCase();
  const find = (keywords: string[]) =>
    shortlist.animations.find((a) => keywords.some((k) => a.id.includes(k)))?.id;

  if (/\b(panic|scared|afraid|alarm|emergency|scream|terrified|dar|ghabra)\b/.test(lower)) {
    return find(['panic', 'surprised', 'run']) ?? 'panic';
  }
  if (/\b(jump|jumped|leap|kood|koode|hop)\b/.test(lower)) {
    return find(['jump', 'hop']) ?? 'jump';
  }
  if (/\b(run|running|flee|escape|bhaag|bhage|sprint)\b/.test(lower)) {
    return find(['run', 'panic', 'sprint', 'jog']) ?? 'run';
  }
  if (/\b(walk|walking|stroll|chal|chale)\b/.test(lower)) {
    return find(['walk']) ?? 'walk';
  }
  if (/\b(wave|hello|hi|bye|namaste)\b/.test(lower)) {
    return find(['wave']) ?? 'wave';
  }
  if (/\b(celebrate|happy|won|yay|khush|cheer)\b/.test(lower)) {
    return find(['celebrate', 'clap', 'jump']) ?? 'celebrate';
  }
  if (/\b(sad|cry|wept|rona|scared|afraid)\b/.test(lower)) {
    return find(['sad', 'cry', 'surprised']) ?? 'sad';
  }
  if (/\b(work|build|fix|hammer|type|write)\b/.test(lower)) {
    return find(['work_hammer', 'work_typing', 'work']) ?? 'work_typing';
  }
  if (/\b(talk|say|said|speak|explain|bol|bola)\b/.test(lower)) {
    return find(['talk']) ?? 'talk';
  }
  return shortlist.animations[0]?.id ?? 'idle';
}

function pickBackground(
  text: string,
  timeOfDay: TimeOfDay,
  weather: WeatherType,
  shortlist: CatalogShortlist
): { id: string; animated: boolean } {
  const lower = text.toLowerCase();
  const find = (words: string[]) =>
    shortlist.backgrounds.find((b) =>
      words.some((w) => b.id.toLowerCase().includes(w) || b.tags.some((t) => t.toLowerCase().includes(w)))
    );

  if (weather === 'rain') {
    const rainy = find(['rainy_street', 'rain']);
    if (rainy) return { id: rainy.id, animated: true };
  }
  if (timeOfDay === 'night') {
    const night = find(['night', 'rainy_street', 'scrolling_city', 'city']);
    if (night) return { id: night.id, animated: night.id.includes('scroll') || night.id.includes('rain') || night.id.includes('parallax') };
  }
  if (/\b(fire|building|city|street|road|imarat|town)\b/.test(lower)) {
    const city = find(['scrolling_city', 'city_street', 'city']);
    if (city) return { id: city.id, animated: city.id.includes('scroll') || city.id.includes('parallax') };
  }
  if (/\b(hospital|clinic|doctor|patient)\b/.test(lower)) {
    const h = find(['hospital']);
    if (h) return { id: h.id, animated: false };
  }
  if (/\b(school|class|teacher|student)\b/.test(lower)) {
    const s = find(['classroom', 'school']);
    if (s) return { id: s.id, animated: false };
  }
  if (/\b(office|work|meeting|laptop)\b/.test(lower)) {
    const o = find(['office']);
    if (o) return { id: o.id, animated: false };
  }
  if (/\b(forest|tree|jungle|park)\b/.test(lower)) {
    const f = find(['passing_forest', 'forest', 'park']);
    if (f) return { id: f.id, animated: f.id.includes('passing') || f.id.includes('parallax') };
  }

  const first = shortlist.backgrounds[0];
  return { id: first?.id ?? 'scrolling_city', animated: Boolean(first?.id.includes('scroll') || first?.id.includes('passing')) };
}

/**
 * Deterministic offline rule-based planner.
 * Always succeeds, requires zero network calls, and serves as the final fallback.
 */
export function runRuleBasedPlanner(
  script: string,
  options: ScriptToVideoOptions,
  shortlist: CatalogShortlist
): ScenePlan {
  const fullText = script.trim();
  const language = options.language === 'auto' ? detectLanguage(fullText) : options.language;
  const beats = splitIntoBeats(fullText, options);
  const globalTime = inferTimeOfDay(fullText);
  const globalWeather = inferWeather(fullText);
  const globalCharId = inferCharacterId(fullText, shortlist);
  const globalCount = inferCount(fullText);
  const isDramatic =
    options.style === 'dramatic' || /\b(fire|aag|alarm|jump|panic|crash|emergency|danger|explode)\b/i.test(fullText);

  const perSceneDur = Math.max(
    3.0,
    Math.min(10.0, options.targetDurationSec / Math.max(1, beats.length))
  );

  const allSubs: ScenePlanSubstitution[] = [];
  const customAssetsMap = new Map<string, CustomAssetSpec>();
  const scenes: ScenePlanScene[] = beats.map((beat, idx) => {
    const sceneId = `scene_${idx + 1}`;
    const sceneSubs: ScenePlanSubstitution[] = [];
    const wordCount = beat.split(/\s+/).filter(Boolean).length;
    const durationSec = Number(Math.max(perSceneDur, wordCount * 0.42 + 1.5).toFixed(1));
    const timeOfDay = inferTimeOfDay(beat) !== 'day' ? inferTimeOfDay(beat) : globalTime;
    const weather = inferWeather(beat) !== 'none' ? inferWeather(beat) : globalWeather;
    const bg = pickBackground(beat, timeOfDay, weather, shortlist);

    const lowerBeat = beat.toLowerCase();
    const lowerAll = `${beat} ${fullText}`.toLowerCase();
    const mentionsVehiclesOnly =
      /\b(car|cars|truck|bus|helicopter|plane)\b/.test(lowerAll) &&
      !/\b(worker|doctor|teacher|lawyer|engineer|man|woman|guy|person|people|boy|girl|driver)\b/.test(
        lowerAll
      );

    const charId = inferCharacterId(beat, shortlist) || globalCharId;
    const charCount = Math.max(inferCount(beat), idx === 0 || beats.length > 1 ? globalCount : 1);
    const animId = inferAnimationId(beat, shortlist);

    const elements: ScenePlanScene['elements'] = [];

    // Handle cars / stunts / jumps / ramps / helicopters cleanly
    if (/\b(car|cars|vehicle|race|speeding)\b/.test(lowerAll)) {
      const carCount = /\b(two|2|both|couple)\b/.test(lowerAll) ? 2 : 1;
      const carEl = shortlist.elements.find((e) => e.id === 'car');
      const isJumpBeat = /\b(jump|jumps|fly|above|ramp|air|lands)\b/.test(lowerBeat);
      const isLandingBeat = /\b(lands|land|landed)\b/.test(lowerBeat) && !/\b(jump|jumps|ramp)\b/.test(lowerBeat);
      const carId = carEl?.id ?? 'custom_car';
      if (!carEl && !customAssetsMap.has(carId)) {
        customAssetsMap.set(carId, {
          id: carId,
          kind: 'element',
          name: 'Race Car',
          shape: 'car',
          primaryColor: '#EF4444'
        });
      }
      elements.push({
        id: carId,
        count: carCount,
        layer: 'ground',
        position: 'left',
        animation: null,
        motion: isJumpBeat
          ? {
              fromX: 140,
              fromY: 545,
              toX: 1120,
              toY: 545,
              arcHeight: 350,
              jumpStartT: 0.22,
              jumpEndT: 0.80,
              startSec: 0,
              durationSec
            }
          : isLandingBeat
          ? { fromX: 380, fromY: 545, toX: 1180, toY: 545, arcHeight: 0, startSec: 0, durationSec }
          : { fromX: 80, fromY: 545, toX: 720, toY: 545, arcHeight: 0, startSec: 0, durationSec }
      });
    }

    if (/\b(ramp|bridge|slope)\b/.test(lowerAll)) {
      const rampId = 'custom_ramp';
      if (!customAssetsMap.has(rampId)) {
        customAssetsMap.set(rampId, {
          id: rampId,
          kind: 'element',
          name: 'Stunt Ramp',
          shape: 'ramp',
          primaryColor: '#F97316',
          secondaryColor: '#FACC15'
        });
      }
      elements.push({ id: rampId, count: 1, layer: 'ground', position: 'left', animation: null });
    }

    if (/\b(helicopter|chopper)\b/.test(lowerAll)) {
      const heliId = 'custom_helicopter';
      if (!customAssetsMap.has(heliId)) {
        customAssetsMap.set(heliId, {
          id: heliId,
          kind: 'element',
          name: 'Helicopter',
          shape: 'helicopter',
          primaryColor: '#EF4444',
          secondaryColor: '#BAE6FD'
        });
      }
      elements.push({
        id: heliId,
        count: 1,
        layer: 'midground',
        position: 'center',
        animation: 'float'
      });
    }

    if (/\b(fire|aag|burning|smoke|flame)\b/.test(lowerAll)) {
      const fireEl = shortlist.elements.find((e) =>
        /fire|warning|flame|smoke|explosion/.test(e.id.toLowerCase())
      );
      if (fireEl) {
        elements.push({ id: fireEl.id, count: 1, layer: 'foreground', position: 'right', animation: 'shake' });
      } else {
        const fireId = 'custom_fire';
        if (!customAssetsMap.has(fireId)) {
          customAssetsMap.set(fireId, {
            id: fireId,
            kind: 'element',
            name: 'Fire Flames',
            shape: 'fire',
            primaryColor: '#F97316',
            secondaryColor: '#FACC15'
          });
        }
        elements.push({ id: fireId, count: 1, layer: 'foreground', position: 'right', animation: 'shake' });
      }
    }

    if (/\b(building|imarat|office|house|tower)\b/.test(lowerAll)) {
      const bEl = shortlist.elements.find((e) => /building|house|office/.test(e.id.toLowerCase()));
      if (bEl) {
        elements.push({ id: bEl.id, count: 1, layer: 'midground', position: 'right', animation: null });
      }
    }

    if (/\b(ditch|hole|pit|gaddha)\b/.test(lowerAll)) {
      const ditchEl = shortlist.elements.find((e) => /ditch|hole|pit|rock|cone/.test(e.id.toLowerCase()));
      if (ditchEl) {
        if (!/ditch|hole|pit/.test(ditchEl.id.toLowerCase())) {
          sceneSubs.push({
            kind: 'element',
            requestedId: 'ditch',
            usedId: ditchEl.id,
            reason: 'No dedicated ditch element in current catalog; substituted closest ground obstacle.',
            sceneId
          });
        }
        elements.push({ id: ditchEl.id, count: 1, layer: 'ground', position: 'center', animation: null });
      }
    }

    const characters: ScenePlanScene['characters'] = mentionsVehiclesOnly
      ? []
      : [
          {
            id: charId,
            count: charCount,
            role: charId.replace(/_/g, ' '),
            position: charCount > 1 ? 'left' : 'center',
            facing: 'right',
            outfitVariant: 'classic'
          }
        ];

    const actions: ScenePlanScene['actions'] = [];
    for (let c = 0; c < characters.reduce((s, ch) => s + ch.count, 0); c++) {
      actions.push({
        actorRef: `actor_${c}`,
        animationId: animId,
        startSec: 0,
        durationSec,
        loop: true
      });
    }

    const sfx: ScenePlanScene['sfx'] = [];
    if (/\b(fire|aag|alarm|siren|emergency)\b/.test(lowerAll) && shortlist.sfx.length > 0) {
      const alarm = shortlist.sfx.find((s) => /alarm|chime|siren|fire/.test(s.id.toLowerCase())) ?? shortlist.sfx[0]!;
      sfx.push({ id: alarm.id, startSec: 0.2, volume: 0.7 });
    }

    const transitionId =
      shortlist.transitions.find((t) =>
        isDramatic ? /push|slide|zoom|fade/.test(t.id) : /cross_dissolve|fade/.test(t.id)
      )?.id ?? shortlist.transitions[0]?.id ?? 'fade';

    allSubs.push(...sceneSubs);

    return {
      id: sceneId,
      summary: beat,
      durationSec,
      background: {
        id: bg.id,
        timeOfDay,
        weather,
        animated: bg.animated
      },
      characters,
      elements,
      actions,
      speech: [],
      caption: {
        text: beat,
        startSec: 0.2,
        durationSec: Math.max(1.5, durationSec - 0.3)
      },
      narration: { text: beat },
      sfx,
      music: {
        id: options.musicEnabled ? shortlist.music[0]?.id : undefined,
        volume: options.musicEnabled ? 0.22 : 0
      },
      camera: {
        type: isDramatic ? 'shake' : 'none',
        intensity: isDramatic ? 0.5 : 0,
        startSec: 0.2,
        durationSec: isDramatic ? Math.min(1.5, durationSec * 0.4) : 0
      },
      transitionToNext: {
        id: transitionId,
        durationSec: 0.6
      },
      substitutions: sceneSubs
    };
  });

  const totalDurationSec = Number(scenes.reduce((s, x) => s + x.durationSec, 0).toFixed(2));
  const titleWords = fullText.split(/\s+/).slice(0, 5).join(' ');

  return {
    title: titleWords ? `${titleWords}...` : 'Generated Story',
    language,
    aspectRatio: options.aspectRatio,
    totalDurationSec,
    providerUsed: 'offline-rule-based',
    substitutions: allSubs,
    customAssets: Array.from(customAssetsMap.values()),
    scenes
  };
}
