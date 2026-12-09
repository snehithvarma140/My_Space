import crypto from 'node:crypto';
import type { Database } from '../db/connection.ts';
import { resolveYouTubeKey } from './ai/provider.ts';

export interface DiscoveredResource {
  id: string;
  kind: 'youtube' | 'podcast' | 'search';
  title: string;
  sourceName: string;
  hostOrGuest?: string;
  url: string;
  duration?: string;
  publishedAt?: string;
  summary: string;
  relevanceExplanation: string;
  verificationStatus: 'verified_live' | 'search_link' | 'curated_saved';
  verifiedAt?: string;
  category: string;
  topicId?: string | null;
}

const PODCAST_FEEDS: Array<{
  name: string;
  host: string;
  rssUrl: string;
  categories: string[];
}> = [
  {
    name: 'Latent Space: The AI Engineer Podcast',
    host: 'swyx & Alessio',
    rssUrl: 'https://api.substack.com/feed/podcast/1084089.rss',
    categories: ['AI', 'Generative AI', 'Agentic AI', 'Software engineering'],
  },
  {
    name: 'Practical AI',
    host: 'Chris Benson & Daniel Whitenack',
    rssUrl: 'https://changelog.com/practicalai/feed',
    categories: ['AI', 'Machine Learning', 'Generative AI', 'Technology'],
  },
  {
    name: 'The Changelog',
    host: 'Adam Stacoviak & Jerod Santo',
    rssUrl: 'https://changelog.com/podcast/feed',
    categories: ['Software engineering', 'Programming', 'Technology', 'Career development'],
  },
  {
    name: 'Software Engineering Daily',
    host: 'SE Daily',
    rssUrl: 'https://softwareengineeringdaily.com/feed/podcast/',
    categories: ['Software engineering', 'Computer Science', 'Startups', 'Technology'],
  },
  {
    name: 'Syntax - Tasty Web Development Treats',
    host: 'Wes Bos & Scott Tolinski',
    rssUrl: 'https://feed.syntax.fm/rss',
    categories: ['Programming', 'Software engineering', 'Technology'],
  },
];

function stripHtmlAndCdata(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = block.match(re);
  return m ? stripHtmlAndCdata(m[1]) : '';
}

function extractEnclosureUrl(block: string): string {
  const m = block.match(/<enclosure[^>]+url=["']([^"']+)["']/i);
  return m ? m[1] : '';
}

function parseIsoDuration(iso: string): string {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return '';
  const h = Number(m[1] || 0);
  const mins = Number(m[2] || 0);
  const s = Number(m[3] || 0);
  if (h > 0) return `${h}h ${mins}m`;
  if (mins > 0) return `${mins}m ${s}s`;
  return `${s}s`;
}

