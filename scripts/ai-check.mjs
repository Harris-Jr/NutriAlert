// Offline routing checks. Run after npm run build:backend. No live keys or network.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://localhost/test',
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  AI_PROVIDER: 'ollama',
  OLLAMA_MODEL: 'qwen3-vl:4b-instruct',
  ADMIN_QUIZ_PROVIDER: 'gemini',
  GEMINI_MODEL: 'gemini-3.1-flash-lite',
  GEMINI_ADULT_STAFF_ONLY: 'true',
  GEMINI_STAFF_IDS: 'adult-editor',
  GEMINI_API_KEY: 'test-placeholder',
});
const { AiService } = await import('../apps/backend/dist/scans/ai/ai.service.js');
const { QuestionsAdminController } = await import('../apps/backend/dist/quiz/quiz.controller.js');
const ai = new AiService();
const db = {
  category: { findUnique: async () => ({ slug: 'balanced-meals' }) },
  source: { findUnique: async () => ({ id: 'who' }) },
};
const controller = new QuestionsAdminController(db, ai, { record: async () => {} }, {});
const input = { useGemini:true, confirmedAdult:true, categoryId: 'private-id', type: 'TRUE_FALSE', difficulty: 'EASY' };
let calls = 0;
const draft = {
  prompt: 'Beans are pulses.',
  explanation: 'Beans belong to the pulse group.',
  correctAnswer: { text: 'True', feedback: 'Beans are a pulse.' },
  wrongAnswers: [
    { text: 'False', feedback: 'Beans are part of the pulse group.' },
  ],
};
global.fetch = async (url, opts) => {
  calls++;
  if (url === 'http://127.0.0.1:11434/api/chat') {
    assert.equal(opts.headers['x-goog-api-key'], undefined);
    return Response.json({ message: { content: '{}' } });
  }
  assert.equal(
    url,
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
  );
  assert.equal(opts.headers['x-goog-api-key'], 'test-placeholder');
  assert.doesNotMatch(opts.body, /private-id|adult-editor|private-photo/);
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(draft) }] } }] });
};
await assert.rejects(controller.generate(input, { id: 'other' }), (e) => e.status === 403);
assert.equal(controller.draftProviders({id:'other'}).gemini,false);
assert.equal(controller.draftProviders({id:'adult-editor'}).gemini,true);
await assert.rejects(controller.generate({...input,confirmedAdult:false},{id:'adult-editor'}),e=>e.status===403);
assert.equal(calls, 0);
const item = await controller.generate(input, { id: 'adult-editor' });
assert.equal(item.options[0].isCorrect, true);
assert.equal(item.options[1].feedback, draft.wrongAnswers[0].feedback);
assert.equal(item.sourceId, 'who');
[draft.correctAnswer,draft.wrongAnswers[0]]=[draft.wrongAnswers[0],draft.correctAnswer];
const reversed=await controller.generate(input,{id:'adult-editor'});
assert.equal(reversed.options[1].isCorrect,true);
draft.wrongAnswers[0]=draft.correctAnswer;
await assert.rejects(controller.generate(input, { id: 'adult-editor' }), (e) => e.status === 400);
assert.equal(await ai.complete({ system: 'test', prompt: 'private-photo' }), '{}');
assert.equal(calls, 4);
console.log('Staff restrictions, Gemini request shape, malformed draft rejection and local scan routing passed.');
