import type { Database } from '../../db/connection.ts';
import { callExternalLlm, resolveAiProvider } from './provider.ts';

export type TutorMode = 'learn' | 'explain' | 'practice' | 'debug' | 'quiz' | 'revise';

export async function runAiTutor(
  db: Database,
  params: {
    userId: string;
    mode: TutorMode;
    prompt: string;
    trackId?: string;
    topicId?: string;
  },
): Promise<{ reply: string; provider: string }> {
  let topicContext = '';
  if (params.topicId) {
    const topic = await db
      .prepare('SELECT name, module_name, track_id, description, learning_objectives FROM syllabus_topics WHERE id = ?')
      .get(params.topicId) as
      | { name: string; module_name: string; track_id: string; description: string; learning_objectives: string }
      | undefined;
    if (topic) {
      topicContext = `Active Topic: ${topic.name} (${topic.track_id.toUpperCase()} / ${topic.module_name})\nDescription: ${topic.description}`;
    }
  }

  const provider = await resolveAiProvider(db, params.userId);
  if (provider.kind !== 'local_adaptive') {
    const modeDirectives: Record<TutorMode, string> = {
      learn: 'Teach the concept step-by-step from intuition to concrete code examples and common pitfalls.',
      explain: 'Explain clearly at the learner level, breaking down code line by line or simplifying math intuitively.',
      practice: 'Provide 3 progressive hands-on coding/problem exercises with hints (and hidden solutions unless requested).',
      debug: 'Analyze the Python, Java, or JS/TS code for bugs, edge cases, complexity, and provide a clean corrected version.',
      quiz: 'Create a 5-question interactive technical quiz (MCQs + short coding check) with an answer key at the bottom.',
      revise: 'Produce a high-density active-recall revision sheet, key formulas/patterns, and interview talking points.',
    };

    const reply = await callExternalLlm(provider, {
      systemPrompt: `You are SkillForge AI Tutor operating in **${params.mode.toUpperCase()}** mode.
${modeDirectives[params.mode]}
${topicContext}
Format clearly using clean Markdown with fenced code blocks.`,
      userPrompt: params.prompt,
    });

    return { reply, provider: provider.kind };
  }

  // Adaptive local tutor fallback (transparent, structured, mode-aware)
  const topicLabel = topicContext ? topicContext.split('\n')[0].replace('Active Topic: ', '') : params.prompt.slice(0, 70);
  const replyByMode: Record<TutorMode, string> = {
    learn: `### Learn Mode: ${topicLabel}
*Running in **Local Adaptive Tutor** mode (add \`GEMINI_API_KEY\` or \`OPENAI_API_KEY\` in Settings for live LLM conversations).*

1. **Core Mental Model**: Break **${topicLabel}** down into its input, transformation/state, and output invariant. Ask: *What problem does it solve that simpler constructs cannot?*
2. **Essential Building Blocks**:
   - Define the primary abstraction and invariants first.
   - Trace a minimal 5-line example by hand before writing abstractions.
   - Check time & space complexity or failure modes.
3. **Practical Next Step**: Open your Notes Pad, write a 3-sentence summary in your own words, and implement one working snippet before marking the topic **Practicing**.`,

    explain: `### Explain Mode: ${topicLabel}
- **Intuition**: Think of **${topicLabel}** in terms of data flow and contracts. Every step either transforms state or enforces a boundary.
- **Line-by-Line Checklist**:
  1. Identify inputs & preconditions.
  2. Trace loop invariants / state transitions on a tiny sample input (\`n = 3\`).
  3. Inspect boundary conditions (\`null\`, empty, single-element, max bounds).
- *Tip*: Paste your exact code snippet and switch to **Debug** or connect a Gemini/OpenAI key in **Settings** for line-by-line LLM analysis.`,

    practice: `### Practice Exercises: ${topicLabel}
1. **Warm-up (10 min)**: Implement a minimal working example demonstrating **${topicLabel}** without external helpers.
2. **Core Drill (20 min)**: Handle edge cases (empty input, duplicate values, invalid state) and write 3 unit assertions.
3. **Applied Challenge (25 min)**: Refactor your solution for cleaner time/space complexity or modularity, then log it in your tracker.

**Hint**: Start with the brute-force or naive version first, verify correctness, then optimize the bottleneck.`,

    debug: `### Debug Checklist for Your Snippet
1. **Verify Inputs & Types**: Check off-by-one bounds (\`<\` vs \`<=\`), \`null\`/\`undefined\`/\`None\` handling, and integer overflow (in Java, use \`long\` where sums can exceed \`2^31 - 1\`).
2. **Trace State Changes**: Print or log variables at loop entry and exit on the smallest failing test case.
3. **Python vs Java Watchouts**:
   - **Python**: Watch mutable default arguments (\`def f(x=[])\`), shallow copies, and indentation scope.
   - **Java**: Use \`.equals()\` instead of \`==\` for \`String\`/objects; check \`HashMap.getOrDefault\`; guard \`EmptyStackException\` / \`NullPointerException\`.
4. **Live AI Debugging**: Add a Gemini or OpenAI API key in **Settings → AI Provider** to get instant automated root-cause patches on pasted code.`,

    quiz: `### Quick Check Quiz: ${topicLabel}
1. **Concept**: What is the primary problem **${topicLabel}** solves, and when would you avoid using it?
2. **Complexity / Cost**: What are the time, space, or latency trade-offs in typical usage?
3. **Edge Case**: What happens under empty, duplicate, or high-concurrency inputs?
4. **Comparison**: How does it differ from the nearest alternative in the same module?
5. **Application**: Write a 5-10 line snippet from memory demonstrating it cleanly.

*Self-score 4+/5 before raising your topic confidence level.*`,

    revise: `### Active Recall Revision Sheet: ${topicLabel}
- **Recall Prompt**: Without looking at notes, explain **${topicLabel}** aloud in 60 seconds as if answering an interviewer.
- **3 Things to Verify**:
  - Core definition & mental model
  - Standard implementation pattern / API signature
  - Top 2 edge cases or failure modes
- **Spaced Repetition**: Update your confidence (1–5) in the topic drawer so SkillForge schedules your next review automatically.`,
  };

  return { reply: replyByMode[params.mode], provider: 'local_adaptive' };
}

