// 运行：<node> test/smoke.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const storage = new Map();
let definition;
const sandbox = {
  window: {
    __ModuleLoader__: { load(d) { definition = d; } },
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null; },
      setItem(key, value) { storage.set(key, String(value)); },
    },
  },
  document: {},
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'client.js'), 'utf8'), sandbox);
const React = { createElement() { return null; }, useSyncExternalStore() { return null; }, useState() { return [false, () => {}]; } };
const mod = definition.factory(name => {
  if (name === 'react') return React;
  throw new Error('unexpected module ' + name);
});
const t = mod.__test;

assert.equal(definition.id, 'dsh-conversation-display');
assert.equal(typeof mod.apply, 'function');
assert.deepEqual(t.getState().modes, t.DEFAULTS.modes);
assert.equal(t.matchingPreset(t.DEFAULTS.modes), 'standard');

// 非法值逐字段回落，不污染其他字段。
const bad = t.normalize({ modes: { thinking: 'bogus', output: 'open' }, thinkingPreview: 'x' });
assert.equal(bad.modes.thinking, 'folded');
assert.equal(bad.modes.output, 'open');
assert.equal(bad.thinkingPreview, false);

// 预设整体替换；单行修改后标题变为自定义。
t.applyPreset('full');
assert.equal(t.getState().modes.activity, 'open');
assert.equal(t.matchingPreset(t.getState().modes), 'full');
t.setPart('activity', 'changed');
assert.equal(t.matchingPreset(t.getState().modes), null);

// 写入 localStorage 并通知订阅者。
let notified = 0;
const off = t.subscribe(() => { notified++; });
t.patchState({ thinkingPreview: true, foldWork: true });
off();
assert.equal(notified, 1);
const saved = JSON.parse(storage.get(t.KEY));
assert.equal(saved.thinkingPreview, true);
assert.equal(saved.foldWork, true);
assert.equal(saved.modes.activity, 'changed');

// 重新加载后恢复自定义布局。
const reloaded = t.loadState();
assert.equal(reloaded.thinkingPreview, true);
assert.equal(reloaded.modes.activity, 'changed');

// 判定函数与 Reasonix 的规则一致。
assert.equal(t.isOpen('open'), true);
assert.equal(t.isOpen('folded'), false);
assert.equal(t.isOpen('live', false), false);
assert.equal(t.isOpen('live', true), true);
assert.equal(t.isOpen('failed', false, true), true);
assert.equal(t.isOpen('changed', false, false, false), false);
assert.equal(t.isOpen('changed', false, false, true), true);

// 任务计划 UI 用 DSH 原生 TodoPanel：不再有插件自绘的计划进度状态，旧版本保存的 planProgress 读取时被忽略。
assert.equal(Object.prototype.hasOwnProperty.call(t.DEFAULTS, 'planProgress'), false);
assert.equal(Object.prototype.hasOwnProperty.call(t.normalize({ planProgress: false }), 'planProgress'), false);
assert.equal(t.normalizeTodos, undefined);
assert.equal(t.planCounts, undefined);

