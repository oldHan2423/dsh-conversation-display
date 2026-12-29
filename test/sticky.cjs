// 运行：<node> test/sticky.cjs —— 校验发送消息吸顶：只有真正贴顶时才标记限高并滚到底部。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const storage = new Map();
let definition;
const rafQueue = new Map();
let rafId = 0;
const docListeners = new Map();
const winListeners = new Map();

function addListener(map, type, fn) {
  if (!map.has(type)) map.set(type, new Set());
  map.get(type).add(fn);
}
function removeListener(map, type, fn) {
  const set = map.get(type);
  if (set) set.delete(fn);
}
function emit(map, type, event) {
  const set = map.get(type);
  if (set) for (const fn of [...set]) fn(event);
}
function flushRaf() {
  const pending = [...rafQueue.values()];
  rafQueue.clear();
  for (const cb of pending) cb(0);
}

const rootDataset = {};
const capturedStyles = [];

let itemTop = 112;
const attrs = new Map([['data-chat-flow-kind', 'user']]);
const bubble = { scrollHeight: 108, clientHeight: 108, scrollTop: 0 };
const item = {
  getAttribute(name) { return attrs.has(name) ? attrs.get(name) : null; },
  setAttribute(name, value) { attrs.set(name, String(value)); },
  removeAttribute(name) { attrs.delete(name); },
  getBoundingClientRect() { return { top: itemTop }; },
  querySelectorAll(selector) { return selector === '[data-message-bubble]' ? [bubble] : []; },
};
const scrollEl = {
  scrollTop: 0,
  getBoundingClientRect() { return { top: 76 }; },
  querySelectorAll() { return [item]; },
};

const document = {
  documentElement: { dataset: rootDataset },
  body: {},
  head: { appendChild(el) { capturedStyles.push(el); } },
  createElement() { return { dataset: {}, textContent: '', remove() {} }; },
  querySelector(selector) { return selector === '[data-conversation-scroll]' ? scrollEl : null; },
  addEventListener(type, fn) { addListener(docListeners, type, fn); },
  removeEventListener(type, fn) { removeListener(docListeners, type, fn); },
  visibilityState: 'visible',
};
const windowObj = {
  __ModuleLoader__: { load(d) { definition = d; } },
  localStorage: {
    getItem(key) { return storage.has(key) ? storage.get(key) : null; },
    setItem(key, value) { storage.set(key, String(value)); },
  },
  matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
  addEventListener(type, fn) { addListener(winListeners, type, fn); },
  removeEventListener(type, fn) { removeListener(winListeners, type, fn); },
  requestAnimationFrame(cb) { rafId += 1; rafQueue.set(rafId, cb); return rafId; },
  cancelAnimationFrame(id) { rafQueue.delete(id); },
};
const sandbox = {
  window: windowObj,
  document,
  console,
  requestAnimationFrame: windowObj.requestAnimationFrame,
  cancelAnimationFrame: windowObj.cancelAnimationFrame,
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'client.js'), 'utf8'), sandbox);
const ReactStub = {
  Fragment: 'Fragment',
  createElement() { return null; },
  useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot(); },
  useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}]; },
  useRef(initial) { return { current: initial }; },
  useEffect() {},
};
const app = definition.factory(name => {
  if (name === 'react') return ReactStub;
  throw new Error('unexpected module ' + name);
});
const entries = {
  'conversation.chat.node': [
    { component: function Official() { return null; }, options: { key: 'assistant-step', priority: 0 } },
    { component: function OfficialTool() { return null; }, options: { key: 'tool-call', priority: 0 } },
    { component: function OfficialContext() { return null; }, options: { key: 'context', priority: 0 } },
  ],
  'conversation.chat.flow': [], 'settings.section': [], 'conversation.input.dock': [],
};
const slots = {
  entries(name) { return (entries[name] ||= []); },
  subscribe() { return () => {}; },
  register(options, component) {
    const list = (entries[options.name] ||= []);
    const entry = { component, options };
    list.push(entry);
    return () => { const i = list.indexOf(entry); if (i >= 0) list.splice(i, 1); };
  },
  inject(_name, cb) { const d = cb(); return typeof d === 'function' ? d : () => {}; },
};
app.apply({
  slots,
  effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {}; },
  inject() {},
  get() { return undefined; },
});

// 初始未吸顶（消息自然位置在滚动区顶部之下）：不标记、不滚动气泡。
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), null, '未吸顶不标记');
assert.equal(bubble.scrollTop, 0, '未吸顶不滚动气泡');

// 滚到消息贴住滚动区顶部：标记吸顶，并把气泡滚到底部（显示末尾三行）。
itemTop = 76;
bubble.clientHeight = 86;
emit(docListeners, 'scroll', {});
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), 'true', '吸顶后标记');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), 'true', '超三行气泡折叠');
assert.equal(bubble.scrollTop, 108, '吸顶后气泡滚到底部');

// 滚回未吸顶位置：移除标记，不再滚气泡。
itemTop = 200;
bubble.clientHeight = 108;
bubble.scrollTop = 0;
emit(docListeners, 'scroll', {});
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), null, '离开吸顶位置后移除标记');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), null, '离开吸顶位置后移除折叠标记');

// 再次吸顶：即使高度签名与上次相同，也要重新把气泡滚到底部（离开吸顶后滚动位置被重置）。
itemTop = 76;
bubble.clientHeight = 86;
bubble.scrollTop = 0;
emit(docListeners, 'scroll', {});
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), 'true');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), 'true');
assert.equal(bubble.scrollTop, 108, '再次吸顶后仍滚到底部');

// 折叠后内容变短，浏览器把滚动位置夹回新的底部（消息不再贴顶）：底部视图保持折叠，不反复切换。
scrollEl.scrollHeight = 1166;
scrollEl.clientHeight = 869;
scrollEl.scrollTop = 297;
itemTop = 111;
emit(docListeners, 'scroll', {});
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), 'true', '底部视图保持折叠，避免反复切换');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), 'true', '底部视图保持折叠标记');
// 用户离开底部向上滚动：恢复完整高度。
scrollEl.scrollTop = 100;
emit(docListeners, 'scroll', {});
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), null, '离开底部后移除标记并恢复完整高度');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), null, '离开底部后移除折叠标记');
// 再次滚到贴顶：重新折叠。
itemTop = 76;
scrollEl.scrollTop = 297;
emit(docListeners, 'scroll', {});
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), 'true');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), 'true');
app.__test.patchState({ stickyPrompt: false });
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), null, '关闭吸顶后移除标记');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), null, '关闭吸顶后移除折叠标记');

// 重新开启：回到吸顶状态时重新标记。
app.__test.patchState({ stickyPrompt: true });
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), 'true', '重新开启后按位置重新标记');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), 'true', '重新开启后按内容长度重新标记折叠');

// 不超过三行的短消息吸顶时不折叠，保持原高度。
itemTop = 200;
scrollEl.scrollTop = 100;
emit(docListeners, 'scroll', {});
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), null);
bubble.scrollHeight = 64;
bubble.clientHeight = 64;
bubble.scrollTop = 0;
itemTop = 76;
emit(docListeners, 'scroll', {});
flushRaf();
assert.equal(item.getAttribute('data-dcd-prompt-stuck'), 'true', '短消息贴顶同样标记并铺背景，避免与下方文字重叠');
assert.equal(item.getAttribute('data-dcd-prompt-folded'), null, '短消息不折叠');
assert.equal(bubble.scrollTop, 0, '短消息不滚动气泡');

console.log('dsh-conversation-display sticky: all assertions passed');