export async function runNoteAiTool(
  db: Database,
  params: {
    userId: string;
    action: 'summarize' | 'simplify' | 'flashcards' | 'quiz' | 'key_concepts' | 'revision_notes';
    title: string;
    content: string;
  },
): Promise<{ result: string; provider: string }> {
  const provider = await resolveAiProvider(db, params.userId);
  const actionLabels: Record<typeof params.action, string> = {
    summarize: 'Create a concise executive summary with bullet points.',
    simplify: 'Rewrite in simple, intuitive language with clear analogies.',
    flashcards: 'Generate 6 Q&A active-recall flashcards formatted clearly.',
    quiz: 'Generate 5 multiple-choice/short-answer quiz questions with an answer key.',
    key_concepts: 'Extract the key concepts, definitions, and formulas/patterns.',
    revision_notes: 'Transform into structured high-yield revision notes for quick exam/interview review.',
  };

  if (provider.kind !== 'local_adaptive') {
    const result = await callExternalLlm(provider, {
      systemPrompt: `You are SkillForge AI Note Assistant. ${actionLabels[params.action]} Format in clean Markdown.`,
      userPrompt: `Note Title: ${params.title}\n\nNote Content:\n${params.content}`,
    });
    return { result, provider: provider.kind };
  }

  // Deterministic local extraction from actual note content
  const lines = params.content
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*|[-*]\s*|\[\s?[xX ]?\]\s*/g, '').trim())
    .filter((l) => l.length > 8);
  const topLines = lines.slice(0, 6);

  if (params.action === 'flashcards') {
    const cards = (topLines.length ? topLines : [params.title]).map(
      (line, idx) => `**Card ${idx + 1}**\n- **Q**: What is the key takeaway regarding "${line.slice(0, 55)}${line.length > 55 ? '...' : ''}"?\n- **A**: ${line}`,
    );
    return { result: `### Flashcards: ${params.title}\n\n${cards.join('\n\n')}`, provider: 'local_adaptive' };
  }

  if (params.action === 'quiz') {
    const qs = (topLines.length ? topLines : [params.title]).slice(0, 5).map(
      (line, idx) => `${idx + 1}. Explain or verify: **${line.slice(0, 80)}**`,
    );
    return {
      result: `### Practice Quiz: ${params.title}\n\n${qs.join('\n')}\n\n> Tip: Connect a Gemini or OpenAI key in Settings for full MCQ distractors & automated grading.`,
      provider: 'local_adaptive',
    };
  }

  if (params.action === 'key_concepts') {
    const bullets = (topLines.length ? topLines : ['Review note content to add key points']).map((l) => `- ${l}`);
    return { result: `### Key Concepts — ${params.title}\n\n${bullets.join('\n')}`, provider: 'local_adaptive' };
  }

  return {
    result: `### ${params.action === 'simplify' ? 'Simplified' : params.action === 'revision_notes' ? 'Revision Notes' : 'Summary'}: ${params.title}\n\n${
      topLines.length ? topLines.map((l) => `- ${l}`).join('\n') : '_Add more structured content to generate a richer local summary._'
    }`,
    provider: 'local_adaptive',
  };
}

export async function generateEndOfDayFeedback(
  db: Database,
  params: {
    userId: string;
    dayNumber: number;
    completedCount: number;
    missedCount: number;
    studyMinutes: number;
    reflection: string;
    blockers: string;
  },
): Promise<{ feedback: string; provider: string }> {
  const provider = await resolveAiProvider(db, params.userId);

  if (provider.kind !== 'local_adaptive') {
    const feedback = await callExternalLlm(provider, {
      systemPrompt:
        'You are SkillForge AI Mentor. Write a concise, encouraging, actionable end-of-day review (3-4 sentences) and 2 priorities for tomorrow.',
      userPrompt: JSON.stringify(params),
    });
    return { feedback, provider: provider.kind };
  }

  const total = params.completedCount + params.missedCount;
  const rate = total > 0 ? Math.round((params.completedCount / total) * 100) : 0;
  const feedback = `Day ${params.dayNumber} wrapped with **${params.completedCount}/${total} tasks (${rate}%)** and **${params.studyMinutes} mins** of logged study. ${
    params.missedCount > 0
      ? `Tomorrow will realistically reschedule ${Math.min(2, params.missedCount)} missed item(s) without overloading your schedule.`
      : 'Clean sweep today — tomorrow will advance directly to your next syllabus milestones.'
  }${params.blockers ? ` Noted blocker: "${params.blockers.slice(0, 100)}".` : ''}`;

  return { feedback, provider: 'local_adaptive' };
}
