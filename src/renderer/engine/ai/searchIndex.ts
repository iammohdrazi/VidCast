import type { AssetLibrary } from '../../types';
import type { CatalogShortlist } from './types';

export interface SearchableItem {
  id: string;
  name: string;
  kind: 'character' | 'element' | 'background' | 'animation' | 'elementAnimation' | 'sfx' | 'music' | 'transition';
  category: string;
  tags: string[];
  tokens: string[];
}

/**
 * Bilingual synonym map (English + common Hindi / Hinglish terms) so retrieval
 * understands multilingual scripts without needing a cloud embedding model.
 */
const SYNONYMS: Record<string, string[]> = {
  worker: ['construction_worker', 'builder', 'labour', 'majdoor', 'kaamgar', 'engineer'],
  workers: ['construction_worker', 'builder', 'majdoor', 'team', 'trade'],
  mazdoor: ['construction_worker', 'worker', 'builder'],
  doctor: ['doctor', 'nurse', 'medical', 'hospital', 'daktar', 'chikitsak'],
  daktar: ['doctor', 'medical', 'hospital'],
  teacher: ['teacher', 'school', 'classroom', 'shikshak', 'padhai'],
  police: ['police_officer', 'cop', 'siren', 'thana'],
  fire: ['fire', 'flame', 'smoke', 'aag', 'burning', 'firefighter', 'alarm', 'warning'],
  aag: ['fire', 'smoke', 'warning', 'alarm', 'firefighter'],
  building: ['building', 'office', 'house', 'imarat', 'makan', 'city'],
  imarat: ['building', 'city', 'office'],
  ditch: ['ditch', 'hole', 'pit', 'gaddha', 'rock', 'cone', 'construction'],
  gaddha: ['ditch', 'hole', 'pit', 'road', 'rock'],
  night: ['night', 'raat', 'dark', 'moon', 'midnight', 'evening'],
  raat: ['night', 'moon', 'dark', 'rainy_street'],
  run: ['run', 'panic', 'sprint', 'bhaag', 'bhage', 'escape', 'fast'],
  bhaag: ['run', 'sprint', 'jog', 'walk'],
  bhage: ['run', 'sprint', 'jog'],
  jump: ['jump', 'leap', 'kood', 'koode', 'hop', 'bounce'],
  kood: ['jump', 'hop', 'bounce'],
  koode: ['jump', 'hop', 'bounce'],
  walk: ['walk', 'chal', 'chale', 'stroll', 'move'],
  chal: ['walk', 'stroll'],
  talk: ['talk', 'speak', 'say', 'bol', 'bola', 'chat', 'explain'],
  cry: ['sad', 'cry', 'rona', 'tear'],
  happy: ['celebrate', 'laugh', 'smile', 'khush', 'dance'],
  khush: ['celebrate', 'laugh', 'dance'],
  car: ['car', 'vehicle', 'gaadi', 'road', 'bus', 'truck'],
  gaadi: ['car', 'bus', 'truck', 'vehicle'],
  rain: ['rain', 'baarish', 'storm', 'wet', 'rainy_street'],
  baarish: ['rain', 'rainy_street', 'cloud'],
  alarm: ['alarm', 'siren', 'warning', 'chime', 'bell', 'alert'],
  school: ['classroom', 'school', 'book', 'teacher', 'whiteboard'],
  hospital: ['hospital', 'hospital_bed', 'doctor', 'nurse'],
  office: ['office', 'desk', 'computer', 'businessperson']
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 2);
}

function expandTokens(rawTokens: string[]): string[] {
  const expanded = new Set<string>();
  for (const tok of rawTokens) {
    expanded.add(tok);
    const syns = SYNONYMS[tok];
    if (syns) {
      for (const s of syns) expanded.add(s.toLowerCase());
    }
  }
  return Array.from(expanded);
}

export class CatalogSearchIndex {
  private items: SearchableItem[] = [];

