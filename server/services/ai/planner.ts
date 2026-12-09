import crypto from 'node:crypto';
import type { Database } from '../../db/connection.ts';
import { z } from 'zod';
import { callExternalLlm, resolveAiProvider } from './provider.ts';

const generatedTaskSchema = z.object({
  trackId: z.enum(['ai', 'java', 'web', 'other']),
  topicId: z.string().nullable().optional(),
  title: z.string().min(3).max(160),
  description: z.string().min(5).max(800),
  subtopic: z.string().max(160).optional().default(''),
  taskType: z.enum(['learn', 'practice', 'revision', 'project']).default('learn'),
  expectedMinutes: z.number().int().min(10).max(240).default(45),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  resourceTitle: z.string().optional().default(''),
  resourceUrl: z.string().optional().default(''),
});

export const dailyPlanOutputSchema = z.object({
  mainGoal: z.string().min(5).max(300),
  rationale: z.string().min(5).max(1000),
  tasks: z.array(generatedTaskSchema).min(4).max(10),
});

export type DailyPlanOutput = z.infer<typeof dailyPlanOutputSchema>;

interface CandidateTopic {
  id: string;
  track_id: string;
  module_name: string;
  name: string;
  difficulty: string;
  estimated_minutes: number;
  prerequisites: string;
  subtopics: string;
  progress_status: string | null;
  confidence: number | null;
}

