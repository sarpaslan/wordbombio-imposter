import type { Words } from "@wordbombio/sdk";
import type { Secret } from "./table.js";
import { TOPICS } from "./tuning.js";
import { shuffled } from "./util.js";

export class SecretDeck {
  private readonly topics = new Map<string, string[]>();

  constructor(private readonly words: Words) {}

  async draw(language: string, used: readonly string[], lastTopic: string | null): Promise<Secret | null> {
    const topics = await this.topicsFor(language);
    if (!topics) return null;
    if (!topics.length) {
      const word = await this.pick(language, undefined, used);
      return word ? { word, topic: null } : null;
    }
    const fresh = topics.filter((topic) => topic !== lastTopic);
    for (const topic of shuffled(fresh.length ? fresh : topics).slice(0, TOPICS.TRIES)) {
      const word = await this.pick(language, topic, used);
      if (word) return { word, topic };
    }
    return null;
  }

  private async topicsFor(language: string): Promise<string[] | null> {
    const known = this.topics.get(language);
    if (known) return known;
    try {
      const info = await this.words.info(language);
      const topics = info.categories.filter((c) => c.size >= TOPICS.MIN_SIZE && !TOPICS.SKIP.has(c.id)).map((c) => c.id);
      this.topics.set(language, topics);
      return topics;
    } catch (e) {
      console.error(`[imposter] could not load ${language} categories:`, e);
      return null;
    }
  }

  private async pick(language: string, category: string | undefined, used: readonly string[]): Promise<string | null> {
    const query = { language, category, plain: true, length: TOPICS.LENGTH, exclude: used };
    try {
      return (await this.words.pick({ ...query, common: true })) ?? (await this.words.pick(query));
    } catch (e) {
      console.error(`[imposter] could not pick a ${language} word:`, e);
      return null;
    }
  }
}
