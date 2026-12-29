// 运行：<node> test/reveal.cjs —— 用最小 React Hooks 运行时验证逐字输出（smooth typing）状态机。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const storage = new Map();
let definition;

// 最小 requestAnimationFrame 队列：手动逐帧推进。
const rafs = new Map();
let rafSeq = 0;
let reduceMotion = false;
let visibilityState = 'visible';
const documentListeners = new Map();
const motionListeners = new Set();

// 最小 React Hooks 运行时。
let active = null;
let hidx = 0;
let nextEffects = null;
const pending = new Set();
function requestRender(inst) { pending.add(inst); }
const React = {
  Fragment: 'Fragment',
  createElement(type, props, ...children) {
    return { type, props: Object.assign({}, props || {}, { children }) };
  },
  useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot(); },
  useState(init) {
    const inst = active;
    const i = hidx++;
    if (!(i in inst.hooks)) inst.hooks[i] = typeof init === 'function' ? init() : init;
    const set = (value) => {
      const cur = inst.hooks[i];
      const next = typeof value === 'function' ? value(cur) : value;
      if (next === cur) return;
      inst.hooks[i] = next;
      requestRender(inst);
    };
    return [inst.hooks[i], set];
  },
  useRef(init) {
    const inst = active;
    const i = hidx++;
    if (!(i in inst.hooks)) inst.hooks[i] = { current: init };
    return inst.hooks[i];
  },
  useEffect(fn, deps) {
    const i = hidx++;
    nextEffects[i] = { fn, deps: deps ? deps.slice() : undefined };
  },
};
function createInstance() { return { hooks: {}, effectDeps: {}, cleanups: {}, hooksCount: 0 }; }
function render(inst, comp, props) {
  inst.comp = comp; inst.props = props;
  active = inst; hidx = 0; nextEffects = {};
  const out = comp(props);
  if (hidx !== inst.hooksCount) {
    if (inst.hooksCount !== 0 && hidx !== inst.hooksCount) throw new Error('hook count changed: ' + inst.hooksCount + ' -> ' + hidx);
    inst.hooksCount = hidx;
  }
  for (const key of Object.keys(nextEffects)) {
    const i = Number(key);
    const next = nextEffects[key];
    const prev = inst.effectDeps[i];
    const changed = !prev || !next.deps || prev.length !== next.deps.length || next.deps.some((d, j) => !Object.is(d, prev[j]));
    if (!changed) continue;
    if (typeof inst.cleanups[i] === 'function') inst.cleanups[i]();
    inst.effectDeps[i] = next.deps;
    inst.cleanups[i] = next.fn();
  }
  return out;
}
function flush() {
  let guard = 0;
  while (pending.size > 0) {
    if (guard++ > 100) throw new Error('render loop did not settle');
    const list = [...pending];
    pending.clear();
    for (const inst of list) render(inst, inst.comp, inst.props);
  }
}
function stepFrame() {
  const first = rafs.entries().next().value;
  if (!first) return false;
  rafs.delete(first[0]);
  first[1]();
  flush();
  return true;
}
function unmount(inst) {
  for (const key of Object.keys(inst.cleanups)) {
    if (typeof inst.cleanups[key] === 'function') inst.cleanups[key]();
  }
  inst.cleanups = {};
}

const sandbox = {
  window: {
    __ModuleLoader__: { load(d) { definition = d; } },
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null; },
      setItem(key, value) { storage.set(key, String(value)); },
    },
    matchMedia() {
      return {
        get matches() { return reduceMotion; },
        addEventListener(_type, fn) { motionListeners.add(fn); },
        removeEventListener(_type, fn) { motionListeners.delete(fn); },
      };
    },
  },
  document: {
    documentElement: { dataset: {} },
    head: { appendChild() {} },
    createElement() { return { dataset: {}, remove() {} }; },
    get visibilityState() { return visibilityState; },
    addEventListener(type, fn) {
      if (!documentListeners.has(type)) documentListeners.set(type, new Set());
      documentListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { if (documentListeners.has(type)) documentListeners.get(type).delete(fn); },
  },
  requestAnimationFrame(cb) { rafSeq += 1; rafs.set(rafSeq, cb); return rafSeq; },
  cancelAnimationFrame(id) { rafs.delete(id); },
  console,
};
sandbox.window.requestAnimationFrame = sandbox.requestAnimationFrame;
sandbox.window.cancelAnimationFrame = sandbox.cancelAnimationFrame;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'client.js'), 'utf8'), sandbox);
const mod = definition.factory(name => { if (name === 'react') return React; throw new Error('unexpected module ' + name); });