export async function discoverYouTubeResources(
  db: Database,
  params: {
    userId: string;
    topics: Array<{ id?: string | null; name: string; trackId: string }>;
    cycleId?: string | null;
    localDate: string;
  },
): Promise<{ items: DiscoveredResource[]; mode: 'verified_api' | 'search_links' }> {
  const ytKey = await resolveYouTubeKey(db, params.userId);
  const seenUrls = new Set(
    (
      await db
        .prepare('SELECT url FROM resource_history WHERE user_id = ?')
        .all(params.userId) as Array<{ url: string }>
    ).map((r) => r.url),
  );

  const items: DiscoveredResource[] = [];

  if (ytKey) {
    for (const topic of params.topics.slice(0, 3)) {
      try {
        const q = `${topic.trackId === 'java' ? 'Java DSA' : topic.trackId.toUpperCase()} ${topic.name} tutorial`;
        const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=3&q=${encodeURIComponent(
          q,
        )}&key=${encodeURIComponent(ytKey)}`;
        const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(6000) });
        if (!searchRes.ok) continue;
        const searchJson = (await searchRes.json()) as {
          items?: Array<{
            id?: { videoId?: string };
            snippet?: { title?: string; channelTitle?: string; publishedAt?: string; description?: string };
          }>;
        };
        const candidates = (searchJson.items || []).filter(
          (v) => v.id?.videoId && !seenUrls.has(`https://www.youtube.com/watch?v=${v.id.videoId}`),
        );
        const pick = candidates[0];
        if (!pick?.id?.videoId) continue;

        let duration = '';
        try {
          const detailUrl = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(
            pick.id.videoId,
          )}&key=${encodeURIComponent(ytKey)}`;
          const detailRes = await fetch(detailUrl, { signal: AbortSignal.timeout(5000) });
          if (detailRes.ok) {
            const detailJson = (await detailRes.json()) as {
              items?: Array<{ contentDetails?: { duration?: string } }>;
            };
            duration = parseIsoDuration(detailJson.items?.[0]?.contentDetails?.duration || '');
          }
        } catch {
          // Ignore duration lookup failure; video ID and metadata remain verified
        }

        const videoUrl = `https://www.youtube.com/watch?v=${pick.id.videoId}`;
        const nowIso = new Date().toISOString();
        items.push({
          id: crypto.randomUUID(),
          kind: 'youtube',
          title: pick.snippet?.title || topic.name,
          sourceName: pick.snippet?.channelTitle || 'YouTube',
          url: videoUrl,
          duration: duration || 'See video',
          publishedAt: pick.snippet?.publishedAt?.slice(0, 10) || '',
          summary: (pick.snippet?.description || '').slice(0, 180),
          relevanceExplanation: `Matched live via YouTube Data API for your active topic "${topic.name}".`,
          verificationStatus: 'verified_live',
          verifiedAt: nowIso,
          category: topic.trackId.toUpperCase(),
          topicId: topic.id || null,
        });
        seenUrls.add(videoUrl);
      } catch {
        // Continue to next topic
      }
    }
  }

  // If no YouTube API key or API returned nothing, generate clearly-labelled search links (NEVER fake video IDs!)
  if (items.length === 0) {
    for (const topic of params.topics.slice(0, 4)) {
      const query = `${topic.name} ${topic.trackId === 'java' ? 'Java DSA' : topic.trackId === 'ai' ? 'AI Python' : topic.trackId === 'web' ? 'Web Development' : 'Computer Science'} tutorial`;
      const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      items.push({
        id: crypto.randomUUID(),
        kind: 'search',
        title: `Search YouTube: ${topic.name}`,
        sourceName: 'YouTube Search (Unverified Link)',
        url: searchUrl,
        duration: 'Search results',
        summary: `Direct YouTube search query for "${topic.name}". Add YOUTUBE_API_KEY in Settings for live verified video IDs & durations.`,
        relevanceExplanation: `Aligned with today's active topic "${topic.name}" (${topic.trackId.toUpperCase()}).`,
        verificationStatus: 'search_link',
        category: topic.trackId.toUpperCase(),
        topicId: topic.id || null,
      });
    }
    return { items, mode: 'search_links' };
  }

  return { items, mode: 'verified_api' };
}

