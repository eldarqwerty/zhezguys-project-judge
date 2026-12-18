import type { Evaluation, Lang } from './types'

/**
 * Returns the evaluation with its AI texts in `lang` when a saved translation exists.
 * Scores never change; only the wording does.
 */
export function localizeEvaluation(ev: Evaluation, lang: Lang): Evaluation {
  const f = ev.ai_feedback
  const tr = f.translations?.[lang]
  if (!tr || f.language === lang) return ev
  return {
    ...ev,
    rubric_scores: Object.fromEntries(
      Object.entries(ev.rubric_scores).map(([id, r]) => {
        const t = tr.rubric?.[id as keyof typeof tr.rubric]
        return [id, { ...r, justification: t?.justification || r.justification, ...(r.exceeds_comment ? { exceeds_comment: t?.exceeds_comment || r.exceeds_comment } : {}) }]
      }),
    ) as Evaluation['rubric_scores'],
    ai_feedback: {
      ...f,
      summary: tr.summary || f.summary,
      theme: { ...f.theme, explanation: tr.theme?.explanation || f.theme?.explanation, how_to_deepen: tr.theme?.how_to_deepen || f.theme?.how_to_deepen },
      disqualification_risk: tr.disqualification_risk || f.disqualification_risk,
      local_impact: { ...f.local_impact, explanation: tr.local_impact?.explanation || f.local_impact?.explanation },
      stage: { ...f.stage, explanation: tr.stage?.explanation || f.stage?.explanation },
      effectiveness: { ...f.effectiveness, explanation: tr.effectiveness?.explanation || f.effectiveness?.explanation, bottlenecks: tr.effectiveness?.bottlenecks ?? f.effectiveness?.bottlenecks },
      scalability: { ...f.scalability, explanation: tr.scalability?.explanation || f.scalability?.explanation },
      strengths: tr.strengths ?? f.strengths,
      risks: tr.risks ?? f.risks,
      improvements: (f.improvements ?? []).map((i, k) => ({ ...i, advice: tr.improvements?.[k] || i.advice })),
      top3_to_exceeds: tr.top3_to_exceeds ?? f.top3_to_exceeds,
    },
  }
}