// 最小 Cordis 上下文与 Slot 注册表。
const entries = {};
const listeners = {};
const disposers = [];
const slots = {
  entries(name) { return (entries[name] ||= []); },
  subscribe(name, fn) { (listeners[name] ||= new Set()).add(fn); return () => listeners[name].delete(fn); },
  register(options, component) {
    const list = (entries[options.name] ||= []);
    const entry = { component, options: Object.assign({}, options) };
    list.push(entry);
    return () => { const i = list.indexOf(entry); if (i >= 0) list.splice(i, 1); };
  },
  inject(_name, cb) { const d = cb(); return typeof d === 'function' ? d : () => {}; },
};
entries['conversation.chat.node'] = [
  { component: function Official() { return null; }, options: { key: 'assistant-step', priority: 0 } },
  { component: function OfficialTool() { return null; }, options: { key: 'tool-call', priority: 0 } },
];
entries['conversation.chat.flow'] = [];
entries['settings.section'] = [];
entries['conversation.input.dock'] = [];
const ctx = {
  slots,
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); },
  inject(deps, cb) { if (Array.isArray(deps) && deps[0] === 'uiSession.sessionStatus') cb({ get() { return undefined; }, effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d); } }); },
  get() { return undefined; },
};
mod.apply(ctx);
const shadow = entries['conversation.chat.node'].find(e => e.options.key === 'assistant-step' && e.options.priority === -5);
assert.ok(shadow && typeof shadow.component === 'function', 'assistant-step 影子条目已注册');
const ThinkingStep = shadow.component;

function propsWith(text, status, groupPart) {
  return {
    sessionId: 's1', groupPart,
    node: { key: 'n1', kind: 'assistant-step', data: { status: status || 'running', blocks: [{ kind: 'text', text }] } },
    useChat: () => [],
    usePresentation: () => ({ settledReasoningPreview: false }),
    useDisclosure: () => { throw new Error('不应调用组件级 useDisclosure'); },
    t: key => key,
  };
}
function shownText(out) { return out.props.node.data.blocks[0].text; }

// 1. 流式开始时从空逐帧揭示，不越过目标。
assert.equal(mod.__test.getState().smoothTyping, true);
const inst = createInstance();
let out = render(inst, ThinkingStep, propsWith('', 'running'));
assert.equal(shownText(out), '');
out = render(inst, ThinkingStep, propsWith('ABCDEFGHIJ', 'running'));
assert.equal(shownText(out), '');
assert.ok(rafs.size >= 1, '已调度逐字动画帧');
const seen = [];
for (let i = 0; i < 12 && shownText(out).length < 10; i++) {
  assert.equal(stepFrame(), true);
  out = render(inst, ThinkingStep, propsWith('ABCDEFGHIJ', 'running'));
  seen.push(shownText(out));
}
assert.equal(shownText(out), 'ABCDEFGHIJ');
assert.deepEqual(seen.slice(0, 4), ['AB', 'ABCD', 'ABCDEF', 'ABCDEFG'], '回答正文沿用 Reasonix 的 Lh 追赶曲线：每帧推进剩余量的 1/5');
let last = 0;
for (const s of seen) { assert.ok(s.length >= last, '显示长度单调不减'); last = s.length; }

// 2. 新分块到达后继续追赶，不重头开始。
out = render(inst, ThinkingStep, propsWith('ABCDEFGHIJKLMNOPQRST', 'running'));
assert.equal(shownText(out), 'ABCDEFGHIJ');
let guard = 0;
while (shownText(out).length < 20 && guard++ < 30) { stepFrame(); out = render(inst, ThinkingStep, propsWith('ABCDEFGHIJKLMNOPQRST', 'running')); }
assert.equal(shownText(out), 'ABCDEFGHIJKLMNOPQRST');

