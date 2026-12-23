import type { ModelId, ResponseOf } from "@/lib/api/models";

/**
 * What a run says about its page's question, per model. The first sentence picks up the
 * question's own words and is true of this run's numbers; the next one or two say why. Null when
 * the numbers support no plain sentence.
 */
export type Answers = { [K in ModelId]?: (r: ResponseOf[K]) => string | null };