// 新回答分隔线：只选轮次大于上次已读边界、且有可见回答内容的 assistant-step 节点。
const fixture = new Map([
  ['u1', { kind: 'user', key: 'u1' }],
  ['s1', { kind: 'assistant-step', key: 's1', location: { kind: 'step', turn: { turn: 2 } }, data: { blocks: [{ kind: 'reasoning', text: '想' }] } }],
  ['s2', { kind: 'assistant-step', key: 's2', location: { kind: 'step', turn: { turn: 3 } }, data: { blocks: [{ kind: 'reasoning', text: '想' }, { kind: 'text', text: '  ' }] } }],
  ['s3', { kind: 'assistant-step', key: 's3', location: { kind: 'step', turn: { turn: 3 } }, data: { blocks: [{ kind: 'text', text: '新的回答' }] } }],
  ['s3b', { kind: 'assistant-step', key: 's3b', location: { kind: 'step', turn: { turn: 3 } }, data: { finalNode: { seq: 1 }, blocks: [{ kind: 'text', text: '同一轮的后续回答' }] } }],
  ['s4', { kind: 'assistant-step', key: 's4', location: { kind: 'step', turn: { turn: 4 } }, data: { blocks: [{ kind: 'image' }] } }],
]);
const snap = { order: ['u1', 's1', 's2', 's3', 's3b', 's4'], nodes: { get: key => fixture.get(key) } };
assert.equal(t.findFirstUnreadAnswerKey(snap, 2), 's3');
assert.equal(t.findFirstUnreadAnswerKey(snap, 2, true), 's3b');
assert.equal(t.findFirstUnreadAnswerKey(snap, 3), 's4');
assert.equal(t.findFirstUnreadAnswerKey(snap, 4), null);
assert.equal(t.findFirstUnreadAnswerKey(snap, -1), null);
assert.equal(t.hasVisibleReply([{ kind: 'reasoning', text: '想' }, { kind: 'tool-call' }]), false);
assert.equal(t.hasVisibleReply([{ kind: 'text', text: '  ' }]), false);
assert.equal(t.hasVisibleReply([{ kind: 'image' }]), true);

// 分隔线边界：只在变化时通知，离开会话时清空为无边界。
let dividerChanged = 0;
const offDivider = t.subscribeDividerBoundary(() => { dividerChanged += 1; });
t.setDividerBoundary('session-a', 3);
t.setDividerBoundary('session-a', 3);
assert.equal(dividerChanged, 1);
assert.deepEqual(JSON.parse(JSON.stringify(t.getDividerBoundary())), { sessionId: 'session-a', readTurn: 3 });
t.setDividerBoundary(null, null);
assert.equal(dividerChanged, 2);
offDivider();
t.setDividerBoundary('session-b', 1);
assert.equal(dividerChanged, 2);

