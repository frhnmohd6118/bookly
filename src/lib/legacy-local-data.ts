import { GENRES, isPostType, type ReaderPost } from "@/lib/bookly-data";

export const LEGACY_STORAGE_KEY = "bookly-prototype-v1";
export const LEGACY_POST_RECOVERY_KEY = `${LEGACY_STORAGE_KEY}-post-recovery`;

export type LegacySnapshot = {
  hasData: boolean;
  savedBookIds: string[];
  interests: string[];
  authoredPosts: ReaderPost[];
  invalidEntryCount: number;
  readError: boolean;
  raw: Record<string, string | null>;
};

const EMPTY_SNAPSHOT: LegacySnapshot = {
  hasData: false,
  savedBookIds: [],
  interests: [],
  authoredPosts: [],
  invalidEntryCount: 0,
  readError: false,
  raw: {},
};

export function readLegacyLocalData(): LegacySnapshot {
  try {
    const raw = {
      [LEGACY_STORAGE_KEY]: window.localStorage.getItem(LEGACY_STORAGE_KEY),
      [LEGACY_POST_RECOVERY_KEY]: window.localStorage.getItem(
        LEGACY_POST_RECOVERY_KEY,
      ),
    };
    const snapshot: LegacySnapshot = {
      ...EMPTY_SNAPSHOT,
      hasData: Object.values(raw).some((value) => value !== null),
      raw,
    };
    const values: unknown[] = [];

    if (raw[LEGACY_STORAGE_KEY]) {
      const saved = parseStoredValue(raw[LEGACY_STORAGE_KEY]);
      if (saved.ok && isRecord(saved.value)) {
        const data = saved.value;
        if (Array.isArray(data.savedBookIds)) {
          snapshot.savedBookIds = data.savedBookIds.filter(
            (id): id is string => typeof id === "string",
          );
          snapshot.invalidEntryCount +=
            data.savedBookIds.length - snapshot.savedBookIds.length;
        } else if (data.savedBookIds !== undefined) {
          snapshot.invalidEntryCount += 1;
        }
        if (Array.isArray(data.interests)) {
          snapshot.interests = data.interests.filter(
            (genre): genre is string =>
              typeof genre === "string" &&
              GENRES.some((knownGenre) => genre === knownGenre),
          );
          snapshot.invalidEntryCount +=
            data.interests.length - snapshot.interests.length;
        } else if (data.interests !== undefined) {
          snapshot.invalidEntryCount += 1;
        }
        if (Array.isArray(data.posts)) values.push(data.posts);
        else if (data.posts !== undefined) snapshot.invalidEntryCount += 1;
      } else {
        snapshot.invalidEntryCount += 1;
      }
    }

    if (raw[LEGACY_POST_RECOVERY_KEY]) {
      const recovery = parseStoredValue(raw[LEGACY_POST_RECOVERY_KEY]);
      if (recovery.ok && Array.isArray(recovery.value)) {
        values.push(recovery.value);
      }
      else snapshot.invalidEntryCount += 1;
    }

    const candidates = new Map<string, ReaderPost>();
    for (const value of values) {
      collectAuthoredPosts(value, candidates, snapshot);
    }
    snapshot.authoredPosts = [...candidates.values()];
    return snapshot;
  } catch (error) {
    console.error("Could not inspect Bookly's previous browser storage.", error);
    return { ...EMPTY_SNAPSHOT, hasData: true, readError: true };
  }
}

export function downloadLegacyBackup(snapshot: LegacySnapshot) {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          warning:
            "This is a read-only backup of the original Bookly browser storage. It was not deleted or changed.",
          entries: snapshot.raw,
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "bookly-local-backup.json";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function parseStoredValue(value: string | null) {
  if (value === null) return { ok: true as const, value: null };
  try {
    return { ok: true as const, value: JSON.parse(value) as unknown };
  } catch {
    return { ok: false as const, value: null };
  }
}

function collectAuthoredPosts(
  value: unknown,
  candidates: Map<string, ReaderPost>,
  snapshot: LegacySnapshot,
) {
  if (!Array.isArray(value)) return;
  for (const item of value) {
    if (Array.isArray(item)) {
      collectAuthoredPosts(item, candidates, snapshot);
      continue;
    }
    if (!isRecord(item)) {
      snapshot.invalidEntryCount += 1;
      continue;
    }
    if (item.userId !== "you" || item.isDemo !== false) continue;

    if (
      typeof item.id !== "string" ||
      typeof item.bookId !== "string" ||
      !isPostType(item.type) ||
      typeof item.content !== "string" ||
      item.content.trim().length < 20 ||
      item.content.trim().length > 280 ||
      !Array.isArray(item.tags) ||
      item.tags.length > 5 ||
      item.tags.some(
        (tag) =>
          typeof tag !== "string" ||
          tag.trim().length < 1 ||
          tag.trim().length > 24,
      )
    ) {
      snapshot.invalidEntryCount += 1;
      continue;
    }

    candidates.set(item.id, {
      id: item.id,
      userId: "you",
      bookId: item.bookId,
      type: item.type,
      content: item.content.trim(),
      tags: item.tags.map((tag: string) => tag.trim().replace(/^#/, "")),
      createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
      isDemo: false,
    });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