export async function generateDailyPlanData(
  db: Database,
  params: {
    userId: string;
    cycleId: string;
    startDate: string;
    planDate: string;
    dayNumber: number;
    feedback?: string;
  },
): Promise<{ plan: DailyPlanOutput; provider: string; distribution: Record<string, number>; totalMinutes: number }> {
  const settings = await db
    .prepare('SELECT daily_study_minutes, distribution FROM user_settings WHERE user_id = ?')
    .get(params.userId) as { daily_study_minutes: number; distribution: string } | undefined;

  const totalMinutes = settings?.daily_study_minutes || 240;
  const dist = JSON.parse(settings?.distribution || '{"ai":30,"java":40,"web":20,"other":10}') as Record<
    string,
    number
  >;

  // Gather user syllabus & progress for this cycle
  const allTopics = await db
    .prepare(`
      SELECT st.id, st.track_id, st.module_name, st.name, st.difficulty, st.estimated_minutes,
             st.prerequisites, st.subtopics, st.sort_order,
             tp.status AS progress_status, tp.confidence
      FROM syllabus_topics st
      LEFT JOIN topic_progress tp
        ON tp.topic_id = st.id AND tp.user_id = ? AND tp.cycle_id = ?
      ORDER BY st.sort_order ASC
    `)
    .all(params.userId, params.cycleId) as unknown as CandidateTopic[];

  const completedIds = new Set(
    allTopics.filter((t) => t.progress_status === 'completed').map((t) => t.id),
  );

  // Gather recent missed tasks (limit to 2 realistic reschedules to avoid endless backlog)
  const missedTasks = await db
    .prepare(`
      SELECT title, track_id, topic_id, description, task_date
      FROM daily_tasks
      WHERE user_id = ? AND cycle_id = ? AND status = 'missed' AND task_date < ?
      ORDER BY task_date DESC
      LIMIT 2
    `)
    .all(params.userId, params.cycleId, params.planDate) as Array<{
      title: string;
      track_id: string;
      topic_id: string | null;
      description: string;
      task_date: string;
    }>;

  // Gather due spaced revisions
  const dueRevisions = await db
    .prepare(`
      SELECT r.topic_id, st.track_id, st.name, st.module_name, r.confidence
      FROM revisions r
      JOIN syllabus_topics st ON st.id = r.topic_id
      WHERE r.user_id = ? AND r.cycle_id = ? AND r.next_revision_date <= ?
      ORDER BY r.next_revision_date ASC, r.confidence ASC
      LIMIT 2
    `)
    .all(params.userId, params.cycleId, params.planDate) as Array<{
      topic_id: string;
      track_id: string;
      name: string;
      module_name: string;
      confidence: number;
    }>;

  // Select next best candidate topic per track respecting prerequisites & in-progress work
  const pickNextTopics = (trackId: 'ai' | 'java' | 'web' | 'other', count: number): CandidateTopic[] => {
    const trackTopics = allTopics.filter((t) => t.track_id === trackId);
    const inProgress = trackTopics.filter(
      (t) => t.progress_status === 'learning' || t.progress_status === 'practicing' || t.progress_status === 'needs_revision',
    );
    const readyNew = trackTopics.filter((t) => {
      if (t.progress_status && t.progress_status !== 'not_started') return false;
      const prereqs = JSON.parse(t.prerequisites || '[]') as string[];
      return prereqs.length === 0 || prereqs.every((p) => completedIds.has(p));
    });
    const fallbackNew = trackTopics.filter((t) => !t.progress_status || t.progress_status === 'not_started');
    const combined = [...inProgress, ...readyNew, ...fallbackNew];
    const seen = new Set<string>();
    const out: CandidateTopic[] = [];
    for (const item of combined) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
        if (out.length >= count) break;
      }
    }
    return out;
  };

  const candidatesByTrack = {
    ai: pickNextTopics('ai', 3),
    java: pickNextTopics('java', 4),
    web: pickNextTopics('web', 2),
    other: pickNextTopics('other', 2),
  };

  const provider = await resolveAiProvider(db, params.userId);

  if (provider.kind !== 'local_adaptive') {
    const systemPrompt = `You are SkillForge AI, a senior technical learning mentor.
Return ONLY valid JSON matching:
{
  "mainGoal": string,
  "rationale": string,
  "tasks": [
    {
      "trackId": "ai" | "java" | "web" | "other",
      "topicId": string | null,
      "title": string,
      "description": string,
      "subtopic": string,
      "taskType": "learn" | "practice" | "revision" | "project",
      "expectedMinutes": number,
      "priority": "low" | "medium" | "high" | "critical",
      "difficulty": "easy" | "medium" | "hard",
      "resourceTitle": string,
      "resourceUrl": string
    }
  ]
}
Rules:
- Respect the user's track time distribution (${JSON.stringify(dist)}) and total study time (~${totalMinutes} minutes).
- Include at least 1 task per track (AI, JAVA, Web, OTHER).
- Never invent unverified video IDs; use YouTube search links like https://www.youtube.com/results?search_query=... if linking search.
- Include realistic practice/revision tasks when missed tasks or due revisions exist.`;

    const userPrompt = JSON.stringify({
      dayNumber: params.dayNumber,
      planDate: params.planDate,
      startDate: params.startDate,
      totalStudyMinutes: totalMinutes,
      distributionPct: dist,
      completedTopicCount: completedIds.size,
      missedTasksToReschedule: missedTasks,
      dueRevisions,
      candidateTopicsByTrack: candidatesByTrack,
      userFeedback: params.feedback || null,
    });

    const raw = await callExternalLlm(provider, { systemPrompt, userPrompt, jsonMode: true });
    const parsedJson = JSON.parse(raw);
    const validated = dailyPlanOutputSchema.parse(parsedJson);
    return {
      plan: validated,
      provider: provider.kind,
      distribution: dist,
      totalMinutes,
    };
  }

  // Deterministic Adaptive Engine (zero-key local intelligence grounded in real DB state)
  const allocMinutes = (pct: number) => Math.max(20, Math.round((totalMinutes * pct) / 100));
  const aiMins = allocMinutes(dist.ai ?? 30);
  const javaMins = allocMinutes(dist.java ?? 40);
  const webMins = allocMinutes(dist.web ?? 20);
  const otherMins = allocMinutes(dist.other ?? 10);

  const tasks: DailyPlanOutput['tasks'] = [];

  const javaTopic = candidatesByTrack.java[0];
  if (javaTopic) {
    const subs = JSON.parse(javaTopic.subtopics || '[]') as string[];
    tasks.push({
      trackId: 'java',
      topicId: javaTopic.id,
      title: `Java & DSA: ${javaTopic.name}`,
      description: `Study ${javaTopic.name} (${javaTopic.module_name}) and implement clean Java code examples with complexity notes.`,
      subtopic: subs[0] || javaTopic.module_name,
      taskType: 'learn',
      expectedMinutes: Math.max(25, Math.round(javaMins * 0.55)),
      priority: 'high',
      difficulty: javaTopic.difficulty === 'advanced' ? 'hard' : javaTopic.difficulty === 'intermediate' ? 'medium' : 'easy',
      resourceTitle: `YouTube Search: Java ${javaTopic.name}`,
      resourceUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`Java ${javaTopic.name} DSA`)}`,
    });
    tasks.push({
      trackId: 'java',
      topicId: candidatesByTrack.java[1]?.id || javaTopic.id,
      title: `DSA Problem Set: ${javaTopic.name} Practice`,
      description: `Solve 2-3 targeted Easy/Medium problems on ${javaTopic.name} and log attempts & time taken in your DSA Tracker.`,
      subtopic: 'Timed problem solving & edge cases',
      taskType: 'practice',
      expectedMinutes: Math.max(20, javaMins - Math.round(javaMins * 0.55)),
      priority: 'critical',
      difficulty: 'medium',
      resourceTitle: 'LeetCode Problem Search',
      resourceUrl: `https://leetcode.com/problemset/?search=${encodeURIComponent(javaTopic.name)}`,
    });
  }

  const aiTopic = candidatesByTrack.ai[0];
  if (aiTopic) {
    const subs = JSON.parse(aiTopic.subtopics || '[]') as string[];
    tasks.push({
      trackId: 'ai',
      topicId: aiTopic.id,
      title: `AI Track: ${aiTopic.name}`,
      description: `Deep dive into ${aiTopic.name} (${aiTopic.module_name}), build a small runnable snippet, and summarize key insights in Notes.`,
      subtopic: subs[0] || aiTopic.module_name,
      taskType: 'learn',
      expectedMinutes: aiMins,
      priority: 'high',
      difficulty: aiTopic.difficulty === 'advanced' ? 'hard' : aiTopic.difficulty === 'intermediate' ? 'medium' : 'easy',
      resourceTitle: `YouTube Search: ${aiTopic.name} AI`,
      resourceUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${aiTopic.name} ${aiTopic.module_name} Python`)}`,
    });
  }

  const webTopic = candidatesByTrack.web[0];
  if (webTopic) {
    const subs = JSON.parse(webTopic.subtopics || '[]') as string[];
    tasks.push({
      trackId: 'web',
      topicId: webTopic.id,
      title: `Web Dev: ${webTopic.name}`,
      description: `Build a practical UI or API exercise applying ${webTopic.name} (${webTopic.module_name}).`,
      subtopic: subs[0] || webTopic.module_name,
      taskType: 'learn',
      expectedMinutes: webMins,
      priority: 'medium',
      difficulty: webTopic.difficulty === 'advanced' ? 'hard' : webTopic.difficulty === 'intermediate' ? 'medium' : 'easy',
      resourceTitle: `MDN / Web Search: ${webTopic.name}`,
      resourceUrl: `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(webTopic.name)}`,
    });
  }

  const otherTopic = candidatesByTrack.other[0];
  if (otherTopic) {
    tasks.push({
      trackId: 'other',
      topicId: otherTopic.id,
      title: `Core CS: ${otherTopic.name}`,
      description: `Review ${otherTopic.name} (${otherTopic.module_name}) and prepare concise interview explanations.`,
      subtopic: otherTopic.module_name,
      taskType: 'learn',
      expectedMinutes: otherMins,
      priority: 'medium',
      difficulty: otherTopic.difficulty === 'advanced' ? 'hard' : 'medium',
      resourceTitle: `YouTube Search: ${otherTopic.name} CS`,
      resourceUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${otherTopic.name} computer science interview`)}`,
    });
  }

  // Reschedule at most 1 missed task or due revision cleanly
  if (dueRevisions.length > 0) {
    const rev = dueRevisions[0];
    tasks.push({
      trackId: rev.track_id as 'ai' | 'java' | 'web' | 'other',
      topicId: rev.topic_id,
      title: `Spaced Revision: ${rev.name}`,
      description: `Active recall revision for ${rev.name} (${rev.module_name}). Current confidence: ${rev.confidence}/5.`,
      subtopic: 'Active recall & flashcard check',
      taskType: 'revision',
      expectedMinutes: 25,
      priority: 'high',
      difficulty: 'medium',
      resourceTitle: 'Review Topic Notes',
      resourceUrl: '',
    });
  } else if (missedTasks.length > 0) {
    const missed = missedTasks[0];
    tasks.push({
      trackId: missed.track_id as 'ai' | 'java' | 'web' | 'other',
      topicId: missed.topic_id,
      title: `Catch-up: ${missed.title}`,
      description: `Rescheduled from ${missed.task_date}: ${missed.description}`,
      subtopic: 'Realistic catch-up',
      taskType: 'practice',
      expectedMinutes: 30,
      priority: 'high',
      difficulty: 'medium',
      resourceTitle: '',
      resourceUrl: '',
    });
  }

  const mainGoal = `Day ${params.dayNumber}: Advance ${javaTopic?.name || 'Java & DSA'}, ${aiTopic?.name || 'AI'}, ${webTopic?.name || 'Web Dev'}, and ${otherTopic?.name || 'Core CS'}${params.feedback ? ` (Adjusted: ${params.feedback.slice(0, 60)})` : ''}`;

  const rationale = `Adaptive plan built from ${completedIds.size} completed topics, ${missedTasks.length} recent missed item(s), and ${dueRevisions.length} due revision(s) using your ${dist.ai}/${dist.java}/${dist.web}/${dist.other} track allocation.`;

  return {
    plan: { mainGoal, rationale, tasks },
    provider: 'local_adaptive',
    distribution: dist,
    totalMinutes: tasks.reduce((acc, t) => acc + t.expectedMinutes, 0),
  };
}