export async function discoverPodcastEpisodes(
  db: Database,
  params: {
    userId: string;
    category?: string;
    activeTopicNames: string[];
  },
): Promise<{ items: DiscoveredResource[]; liveVerifiedCount: number; errors: string[] }> {
  const seenUrls = new Set(
    (
      await db
        .prepare('SELECT url FROM resource_history WHERE user_id = ?')
        .all(params.userId) as Array<{ url: string }>
    ).map((r) => r.url),
  );

  const selectedFeeds = params.category
    ? PODCAST_FEEDS.filter((f) => f.categories.includes(params.category!))
    : PODCAST_FEEDS;
  const feedsToFetch = (selectedFeeds.length ? selectedFeeds : PODCAST_FEEDS).slice(0, 4);

  const results: DiscoveredResource[] = [];
  const errors: string[] = [];

  await Promise.all(
    feedsToFetch.map(async (feed) => {
      try {
        const res = await fetch(feed.rssUrl, {
          headers: { 'User-Agent': 'SkillForge-Learning-OS/1.0' },
          signal: AbortSignal.timeout(6500),
        });
        if (!res.ok) {
          errors.push(`${feed.name}: HTTP ${res.status}`);
          return;
        }
        const xml = await res.text();
        const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
        const nowIso = new Date().toISOString();

        for (const rawItem of itemMatches.slice(0, 5)) {
          const title = extractTag(rawItem, 'title');
          const link = extractTag(rawItem, 'link') || extractEnclosureUrl(rawItem);
          const pubDateRaw = extractTag(rawItem, 'pubDate');
          const duration = extractTag(rawItem, 'itunes:duration') || 'Episode';
          const description = extractTag(rawItem, 'description') || extractTag(rawItem, 'itunes:summary');
          const author = extractTag(rawItem, 'itunes:author') || feed.host;

          if (!title || !link || seenUrls.has(link)) continue;

          const parsedDate = pubDateRaw ? new Date(pubDateRaw) : null;
          const publishedAt =
            parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString().slice(0, 10) : pubDateRaw;

          const topicMatch = params.activeTopicNames.find((t) =>
            `${title} ${description}`.toLowerCase().includes(t.toLowerCase()),
          );

          results.push({
            id: crypto.randomUUID(),
            kind: 'podcast',
            title,
            sourceName: feed.name,
            hostOrGuest: author,
            url: link,
            duration,
            publishedAt,
            summary: description.slice(0, 220) + (description.length > 220 ? '...' : ''),
            relevanceExplanation: topicMatch
              ? `Live RSS episode mentioning your active topic "${topicMatch}".`
              : `Recent verified episode from ${feed.name} (${feed.categories[0]}).`,
            verificationStatus: 'verified_live',
            verifiedAt: nowIso,
            category: params.category || feed.categories[0],
          });
          seenUrls.add(link);
          break; // 1 fresh unseen episode per feed
        }
      } catch (err) {
        errors.push(`${feed.name}: ${(err as Error).message}`);
      }
    }),
  );

  // If RSS feeds were unreachable (offline environment), return clearly labelled podcast search links
  if (results.length === 0) {
    const query = params.category || params.activeTopicNames[0] || 'AI Software Engineering';
    results.push({
      id: crypto.randomUUID(),
      kind: 'search',
      title: `Search Podcast Episodes: ${query}`,
      sourceName: 'Podcast Index / Listen Notes Search (Offline Fallback)',
      url: `https://www.listennotes.com/search/?q=${encodeURIComponent(query)}`,
      duration: 'Search link',
      summary: 'Live RSS feeds could not be reached right now. Use this verified search link rather than fabricated episode metadata.',
      relevanceExplanation: `Direct search for "${query}".`,
      verificationStatus: 'search_link',
      category: params.category || 'Technology',
    });
  }

  return {
    items: results,
    liveVerifiedCount: results.filter((r) => r.verificationStatus === 'verified_live').length,
    errors,
  };
}

export async function recordResourcesAndHistory(
  db: Database,
  params: {
    userId: string;
    cycleId: string | null;
    localDate: string;
    items: DiscoveredResource[];
  },
): Promise<void> {
  const insertResource = db.prepare(`
    INSERT INTO resources (
      id, user_id, track_id, topic_id, kind, title, source_name, host_or_guest,
      url, duration, published_at, summary, relevance_explanation, verification_status, verified_at, category
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertHistory = db.prepare(`
    INSERT INTO resource_history (
      id, user_id, cycle_id, resource_id, url, title, kind, topic_id, recommended_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of params.items) {
    const trackId = ['ai', 'java', 'web', 'other'].includes((item.category || '').toLowerCase())
      ? item.category.toLowerCase()
      : null;

    await insertResource.run(
      item.id,
      params.userId,
      trackId,
      item.topicId || null,
      item.kind,
      item.title,
      item.sourceName,
      item.hostOrGuest || null,
      item.url,
      item.duration || null,
      item.publishedAt || null,
      item.summary || null,
      item.relevanceExplanation || null,
      item.verificationStatus,
      item.verifiedAt || null,
      item.category || null,
    );

    await insertHistory.run(
      crypto.randomUUID(),
      params.userId,
      params.cycleId,
      item.id,
      item.url,
      item.title,
      item.kind,
      item.topicId || null,
      params.localDate,
    );
  }
}