// 3. 与 Reasonix Lh 一致：流式结束后立即恢复全文并停止动画（回答与思考行为相同）。
const instSettled = createInstance();
out = render(instSettled, ThinkingStep, propsWith('ABCDEFGHIJ', 'running'));
stepFrame(); flush();
out = render(instSettled, ThinkingStep, propsWith('ABCDEFGHIJ', 'running'));
assert.equal(shownText(out), 'AB');
out = render(instSettled, ThinkingStep, propsWith('ABCDEFGHIJ', 'settled'));
assert.equal(shownText(out), 'ABCDEFGHIJ');
assert.equal(rafs.size, 0, '流式结束后不再有待执行的动画帧');

// 4. 关闭「逐字输出」：即使流式中也直接显示全文，不调度动画。
mod.__test.patchState({ smoothTyping: false });
const instOff = createInstance();
out = render(instOff, ThinkingStep, propsWith('正文直接显示', 'running'));
assert.equal(shownText(out), '正文直接显示');
assert.equal(rafs.size, 0);
mod.__test.patchState({ smoothTyping: true });

// 5. prefers-reduced-motion: reduce：直接显示全文。
reduceMotion = true;
const instReduce = createInstance();
out = render(instReduce, ThinkingStep, propsWith('减少动态效果', 'running'));
assert.equal(shownText(out), '减少动态效果');
assert.equal(rafs.size, 0);
reduceMotion = false;

// 6. 按座位选择块：推理座位揭示 reasoning 块，回答座位揭示 text 块。
function makeSeatProps(groupPart) {
  return {
    sessionId: 's1', groupPart,
    node: { key: 'n2', kind: 'assistant-step', data: { status: 'running', blocks: [
      { kind: 'reasoning', text: '先想一下这个问题' }, { kind: 'text', text: '先想一下这个问题再回答' },
    ] } },
    useChat: () => [],
    usePresentation: () => ({ settledReasoningPreview: false }),
    t: key => key,
  };
}
const instR = createInstance();
out = render(instR, ThinkingStep, makeSeatProps('reasoning'));
const instA = createInstance();
let outA = render(instA, ThinkingStep, makeSeatProps('response'));
// 两个座位各自有自己的动画实例，且都未被其它块的完整文本影响；推理块首帧即显示到第一个非空白字符。
assert.equal(out.props.node.data.blocks[0].text, '先');
assert.equal(outA.props.node.data.blocks[1].text, '');
assert.equal(out.props.node.data.blocks[1].text, '先想一下这个问题再回答');
for (let i = 0; i < 30; i++) {
  if (shownTextFrom(out, 0).length < 8 || shownTextFrom(outA, 1).length < 11) {
    if (!stepFrame()) break;
    out = render(instR, ThinkingStep, makeSeatProps('reasoning'));
    outA = render(instA, ThinkingStep, makeSeatProps('response'));
  }
}
assert.equal(out.props.node.data.blocks[0].text, '先想一下这个问题');
assert.equal(outA.props.node.data.blocks[1].text, '先想一下这个问题再回答');

function shownTextFrom(o, index) { return o.props.node.data.blocks[index].text; }

// 7. 卸载清理待执行帧。
const instU = createInstance();
out = render(instU, ThinkingStep, propsWith('清理测试文本', 'running'));
assert.ok(rafs.size > 0);
unmount(instU);
flush();
assert.equal(rafs.size, 0, '卸载后取消动画帧');

// 8. rAF 尚未执行时新分块到达：取消旧帧并按新目标继续追赶，不重头开始。
const instGrow = createInstance();
out = render(instGrow, ThinkingStep, propsWith('12345', 'running'));
assert.equal(shownText(out), '');
assert.ok(rafs.size > 0);
// 未推进任何帧就到达更长文本。
out = render(instGrow, ThinkingStep, propsWith('12345abcdefghij', 'running'));
assert.equal(shownText(out), '');
assert.equal(rafs.size, 1, '旧帧已取消，只保留一个新帧');
stepFrame(); flush();
out = render(instGrow, ThinkingStep, propsWith('12345abcdefghij', 'running'));
assert.equal(shownText(out), '123');  // Reasonix Lh：从 0 到 15，第一帧前进 ceil(15/5)=3 个字符

// 9. 正在动画的已挂载实例关闭开关：立即显示全文并取消待执行帧。
mod.__test.patchState({ smoothTyping: false });
out = render(instGrow, ThinkingStep, propsWith('12345abcdefghij', 'running'));
assert.equal(shownText(out), '12345abcdefghij');
assert.equal(rafs.size, 0);
mod.__test.patchState({ smoothTyping: true });