export async function saveDailyPlan(
  db: Database,
  params: {
    userId: string;
    cycleId: string;
    planDate: string;
    dayNumber: number;
    plan: DailyPlanOutput;
    distribution: Record<string, number>;
    status?: 'proposed' | 'accepted';
    supersedeExisting?: boolean;
  },
) {
  const existingPlans = await db
    .prepare('SELECT id, version FROM daily_plans WHERE user_id = ? AND cycle_id = ? AND plan_date = ? ORDER BY version DESC')
    .all(params.userId, params.cycleId, params.planDate) as Array<{ id: string; version: number }>;

  const nextVersion = existingPlans.length > 0 ? existingPlans[0].version + 1 : 1;
  const planId = crypto.randomUUID();
  const totalMinutes = params.plan.tasks.reduce((s, t) => s + t.expectedMinutes, 0);

  await db.transaction(async (transaction) => {
    if (params.supersedeExisting !== false && existingPlans.length > 0) {
      await transaction.prepare(`
        UPDATE daily_plans
        SET is_primary = 0, status = CASE WHEN status = 'accepted' THEN 'superseded' ELSE status END, updated_at = datetime('now')
        WHERE user_id = ? AND cycle_id = ? AND plan_date = ? AND is_primary = 1
      `).run(params.userId, params.cycleId, params.planDate);

      // Never overwrite completed or in-progress tasks! Only remove unstarted tasks from previous plan version if regenerating
      await transaction.prepare(`
        DELETE FROM daily_tasks
        WHERE user_id = ? AND cycle_id = ? AND task_date = ? AND status = 'not_started'
      `).run(params.userId, params.cycleId, params.planDate);
    }

    await transaction.prepare(`
      INSERT INTO daily_plans (
        id, user_id, cycle_id, plan_date, day_number, version, is_primary, status,
        main_goal, total_study_minutes, distribution, ai_rationale
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
    `).run(
      planId,
      params.userId,
      params.cycleId,
      params.planDate,
      params.dayNumber,
      nextVersion,
      params.status || 'accepted',
      params.plan.mainGoal,
      totalMinutes,
      JSON.stringify(params.distribution),
      params.plan.rationale,
    );

    const insertTask = transaction.prepare(`
      INSERT INTO daily_tasks (
        id, user_id, cycle_id, daily_plan_id, track_id, topic_id, task_date,
        title, description, subtopic, task_type, expected_minutes, priority,
        difficulty, resource_title, resource_url, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_started')
    `);

    for (const t of params.plan.tasks) {
      // Ensure topicId exists if provided
      let validTopicId: string | null = null;
      if (t.topicId) {
        const exists = await transaction.prepare('SELECT id FROM syllabus_topics WHERE id = ?').get(t.topicId);
        if (exists) validTopicId = t.topicId;
      }

      await insertTask.run(
        crypto.randomUUID(),
        params.userId,
        params.cycleId,
        planId,
        t.trackId,
        validTopicId,
        params.planDate,
        t.title,
        t.description,
        t.subtopic || '',
        t.taskType,
        t.expectedMinutes,
        t.priority,
        t.difficulty,
        t.resourceTitle || '',
        t.resourceUrl || '',
      );
    }

  });

  return await db.prepare('SELECT * FROM daily_plans WHERE id = ?').get(planId);
}