// 新回答分隔线时序：进入时抓取边界；确认推进后保留；停留期间新完成不画线；
// 切回未读会话会抓取；同一已完成轮次在确认返回前快速往返不重复画线；卸载清空。
function observable(initial) {
  let current = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => current,
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    set(next) { current = next; for (const fn of [...listeners]) fn(); },
  };
}
const plain = value => JSON.parse(JSON.stringify(value));
const reading = observable({ ready: false, items: {} });
const list = observable({ byId: {} });
const disposers = [];
const fakeScope = {
  get(name) {
    if (name === 'uiSession.sessionStatus') return { reading: { state: reading } };
    if (name === 'sessions') return { list };
    return undefined;
  },
  effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose); },
};
t.resetDividerTracking();
t.installNewAnswerDivider({ inject: (_deps, cb) => cb(fakeScope) });
list.set({ byId: { A: { retainedBy: { mainView: 1 } } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: null });
// 读取基线（baseline）尚未就绪（ready=false）：不评估；就绪且带未读时捕获。
assert.equal(t.getDividerBoundary().readTurn, null);
reading.set({ ready: true, items: { A: { completedTurn: 3, readTurn: 1 } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: 1 });
// 自动确认把 readTurn 推进到 completedTurn：边界保留。
reading.set({ ready: true, items: { A: { completedTurn: 3, readTurn: 3 } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: 1 });
// 停留在 A 期间又完成一轮（确认尚未返回）：不新捕获边界（M1 回归）。
reading.set({ ready: true, items: { A: { completedTurn: 4, readTurn: 3 } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: 1 });
// 当前会话的读取记录被移除：清空边界；随后同一会话又出现新记录也不重新画线。
reading.set({ ready: true, items: {} });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: null });
reading.set({ ready: true, items: { A: { completedTurn: 5, readTurn: 4 } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: null });
// 确认完成；切到已有未读的 B → 捕获 readTurn 0。
reading.set({ ready: true, items: { A: { completedTurn: 5, readTurn: 5 }, B: { completedTurn: 2, readTurn: 0 } } });
list.set({ byId: { A: { retainedBy: { mainView: 0 } }, B: { retainedBy: { mainView: 1 } } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'B', readTurn: 0 });
// 切回已确认的 A：边界清空、不画线。
list.set({ byId: { A: { retainedBy: { mainView: 1 } }, B: { retainedBy: { mainView: 0 } } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: null });
// 停留在 A 时完成新一轮 → 不画线。
reading.set({ ready: true, items: { A: { completedTurn: 6, readTurn: 5 }, B: { completedTurn: 2, readTurn: 2 } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: null });
// 切到 B，再切回 A（A 的确认尚未返回）→ 捕获 readTurn 5。
list.set({ byId: { A: { retainedBy: { mainView: 0 } }, B: { retainedBy: { mainView: 1 } } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'B', readTurn: null });
list.set({ byId: { A: { retainedBy: { mainView: 1 } }, B: { retainedBy: { mainView: 0 } } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: 5 });
// 快速再往返一次、确认仍未返回：同一已完成轮次不重复画线。
list.set({ byId: { A: { retainedBy: { mainView: 0 } }, B: { retainedBy: { mainView: 1 } } } });
list.set({ byId: { A: { retainedBy: { mainView: 1 } }, B: { retainedBy: { mainView: 0 } } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'A', readTurn: null });
// 断连（ready=false）：清空边界与已画线记录；重连同一条未读记录时重新捕获。
reading.set({ ready: true, items: { A: { completedTurn: 6, readTurn: 5 }, B: { completedTurn: 3, readTurn: 2 } } });
list.set({ byId: { A: { retainedBy: { mainView: 0 } }, B: { retainedBy: { mainView: 1 } } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'B', readTurn: 2 });
reading.set({ ready: false, items: { A: { completedTurn: 6, readTurn: 5 }, B: { completedTurn: 3, readTurn: 2 } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'B', readTurn: null });
reading.set({ ready: true, items: { A: { completedTurn: 6, readTurn: 5 }, B: { completedTurn: 3, readTurn: 2 } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'B', readTurn: 2 });
// 基线已就绪但没有该会话的读取记录（新会话）：本次进入视为已评估；
// 停留期间首个回合完成也不画线（R1 回归）。
reading.set({ ready: true, items: { A: { completedTurn: 6, readTurn: 6 }, B: { completedTurn: 3, readTurn: 3 } } });
list.set({ byId: { A: { retainedBy: { mainView: 0 } }, B: { retainedBy: { mainView: 0 } }, C: { retainedBy: { mainView: 1 } } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'C', readTurn: null });
reading.set({ ready: true, items: { A: { completedTurn: 6, readTurn: 6 }, B: { completedTurn: 3, readTurn: 3 }, C: { completedTurn: 1, readTurn: 0 } } });
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: 'C', readTurn: null });
// 卸载清理。
for (const dispose of disposers.splice(0)) dispose();
assert.deepEqual(plain(t.getDividerBoundary()), { sessionId: null, readTurn: null });

// 首个未读轮次只有 reasoning / tool-call、没有可见回答时，应继续找后续未读轮次（R2 回归）。
const emptyFirst = new Map([
  ['a1', { kind: 'assistant-step', key: 'a1', location: { kind: 'step', turn: { turn: 5 } }, data: { blocks: [{ kind: 'reasoning', text: '想' }, { kind: 'tool-call' }] } }],
  ['a2', { kind: 'assistant-step', key: 'a2', location: { kind: 'step', turn: { turn: 6 } }, data: { finalNode: { seq: 2 }, blocks: [{ kind: 'text', text: '后续回答' }] } }],
]);
const snapEmptyFirst = { order: ['a1', 'a2'], nodes: { get: key => emptyFirst.get(key) } };
assert.equal(t.findFirstUnreadAnswerKey(snapEmptyFirst, 4), 'a2');
assert.equal(t.findFirstUnreadAnswerKey(snapEmptyFirst, 4, true), 'a2');
// 折叠模式下：最后一个 assistant-step 含 tool-call 或缺少 finalNode 时返回 null。
const withTool = new Map([
  ['f1', { kind: 'assistant-step', key: 'f1', location: { kind: 'step', turn: { turn: 7 } }, data: { finalNode: { seq: 1 }, blocks: [{ kind: 'text', text: '含工具' }, { kind: 'tool-call' }] } }],
]);
const snapWithTool = { order: ['f1'], nodes: { get: key => withTool.get(key) } };
assert.equal(t.findFirstUnreadAnswerKey(snapWithTool, 6), 'f1');
assert.equal(t.findFirstUnreadAnswerKey(snapWithTool, 6, true), null);
const snapNoFinal = { order: ['s3'], nodes: { get: key => fixture.get(key) } };
assert.equal(t.findFirstUnreadAnswerKey(snapNoFinal, 2), 's3');
assert.equal(t.findFirstUnreadAnswerKey(snapNoFinal, 2, true), null);

// 步骤详情：失败判定覆盖非零退出码与被信号终止；改动判定要求调用成功且确实有改动。
assert.equal(t.toolResultFailed({ isError: true }), true);
assert.equal(t.toolResultFailed({ error: { code: 'x' } }), true);
assert.equal(t.toolResultFailed({ content: [{ type: 'text', text: 'out\n[exit code: 1]' }] }), true);
assert.equal(t.toolResultFailed({ content: [{ type: 'text', text: 'out\n[exit code: 0]' }] }), false);
assert.equal(t.toolResultFailed({ content: [{ type: 'text', text: 'out\n[exit code: null]' }] }), false);
assert.equal(t.toolResultFailed({ content: [{ type: 'text', text: 'out\n[killed by signal: SIGKILL]' }] }), true);
assert.equal(t.toolResultFailed({ content: [{ type: 'text', text: 'ok' }] }), false);
assert.equal(t.toolResultChanged({ isError: true, meta: { diffs: [{ path: 'a' }] } }, 'apply_patch'), false);
assert.equal(t.toolResultChanged({ meta: { diffs: [{ path: 'a', oldText: null, newText: 'x' }] } }, 'custom_patch'), true);
assert.equal(t.toolResultChanged({}, 'write'), true);
assert.equal(t.toolResultChanged({}, 'read_file'), false);

// 逐字输出：每帧向目标长度推进剩余量的 1/5（至少 1 个字符），不越过目标；到达后保持。
assert.equal(t.nextRevealedLength(0, 10), 2);
assert.equal(t.nextRevealedLength(2, 10), 4);
assert.equal(t.nextRevealedLength(9, 10), 10);
assert.equal(t.nextRevealedLength(0, 1), 1);
assert.equal(t.nextRevealedLength(5, 5), 5);
assert.equal(t.nextRevealedLength(8, 3), 3);
let len = 0;
for (let i = 0; i < 20; i += 1) len = t.nextRevealedLength(len, 40);
assert.equal(len, 40);
// 回答与思考使用同一条 Reasonix Lh 曲线；不再有严格逐字与代码块整块显示的额外规则。
assert.equal(t.fencedCodeRanges, undefined);

assert.equal(t.DEFAULTS.smoothTyping, true);
assert.equal(t.normalize({}).smoothTyping, true);
assert.equal(t.normalize({ smoothTyping: false }).smoothTyping, false);
assert.equal(t.DEFAULTS.stickyPrompt, true);
assert.equal(t.normalize({}).stickyPrompt, true);
assert.equal(t.normalize({ stickyPrompt: false }).stickyPrompt, false);
console.log('dsh-conversation-display smoke: all assertions passed');