// 10. 重试/替换（文本不是上一次的前缀且更短）：重置进度，从新文本开头按 Lh 曲线揭示。
const instReplace = createInstance();
out = render(instReplace, ThinkingStep, propsWith('ABCDEFGHIJKLMNOP', 'running'));
for (let i = 0; i < 3; i++) { stepFrame(); flush(); out = render(instReplace, ThinkingStep, propsWith('ABCDEFGHIJKLMNOP', 'running')); }
assert.ok(shownText(out).length > 0);
// 重试后文本被替换成一段更短、不同内容的文本。
out = render(instReplace, ThinkingStep, propsWith('新回答', 'running'));
assert.equal(shownText(out), '');
for (let i = 0; i < 10 && shownText(out).length < 3; i++) { stepFrame(); flush(); out = render(instReplace, ThinkingStep, propsWith('新回答', 'running')); }
assert.equal(shownText(out), '新回答');

// 11. 同一节点追加新块导致目标块切换：新块重新从零开始揭示。
const instSwitch = createInstance();
function twoBlocks(second) {
  return {
    sessionId: 's1', groupPart: 'response',
    node: { key: 'n3', kind: 'assistant-step', data: { status: 'running', blocks: [
      { kind: 'text', text: 'ABCDEFGHIJ' }, { kind: 'text', text: second },
    ] } },
    useChat: () => [],
    usePresentation: () => ({ settledReasoningPreview: false }),
    t: key => key,
  };
}
out = render(instSwitch, ThinkingStep, twoBlocks(''));
assert.equal(out.props.node.data.blocks[1].text, '');
out = render(instSwitch, ThinkingStep, twoBlocks('XYZ'));
assert.equal(out.props.node.data.blocks[1].text, '');
stepFrame(); flush();
out = render(instSwitch, ThinkingStep, twoBlocks('XYZ'));
assert.equal(out.props.node.data.blocks[1].text, 'X');
assert.equal(out.props.node.data.blocks[0].text, 'ABCDEFGHIJ');
unmount(instSwitch);
rafs.clear();

// 12. 未分组时取最后一个 text/reasoning 块（后面是 reasoning 则动画 reasoning）。
const instNone = createInstance();
const noneProps = {
  sessionId: 's1',
  node: { key: 'n4', kind: 'assistant-step', data: { status: 'running', blocks: [
    { kind: 'text', text: '先写文字' }, { kind: 'reasoning', text: '再想一下' },
  ] } },
  useChat: () => [],
  usePresentation: () => ({ settledReasoningPreview: false }),
  t: key => key,
};
out = render(instNone, ThinkingStep, noneProps);
assert.equal(out.props.node.data.blocks[0].text, '先写文字');
assert.equal(out.props.node.data.blocks[1].text, '再');
unmount(instNone);
rafs.clear();

// 13. 代理对不会被劈开（emoji 占两个 code unit）：每个中间前缀都是完整字符串。
const instEmoji = createInstance();
const emojiProps = { sessionId: 's1', node: { key: 'n5', kind: 'assistant-step', data: { status: 'running', blocks: [
  { kind: 'text', text: '😀😀😀😀😀' },
] } }, useChat: () => [], usePresentation: () => ({ settledReasoningPreview: false }), t: key => key };
out = render(instEmoji, ThinkingStep, emojiProps);
for (let i = 0; i < 20; i++) {
  const t = out.props.node.data.blocks[0].text;
  assert.equal(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(t), false, '前缀不含落单的高位代理项: ' + JSON.stringify(t));
  if (t === '😀😀😀😀😀') break;
  stepFrame(); flush(); out = render(instEmoji, ThinkingStep, emojiProps);
}
assert.equal(out.props.node.data.blocks[0].text, '😀😀😀😀😀');