  constructor(library: AssetLibrary) {
    for (const c of library.characters) {
      this.items.push({
        id: c.id,
        name: c.name,
        kind: 'character',
        category: c.category,
        tags: c.tags,
        tokens: tokenize(`${c.id} ${c.name} ${c.category} ${c.tags.join(' ')} ${c.description}`)
      });
    }
    for (const e of library.elements) {
      this.items.push({
        id: e.id,
        name: e.name,
        kind: 'element',
        category: e.category,
        tags: e.tags,
        tokens: tokenize(`${e.id} ${e.name} ${e.category} ${e.tags.join(' ')}`)
      });
    }
    for (const b of library.backgrounds) {
      this.items.push({
        id: b.id,
        name: b.name,
        kind: 'background',
        category: b.category,
        tags: b.tags,
        tokens: tokenize(`${b.id} ${b.name} ${b.category} ${b.type} ${b.weather ?? ''} ${b.tags.join(' ')}`)
      });
    }
    for (const a of Object.values(library.characterAnimations)) {
      this.items.push({
        id: a.id,
        name: a.name,
        kind: 'animation',
        category: a.category,
        tags: [a.category, a.id, Object.prototype.hasOwnProperty.call(a, 'locomotion') ? 'walk move scroll' : ''],
        tokens: tokenize(`${a.id} ${a.name} ${a.category}`)
      });
    }
    for (const ea of Object.values(library.elementAnimations)) {
      this.items.push({
        id: ea.id,
        name: ea.name,
        kind: 'elementAnimation',
        category: 'element',
        tags: [ea.id],
        tokens: tokenize(`${ea.id} ${ea.name}`)
      });
    }
    for (const t of library.transitions) {
      this.items.push({
        id: t.id,
        name: t.name,
        kind: 'transition',
        category: 'transition',
        tags: [t.effect, t.id],
        tokens: tokenize(`${t.id} ${t.name} ${t.effect}`)
      });
    }

    // Built-in SFX / Music fallbacks if none loaded in memory
    this.items.push(
      { id: 'pop', name: 'Pop SFX', kind: 'sfx', category: 'sfx', tags: ['pop', 'bubble', 'ui'], tokens: ['pop', 'bubble', 'sfx'] },
      { id: 'chime', name: 'Chime / Alarm SFX', kind: 'sfx', category: 'sfx', tags: ['chime', 'alarm', 'bell', 'alert', 'siren'], tokens: ['chime', 'alarm', 'bell', 'alert', 'siren', 'fire'] },
      { id: 'soft_loop', name: 'Soft Explainer Loop', kind: 'music', category: 'music', tags: ['calm', 'educational', 'loop'], tokens: ['calm', 'music', 'loop', 'soft'] }
    );
  }

  query(kind: SearchableItem['kind'], text: string, limit = 15): SearchableItem[] {
    const queryTokens = expandTokens(tokenize(text));
    const pool = this.items.filter((it) => it.kind === kind);
    if (pool.length <= limit) return pool;

    const scored = pool.map((item) => {
      let score = 0;
      const idLower = item.id.toLowerCase();
      const nameLower = item.name.toLowerCase();
      for (const qt of queryTokens) {
        if (idLower === qt) score += 10;
        else if (idLower.includes(qt)) score += 6;
        if (nameLower.includes(qt)) score += 4;
        for (const t of item.tokens) {
          if (t === qt) score += 3;
          else if (t.includes(qt) || qt.includes(t)) score += 1;
        }
      }
      return { item, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map((s) => s.item);
  }

  buildShortlist(sceneText: string, perCategory = 15): CatalogShortlist {
    const mapSimple = (list: SearchableItem[]) =>
      list.map((it) => ({ id: it.id, name: it.name, tags: it.tags.slice(0, 8) }));

    const coreAnimIds = ['panic', 'run', 'walk', 'jump', 'talk', 'wave', 'surprised', 'celebrate', 'sad', 'laugh'];
    const queriedAnims = this.query('animation', sceneText, perCategory);
    const seenAnims = new Set(queriedAnims.map((a) => a.id));
    for (const cid of coreAnimIds) {
      if (!seenAnims.has(cid)) {
        const found = this.items.find((it) => it.kind === 'animation' && it.id === cid);
        if (found) {
          queriedAnims.push(found);
          seenAnims.add(cid);
        }
      }
    }

    return {
      characters: mapSimple(this.query('character', sceneText, perCategory)),
      elements: mapSimple(this.query('element', sceneText, perCategory)),
      backgrounds: mapSimple(this.query('background', sceneText, perCategory)),
      animations: mapSimple(queriedAnims),
      elementAnimations: mapSimple(this.query('elementAnimation', sceneText, Math.min(10, perCategory))),
      sfx: mapSimple(this.query('sfx', sceneText, perCategory)),
      music: mapSimple(this.query('music', sceneText, 6)),
      transitions: mapSimple(this.query('transition', sceneText, 10))
    };
  }
}
