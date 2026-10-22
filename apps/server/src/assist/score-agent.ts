import { checkAbc, type ScoreProposal, type ScoreRevision, type Settings } from "@opensuno/shared";
import { AssistError, parseAnswer } from "./common";
import { remoteChatJson } from "./remote";
import { ScoreAnswer, scoreFixUser, scoreSchema, scoreSystem, scoreUser } from "./score-prompts";

export type ScoreCurrent = { abc: string; style: string; lyrics: string; title: string };

export function agentTarget(settings: Settings) {
  const endpoint = settings.agentEndpoint.trim();
  const model = settings.agentModel.trim();
  if (!endpoint) throw new AssistError("The score agent is not set up yet, staff can add it under Settings, Integrations, Score agent");
  if (!model) throw new AssistError("Pick a model for the score agent first, under Settings, Integrations, Score agent");
  return { endpoint, apiKey: settings.agentApiKey, model };
}

export function agentReady(settings: Settings) {
  return !!settings.agentEndpoint.trim() && !!settings.agentModel.trim();
}

const hasChords = (abc: string) => /"[A-G][^"]*"/.test(abc);
const tidy = (text: string) => text.replace(/\r\n?/g, "\n").trim();

async function ask(settings: Settings, user: string, signal?: AbortSignal) {
  const { endpoint, apiKey, model } = agentTarget(settings);
  const text = await remoteChatJson({ endpoint, apiKey, model, system: scoreSystem, user, schema: scoreSchema, temperature: 0.7, maxTokens: 16000, thinkingOff: false, signal });
  return parseAnswer(text, ScoreAnswer);
}

export async function reviseScore(settings: Settings, current: ScoreCurrent, feedback: string, history: ScoreRevision[], signal?: AbortSignal): Promise<{ proposal: ScoreProposal; model: string }> {
  const user = scoreUser({ ...current, chords: hasChords(current.abc) }, feedback, history);
  let answer = await ask(settings, user, signal);
  let check = answer.abc.trim() ? checkAbc(answer.abc) : null;
  if (check && check.issues.length > 0) {
    const retry = await ask(settings, scoreFixUser(user, answer, check.issues), signal).catch(() => null);
    const recheck = retry?.abc.trim() ? checkAbc(retry.abc) : null;
    if (retry && recheck && recheck.issues.length < check.issues.length) {
      answer = { ...retry, notes: answer.notes || retry.notes };
      check = recheck;
    }
  }
  const abc = tidy(answer.abc) || current.abc;
  const style = tidy(answer.style) || current.style;
  const lyrics = tidy(answer.lyrics) || current.lyrics;
  if (!abc && !answer.notes.trim()) throw new AssistError("The score agent answered without a score or notes, try again");
  const proposal: ScoreProposal = {
    notes: answer.notes.trim(),
    abc,
    style,
    lyrics,
    title: answer.title.trim(),
    changed: { score: abc !== tidy(current.abc), style: style !== tidy(current.style), lyrics: lyrics !== tidy(current.lyrics) },
    issues: answer.abc.trim() ? (check?.issues ?? []) : [],
  };
  return { proposal, model: settings.agentModel.trim() };
}