// 14. 页面隐藏（visibilitychange）：立即全文并取消待执行帧；恢复可见后已到达文本保持全文，新分块继续动画。
const instHidden = createInstance();
out = render(instHidden, ThinkingStep, propsWith('VISIBILITY-TEST', 'running'));
assert.equal(shownText(out), '');
assert.ok(rafs.size > 0);
visibilityState = 'hidden';
for (const fn of [...(documentListeners.get('visibilitychange') || [])]) fn();
flush();
out = render(instHidden, ThinkingStep, propsWith('VISIBILITY-TEST', 'running'));
assert.equal(shownText(out), 'VISIBILITY-TEST');
assert.equal(rafs.size, 0);
visibilityState = 'visible';
for (const fn of [...(documentListeners.get('visibilitychange') || [])]) fn();
flush();
out = render(instHidden, ThinkingStep, propsWith('VISIBILITY-TEST', 'running'));
assert.equal(shownText(out), 'VISIBILITY-TEST');
// 恢复可见后到达新分块：从已到达位置继续追赶。
out = render(instHidden, ThinkingStep, propsWith('VISIBILITY-TEST-EXTRA', 'running'));
assert.equal(shownText(out), 'VISIBILITY-TEST');
for (let i = 0; i < 40 && shownText(out) !== 'VISIBILITY-TEST-EXTRA'; i++) { stepFrame(); flush(); out = render(instHidden, ThinkingStep, propsWith('VISIBILITY-TEST-EXTRA', 'running')); }
assert.equal(shownText(out), 'VISIBILITY-TEST-EXTRA');

// 15. 偏好设置减少动态效果在动画过程中开启：立即全文并停止动画。
const instMotion = createInstance();
out = render(instMotion, ThinkingStep, propsWith('MOTION-TEST', 'running'));
assert.equal(shownText(out), '');
assert.ok(rafs.size > 0);
reduceMotion = true;
for (const fn of [...motionListeners]) fn();
flush();
out = render(instMotion, ThinkingStep, propsWith('MOTION-TEST', 'running'));
assert.equal(shownText(out), 'MOTION-TEST');
assert.equal(rafs.size, 0);
reduceMotion = false;

// 16. 推理块从空文本增长到非空时，首帧仍显示到第一个非空白字符。
const instEmptyReasoning = createInstance();
function reasoningProps(text) {
  return { sessionId: 's1', groupPart: 'reasoning', node: { key: 'n6', kind: 'assistant-step', data: { status: 'running', blocks: [{ kind: 'reasoning', text }] } }, useChat: () => [], usePresentation: () => ({ settledReasoningPreview: false }), t: key => key };
}
out = render(instEmptyReasoning, ThinkingStep, reasoningProps(''));
assert.equal(out.props.node.data.blocks[0].text, '');
out = render(instEmptyReasoning, ThinkingStep, reasoningProps('先想一下'));
assert.equal(out.props.node.data.blocks[0].text, '先');

// 17. 回答中的围栏代码块不再有例外：与普通正文共用同一条 Lh 追赶曲线，不会整块跳过。
unmount(instEmptyReasoning);
rafs.clear();
const codeAnswer = '开头\n```sql\nSELECT *\nFROM users;\n```\n结尾';
const codeStart2 = codeAnswer.indexOf('```sql');
const codeEnd2 = codeAnswer.indexOf('```\n结尾') + 3;
const instCode = createInstance();
out = render(instCode, ThinkingStep, propsWith('', 'running'));
out = render(instCode, ThinkingStep, propsWith(codeAnswer, 'running'));
assert.equal(shownText(out), '');
const codeExpected = [];
let codeLen = 0;
while (codeLen < codeAnswer.length) {
  codeLen = Math.min(codeAnswer.length, codeLen + Math.max(1, Math.ceil((codeAnswer.length - codeLen) / 5)));
  codeExpected.push(codeAnswer.slice(0, codeLen));
}
for (let i = 0; i < codeExpected.length; i++) {
  assert.equal(stepFrame(), true);
  flush();
  out = render(instCode, ThinkingStep, propsWith(codeAnswer, 'running'));
  assert.equal(shownText(out), codeExpected[i], '代码块与普通正文同样按 Lh 曲线推进');
}
assert.equal(shownText(out), codeAnswer);
assert.ok(codeExpected.some(s => s.length > codeStart2 + 3 && s.length < codeEnd2), '代码块内部的前缀也会被逐帧揭示，没有整块显示例外');
out = render(instCode, ThinkingStep, propsWith(codeAnswer, 'settled'));
assert.equal(shownText(out), codeAnswer);
assert.equal(rafs.size, 0);

console.log('dsh-conversation-display reveal: all assertions passed');
