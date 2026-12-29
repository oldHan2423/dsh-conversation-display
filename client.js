// dsh-conversation-display · 浏览器端：Reasonix Studio 风格的「对话显示」设置页。
window.__ModuleLoader__.load({
  id: 'dsh-conversation-display',
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    var React = require('react');
    var h = React.createElement;
    var PLUGIN = 'dsh-conversation-display';
    var KEY = 'dsh-conversation-display';
    // 与宿主端注入的「思考语言」提示消息 source.kind 一致；这类上下文消息不在对话界面显示。
    var LANGUAGE_MESSAGE_KIND = 'dsh-conversation-display:thinking-language';
    var PART_MODES = {
      thinking: ['folded', 'live', 'open'],
      activity: ['folded', 'live', 'changed', 'open'],
      steps: ['folded', 'failed', 'changed', 'open'],
      output: ['folded', 'open'],
      compaction: ['folded', 'open'],
    };
    var PART_LABEL = {
      thinking: '思考过程', activity: '执行过程', steps: '步骤详情', output: '长输出', compaction: '压缩归档',
    };
    var PART_DESC = {
      thinking: '模型作答前的推理',
      activity: '一轮中连续的工具调用，收起后只剩一行摘要',
      steps: '每一步的参数、输出与文件差异',
      output: '终端命令输出：限高时可在框内滚动，完整时全部展开',
      compaction: '上下文压缩后，模型读回较早内容的位置和说明',
    };
    var MODE_LABEL = {
      folded: '收起', live: '进行中展开', failed: '失败时展开', changed: '改动时展开', open: '展开',
    };
    var OUTPUT_LABEL = { folded: '限高', open: '完整' };
    var DEFAULTS = {
      foldWork: false,
      modes: { thinking: 'folded', activity: 'live', steps: 'failed', output: 'folded', compaction: 'folded' },
      thinkingPreview: false,
      changedFiles: true,
      fileDelivery: true,
      officePreview: true,
      newAnswerDivider: true,
      smoothTyping: true,
      stickyPrompt: true,
    };
    var PRESETS = [
      { id: 'compact', label: '精简', modes: { thinking: 'folded', activity: 'folded', steps: 'failed', output: 'folded', compaction: 'folded' } },
      { id: 'standard', label: '标准', modes: { thinking: 'folded', activity: 'live', steps: 'failed', output: 'folded', compaction: 'folded' } },
      { id: 'changes', label: '只看改动', modes: { thinking: 'folded', activity: 'changed', steps: 'changed', output: 'folded', compaction: 'folded' } },
      { id: 'full', label: '详尽', modes: { thinking: 'open', activity: 'open', steps: 'open', output: 'open', compaction: 'open' } },
    ];

    function copy(value) { return JSON.parse(JSON.stringify(value)); }
    function normalize(raw) {
      var src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      var modesIn = src.modes && typeof src.modes === 'object' ? src.modes : {};
      var modes = {};
      Object.keys(PART_MODES).forEach(function (part) {
        var value = modesIn[part];
        modes[part] = typeof value === 'string' && PART_MODES[part].indexOf(value) !== -1
          ? value : DEFAULTS.modes[part];
      });
      return {
        foldWork: src.foldWork === true,
        modes: modes,
        thinkingPreview: src.thinkingPreview === true,
        changedFiles: src.changedFiles !== false,
        fileDelivery: src.fileDelivery !== false,
        officePreview: src.officePreview !== false,
        newAnswerDivider: src.newAnswerDivider !== false,
        smoothTyping: src.smoothTyping !== false,
        stickyPrompt: src.stickyPrompt !== false,
      };
    }
    function matchingPreset(modes) {
      for (var i = 0; i < PRESETS.length; i++) {
        var p = PRESETS[i];
        var ok = Object.keys(PART_MODES).every(function (k) { return modes[k] === p.modes[k]; });
        if (ok) return p.id;
      }
      return null;
    }
    function loadState() {
      try {
        var raw = window.localStorage.getItem(KEY);
        return normalize(raw ? JSON.parse(raw) : null);
      } catch (error) {
        return normalize(null);
      }
    }
    var state = loadState();
    var listeners = new Set();
    function subscribe(listener) { listeners.add(listener); return function () { listeners.delete(listener); }; }
    function getSnapshot() { return state; }
    function saveState(next) {
      state = normalize(next);
      try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch (error) { /* 仅当前进程内生效 */ }
      listeners.forEach(function (listener) { listener(); });
    }
    function patchState(patch) { saveState(Object.assign({}, state, patch)); }
    function setPart(part, value) { var modes = Object.assign({}, state.modes); modes[part] = value; saveState(Object.assign({}, state, { modes: modes })); }
    function applyPreset(id) {
      var preset = PRESETS.find(function (p) { return p.id === id; });
      if (preset) saveState(Object.assign({}, state, { modes: copy(preset.modes) }));
    }

    // ---- 样式 ----
    var CSS = [
      '.dcd-section{font:13px/1.5 system-ui,"Segoe UI","Microsoft YaHei",sans-serif;color:inherit;padding:4px 0 28px}',
      '.dcd-head h1{font-size:24px;line-height:1.3;margin:0 0 6px;font-weight:650}',
      '.dcd-head p{margin:0;color:color-mix(in srgb,currentColor 55%,transparent);font-size:12px}',
      '.dcd-chips{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 20px}',
      '.dcd-chip{border:1px solid color-mix(in srgb,currentColor 16%,transparent);border-radius:999px;padding:4px 12px;font-size:12px;color:color-mix(in srgb,currentColor 70%,transparent)}',
      '.dcd-card{border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:12px;background:color-mix(in srgb,currentColor 3%,transparent);padding:18px 22px;margin-bottom:16px}',
      '.dcd-card>h2{font-size:16px;margin:0 0 8px;font-weight:650}',
      '.dcd-sec{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:12px 0}',
      '.dcd-sec+.dcd-sec{border-top:1px solid color-mix(in srgb,currentColor 8%,transparent)}',
      '.dcd-sec-tx{min-width:0;display:flex;flex-direction:column;gap:3px}',
      '.dcd-lb{font-size:13px;font-weight:600;display:flex;align-items:center;gap:8px;white-space:nowrap}',
      '.dcd-ds{font-size:12px;color:color-mix(in srgb,currentColor 52%,transparent)}',
      '.dcd-badge{font-size:11px;font-weight:400;border-radius:5px;padding:1px 6px;background:color-mix(in srgb,currentColor 10%,transparent);color:color-mix(in srgb,currentColor 65%,transparent);white-space:nowrap}',
      '.dcd-now{font-size:12px;color:color-mix(in srgb,currentColor 55%,transparent);align-self:flex-start;margin-top:2px;flex:none;white-space:nowrap}',
      '.dcd-groupbody{border:1px solid color-mix(in srgb,currentColor 9%,transparent);border-radius:10px;margin-top:12px;padding:0 14px 8px;background:color-mix(in srgb,currentColor 2%,transparent)}',
      '.dcd-groupbody>.dcd-sec:first-child{border-top:0}',
      '.dcd-seg{display:inline-flex;flex-wrap:wrap;border-radius:8px;background:color-mix(in srgb,currentColor 6%,transparent);padding:2px;gap:2px;align-self:flex-start}',
      '.dcd-btn{border:0;background:transparent;color:color-mix(in srgb,currentColor 60%,transparent);border-radius:6px;padding:4px 12px;font-size:12px;cursor:pointer;white-space:nowrap;font-family:inherit}',
      '.dcd-btn:hover{color:inherit}',
      '.dcd-btn[aria-checked="true"],.dcd-btn[aria-pressed="true"]{background:color-mix(in srgb,currentColor 14%,transparent);color:inherit;font-weight:600}',
      '.dcd-switch{flex:none;width:36px;height:20px;border-radius:999px;border:0;cursor:pointer;position:relative;background:color-mix(in srgb,currentColor 18%,transparent);transition:background .15s}',
      '.dcd-switch[aria-checked="true"]{background:#2f7cf6}',
      '.dcd-switch:after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}',
      '.dcd-switch[aria-checked="true"]:after{left:18px}',
      '.dcd-foldrow{align-items:center;padding:8px 0}',
      '.dcd-foldrow .dcd-tx{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.dcd-prev{border:1px solid color-mix(in srgb,currentColor 10%,transparent);border-radius:9px;margin:12px 0 14px;background:color-mix(in srgb,currentColor 2%,transparent)}',
      '.dcd-prev figcaption{display:flex;justify-content:space-between;align-items:center;padding:6px 10px 6px 12px;border-bottom:1px solid color-mix(in srgb,currentColor 8%,transparent);font-size:11px;color:color-mix(in srgb,currentColor 50%,transparent)}',
      '.dcd-prevbody{padding:12px 14px 14px;display:flex;flex-direction:column;gap:8px}',
      '.dcd-prevwho{font-size:12px;font-weight:600;color:color-mix(in srgb,currentColor 75%,transparent)}',
      '.dcd-block{border-radius:5px;padding:2px 4px;font-size:12px;min-width:0}',
      '.dcd-block[data-shown="true"]{background:color-mix(in srgb,currentColor 6%,transparent)}',
      '.dcd-sumb{display:flex;gap:8px;align-items:center;color:color-mix(in srgb,currentColor 55%,transparent);font-size:12px}',
      '.dcd-sumb b{font-weight:600}',
      '.dcd-prevlines{display:flex;flex-direction:column;gap:5px;margin:6px 0 0 12px}',
      '.dcd-prevline{height:6px;border-radius:3px;background:color-mix(in srgb,currentColor 10%,transparent)}',
      '.dcd-prevpreview{margin:5px 0 0 14px;padding-left:10px;border-left:1px solid color-mix(in srgb,currentColor 22%,transparent);font-size:11px;color:color-mix(in srgb,currentColor 45%,transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dcd-step{border-radius:5px;padding:3px 6px;font-size:12px}',
      '.dcd-step[data-shown="true"]{background:color-mix(in srgb,currentColor 5%,transparent)}',
      '.dcd-step[data-failed="true"]{box-shadow:inset 0 0 0 1px rgba(224,90,90,.35)}',
      '.dcd-steprow{display:flex;gap:6px;align-items:center;color:color-mix(in srgb,currentColor 55%,transparent)}',
      '.dcd-steprow b{color:color-mix(in srgb,currentColor 85%,transparent);font-weight:600}',
      '.dcd-out{display:flex;flex-direction:column;gap:4px;margin:5px 0 0 10px}',
      '.dcd-more{font-size:11px;color:color-mix(in srgb,currentColor 45%,transparent)}',
      // 由本插件状态驱动的显示开关（通过 html[data-dcd-*] 标记）。
      'html[data-dcd-changed-files="off"] [data-changed-files]{display:none!important}',
      'html[data-dcd-file-delivery="off"] [data-presented-files-row]{display:none!important}',
      // 长输出：只限制终端输出区的预览高度；文件改动、读取、搜索与代码等其他工具卡片不受影响。
      'html[data-dcd-output="folded"] [data-inspect-scope] [data-terminal] [data-terminal-output]{max-height:6rem;overflow-y:auto}',
      'html[data-dcd-output="open"] [data-inspect-scope] [data-terminal] [data-terminal-output]{max-height:none}',
      // 吸顶折叠会改变内容高度：禁用浏览器滚动锚定，避免它自动改写 scrollTop 造成“失顶→解除→恢复→再贴顶”的振荡。
      'html[data-dcd-sticky-prompt="on"] [data-conversation-scroll]{overflow-anchor:none}',
      // 发送消息吸顶：最近一条用户消息（含补充消息）向上滚动时最多到会话滚动区顶部右侧，后续内容继续在窗口内滚动。
      'html[data-dcd-sticky-prompt="on"] [data-conversation-scroll] :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]):not(:has(~ :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]))){position:sticky;top:0;z-index:8}',
      // 只有消息真正贴到滚动区顶部（脚本标记 data-dcd-prompt-stuck）时才铺背景并加内边距；未吸顶保持原样。任何消息贴顶都要铺，避免下方文字透出重叠。
      'html[data-dcd-sticky-prompt="on"] [data-conversation-scroll] :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]):not(:has(~ :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"])))[data-dcd-prompt-stuck="true"]{padding:10px 0 6px;background:var(--dsw-alias-bg-base,#151517)}',
      // 吸顶后最近一条用户消息的气泡超过三行时才折叠为末尾三行（脚本另标 data-dcd-prompt-folded）；短消息不改高度、不改宽度。
      'html[data-dcd-sticky-prompt="on"] [data-conversation-scroll] :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]):not(:has(~ :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"])))[data-dcd-prompt-folded="true"] [data-message-bubble]{box-sizing:content-box;max-height:calc(3 * (22px + var(--dsh-content-font-delta,0px)));overflow-y:auto;scrollbar-width:none}',
      'html[data-dcd-sticky-prompt="on"] [data-conversation-scroll] :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]):not(:has(~ :is([data-chat-flow-kind="user"], [data-chat-flow-kind="steering"])))[data-dcd-prompt-folded="true"] [data-message-bubble]::-webkit-scrollbar{display:none}',
      // 步骤等待与完成效果（参照 Reasonix Studio 工具步骤行）：运行中右侧 11px 旋转圆环（0.6s/圈），完成换为绿色勾并回弹（0.16s）。
      '@keyframes dcd-step-spin{to{transform:rotate(360deg)}}',
      '@keyframes dcd-step-pop{0%{transform:rotate(45deg) scale(0)}70%{transform:rotate(45deg) scale(1.25)}100%{transform:rotate(45deg) scale(1)}}',
      '[data-conversation-scroll] [data-tool][data-state] > div > [data-disclosure-header] > [data-disclosure-row] > span:last-of-type{flex:1 1 auto;min-width:0}',
      '[data-conversation-scroll] [data-tool][data-state="running"] > div > [data-disclosure-header] > [data-disclosure-row]::after,[data-conversation-scroll] [data-tool][data-state="preparing"] > div > [data-disclosure-header] > [data-disclosure-row]::after{content:"";display:block;flex:none;margin-left:auto;margin-right:2px;width:11px;height:11px;box-sizing:border-box;border-radius:50%;border:1.5px solid var(--dsw-alias-label-tertiary);border-top-color:var(--dsw-alias-state-warn-primary);border-right-color:var(--dsw-alias-state-warn-primary);animation:dcd-step-spin .6s linear infinite}',
      '[data-conversation-scroll] [data-tool][data-state="ok"] > div > [data-disclosure-header] > [data-disclosure-row]::after{content:"";display:block;flex:none;margin-left:auto;margin-right:5px;width:6px;height:10px;box-sizing:border-box;border-right:1.5px solid var(--dsw-alias-state-success-primary);border-bottom:1.5px solid var(--dsw-alias-state-success-primary);transform:rotate(45deg);animation:dcd-step-pop .16s cubic-bezier(.34,1.56,.64,1) both}',
      '@media (prefers-reduced-motion:reduce){[data-conversation-scroll] [data-tool][data-state="running"] > div > [data-disclosure-header] > [data-disclosure-row]::after,[data-conversation-scroll] [data-tool][data-state="preparing"] > div > [data-disclosure-header] > [data-disclosure-row]::after,[data-conversation-scroll] [data-tool][data-state="ok"] > div > [data-disclosure-header] > [data-disclosure-row]::after{animation:none}}',
      // 压缩归档折叠块。
      '.dcd-compaction{margin:6px 0;font-size:12px;color:color-mix(in srgb,currentColor 55%,transparent)}',
      '.dcd-compaction>summary{cursor:pointer;display:flex;align-items:center;gap:8px;list-style:none;padding:2px 4px;user-select:none}',
      '.dcd-compaction>summary::-webkit-details-marker{display:none}',
      '.dcd-compaction>summary:before{content:"▸";font-size:10px;opacity:.7}',
      '.dcd-compaction[open]>summary:before{content:"▾"}',
      '.dcd-compaction-meta{opacity:.75}',
      '.dcd-compaction-body{padding:4px 0 2px 12px;border-left:1px solid color-mix(in srgb,currentColor 22%,transparent);margin-left:4px}',
      // 关闭 Office 预览时的提示面板。
      '.dcd-office-off{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;height:100%;min-height:160px;padding:24px;text-align:center;font-size:13px;color:color-mix(in srgb,currentColor 60%,transparent)}',
      '.dcd-office-off-title{font-weight:600;color:inherit;font-size:14px}',
      '.dcd-office-off-desc{font-size:12px;max-width:32em;line-height:1.6}',
      // 新回答分隔线（回到会话时，在新回答前显示）。
      '.dcd-new-answer-divider{display:flex;align-items:center;gap:10px;margin:14px 0 6px;color:#e07a3a;font-size:12px;line-height:18px;font-weight:600;white-space:nowrap}',
      '.dcd-new-answer-line{flex:1;height:1px;min-width:16px;background:linear-gradient(90deg,transparent,currentColor);opacity:.55}',
      '.dcd-new-answer-divider .dcd-new-answer-line:last-child{background:linear-gradient(90deg,currentColor,transparent)}',
      '.dcd-new-answer-label{padding:0 2px}',
    ].join('\n');

    // ---- 基本控件 ----
    function Toggle(props) {
      return h('button', {
        type: 'button', className: 'dcd-switch', role: 'switch', 'aria-checked': props.checked,
        'aria-label': props.label, 'data-action': props.action,
        onClick: function () { props.onChange(!props.checked); },
      });
    }
    function Seg(props) {
      return h('div', { className: 'dcd-seg', role: 'radiogroup', 'aria-label': props.label },
        props.options.map(function (opt) {
          return h('button', {
            key: opt.value, type: 'button', className: 'dcd-btn', role: 'radio',
            'aria-checked': props.value === opt.value, 'data-action': props.action, 'data-value': opt.value,
            onClick: function () { props.onChange(opt.value); },
          }, opt.label);
        }));
    }
    function Row(props) {
      return h('div', { className: 'dcd-sec' },
        h('div', { className: 'dcd-sec-tx' },
          h('span', { className: 'dcd-lb' }, props.title, props.badge ? h('span', { className: 'dcd-badge' }, props.badge) : null),
          h('span', { className: 'dcd-ds' }, props.desc)),
        props.children);
    }
    function RowToggle(props) {
      return h(Row, { title: props.title, desc: props.desc, badge: props.badge },
        props.disabled
          ? h('span', { className: 'dcd-badge', style: { alignSelf: 'center' }, 'data-dcd-unsupported': props.action }, 'DSH 暂不支持')
          : h(Toggle, { checked: props.checked, onChange: props.onChange, label: props.title, action: props.action }));
    }

    // ---- 预览框：与真实折叠判定共用同一套 modes ----
    function isOpen(mode, live, failed, changed) {
      return mode === 'open'
        || (mode === 'live' && !!live)
        || (mode === 'failed' && !!failed)
        || (mode === 'changed' && !!changed);
    }
    function lines(count, mono) {
      return h('span', { className: 'dcd-prevlines', style: mono ? { marginLeft: '0' } : undefined },
        Array.from({ length: count }, function (_, i) {
          return h('span', { key: i, className: 'dcd-prevline', style: { width: [92, 74, 86, 60, 80, 48][i % 6] + '%' } });
        }));
    }
    function Step(props) {
      var body = props.shown ? h('div', { className: 'dcd-out' },
        props.failed ? h('div', { className: 'dcd-ds' }, 'Error: Command failed') : lines(props.long ? (props.outputOpen ? 6 : 3) : 1, true),
        props.long && props.open ? h('span', { className: 'dcd-more' }, props.outputOpen ? '收起' : '展开全部') : null) : null;
      return h('div', { className: 'dcd-step', 'data-shown': props.shown, 'data-failed': props.failed || undefined },
        h('div', { className: 'dcd-steprow' },
          h('span', { 'aria-hidden': 'true' }, props.shown ? '▾' : '▸'),
          h('b', null, props.name), h('span', null, props.arg)),
        body);
    }
    function Preview(props) {
      var modes = props.modes;
      var done = !props.live;
      var thinkOpen = isOpen(modes.thinking, props.live && true);
      // 真实行为：live / changed 都映射为运行中回合平铺显示，历史回合分组收起。
      var activityOpen = isOpen(modes.activity, props.live, false, props.live);
      var stepOpen = function (failed, changed) { return isOpen(modes.steps, false, failed, changed); };
      var compactionOpen = isOpen(modes.compaction);
      var outputOpen = modes.output === 'open';
      return h('figure', { className: 'dcd-prev' },
        h('figcaption', null,
          h('span', null, '预览'),
          h('div', { className: 'dcd-seg' },
            h('button', { type: 'button', className: 'dcd-btn', 'aria-pressed': props.live, onClick: function () { props.onLive(true); } }, '运行中'),
            h('button', { type: 'button', className: 'dcd-btn', 'aria-pressed': !props.live, onClick: function () { props.onLive(false); } }, '已完成'))),
        h('div', { className: 'dcd-prevbody' },
          h('div', { className: 'dcd-prevwho' }, 'reasonix'),
          h('div', { className: 'dcd-block', 'data-shown': thinkOpen },
            h('div', { className: 'dcd-sumb' },
              h('span', null, thinkOpen ? '▾' : '▸'),
              h('span', null, props.live ? '思考中…' : '思考了 6 秒')),
            thinkOpen ? lines(2, false) : (props.thinkingPreview ? h('div', { className: 'dcd-prevpreview' }, '先检查配置，再决定改哪里。') : null)),
          done ? h('div', { className: 'dcd-prevlines', style: { margin: '0 0 2px 0' } }, [0, 1].map(function (i) { return h('span', { key: i, className: 'dcd-prevline', style: { width: [96, 58][i] + '%' } }); })) : null,
          h('div', { className: 'dcd-block', 'data-shown': activityOpen },
            h('div', { className: 'dcd-sumb' },
              h('span', null, activityOpen ? '▾' : '▸'),
              h('span', null, '执行过程'), h('i', { style: { fontStyle: 'normal', opacity: .7 } }, props.live ? '运行中' : '3 项操作 · 1 项失败')),
            activityOpen ? h('div', { className: 'dcd-steps', style: { marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '2px' } },
              h(Step, { name: 'read_file', arg: 'src/app.ts', shown: stepOpen(false, false) }),
              h(Step, { name: 'edit_file', arg: 'src/app.ts', shown: stepOpen(false, true) }),
              h(Step, { name: 'bash', arg: 'npm test', shown: stepOpen(done, false), failed: done, long: true, open: true, outputOpen: outputOpen })) : null),
          h('div', { className: 'dcd-block', 'data-shown': compactionOpen },
            h('div', { className: 'dcd-sumb' },
              h('span', null, compactionOpen ? '▾' : '▸'),
              h('span', null, '查看归档说明')),
            compactionOpen ? lines(2, false) : null)));
    }

    function FoldRow(props) {
      var part = props.part;
      var options = PART_MODES[part].map(function (value) {
        return { value: value, label: part === 'output' ? OUTPUT_LABEL[value] : MODE_LABEL[value] };
      });
      return h('div', { className: 'dcd-sec dcd-foldrow' },
        h('div', { className: 'dcd-tx' }, h('span', { className: 'dcd-lb' }, PART_LABEL[part]), h('span', { className: 'dcd-ds' }, PART_DESC[part])),
        h(Seg, { value: props.value, options: options, label: PART_LABEL[part], action: 'folding.' + part, onChange: function (v) { props.onChange(part, v); } }));
    }

    // ---- 「对话显示」设置页 ----
    function Section() {
      var s = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
      var liveState = React.useState(false);
      var live = liveState[0], setLive = liveState[1];
      var preset = matchingPreset(s.modes);
      var presetLabel = preset ? PRESETS.find(function (p) { return p.id === preset; }).label : '自定义';
      return h('div', { className: 'dcd-section', 'data-plugin': PLUGIN },
        h('div', { className: 'dcd-head' },
          h('h1', null, '对话显示'),
          h('p', null, '对话里显示什么、怎么折叠 · 6 项'),
          h('p', null, '本页设置默认：本机，立即生效；例外的在名字旁标出')),
        h('div', { className: 'dcd-chips' },
          ['折叠中间过程', '会话折叠', '文件改动', 'AI 文件交付卡片', 'Office 文档预览', '新回答分隔线'].map(function (x) {
            return h('span', { key: x, className: 'dcd-chip' }, x);
          })),
        h('div', { className: 'dcd-card' },
          h('h2', null, '过程'),
          h(RowToggle, { title: '折叠中间过程', desc: '回复里工具调用和思考默认收起，只留最后的结论', checked: s.foldWork, onChange: function (v) { patchState({ foldWork: v }); }, action: 'fold-work' }),
          h('div', { className: 'dcd-sec', style: { display: 'block' } },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' } },
              h('div', { className: 'dcd-sec-tx' }, h('span', { className: 'dcd-lb' }, '会话折叠'),
                h('span', { className: 'dcd-ds' }, '会话中各部分默认展开还是收起。失败的步骤与正在运行的操作可以单独处理；已手动展开或收起的块保持原样。')),
              h('span', { className: 'dcd-now' }, presetLabel)),
            h('div', { className: 'dcd-groupbody' },
              h('div', { className: 'dcd-sec' },
                h('div', { className: 'dcd-sec-tx' }, h('span', { className: 'dcd-ds' }, '折叠预设')),
                h(Seg, { value: preset, label: '折叠预设', action: 'folding.preset', options: PRESETS.map(function (p) { return { value: p.id, label: p.label }; }), onChange: applyPreset })),
              h(Preview, { modes: s.modes, live: live, onLive: setLive, thinkingPreview: s.thinkingPreview }),
              Object.keys(PART_MODES).reduce(function (rows, part) {
                rows.push(h(FoldRow, { key: part, part: part, value: s.modes[part], onChange: setPart }));
                if (part === 'thinking') {
                  rows.push(h(RowToggle, { key: 'thinking-preview', title: '收起时预览思考开头', desc: '在思考标题下方显示一行开头文字；思考进行中也显示，展开后隐藏。', checked: s.thinkingPreview, onChange: function (v) { patchState({ thinkingPreview: v }); }, action: 'folding.preview' }));
                }
                return rows;
              }, [])),
            h('div', { className: 'dcd-ds', 'data-dcd-approx-note': '' }, '说明：执行过程「改动时展开」近似为运行中回合平铺、历史回合分组收起；步骤详情「改动时展开」按结果差异元数据或写/编辑类工具名判断；步骤「失败时展开」按 isError/error、非零退出码或信号终止判断。')),
          h(RowToggle, { title: '逐字输出', desc: '回答与思考都按 Reasonix Studio 的逐帧追赶节奏显示（每帧补齐剩余量的 1/5）；系统开启「减少动态效果（prefers-reduced-motion）」时自动关闭动画。', checked: s.smoothTyping, onChange: function (v) { patchState({ smoothTyping: v }); }, action: 'smooth-typing' })),
        h('div', { className: 'dcd-card' },
          h('h2', null, '文件与预览'),
          h(RowToggle, { title: '文件改动', desc: '输入框顶部显示「n 个文件已更改」。', checked: s.changedFiles, onChange: function (v) { patchState({ changedFiles: v }); }, action: 'changed-files' }),
          h(RowToggle, { title: 'AI 文件交付卡片', badge: '新开的会话生效', desc: '生成的文件显示成可以点开的卡片。', checked: s.fileDelivery, onChange: function (v) { patchState({ fileDelivery: v }); }, action: 'file-delivery' }),
          h(RowToggle, { title: 'Office 文档预览', desc: '在工作台里预览 Word、Excel、PPT。', checked: s.officePreview, onChange: function (v) { patchState({ officePreview: v }); }, action: 'office-preview' })),
        h('div', { className: 'dcd-card' },
          h('h2', null, '提示'),
          h(RowToggle, { title: '新回答分隔线', desc: '回到会话时，在新回答前画一条分隔线。', checked: s.newAnswerDivider, onChange: function (v) { patchState({ newAnswerDivider: v }); }, action: 'new-answer-divider' }),
          h(RowToggle, { title: '发送消息吸顶', desc: '向上滚动时，最近发送的消息停在窗口右上角，消息太长时只留末尾三行；回复和其它展开内容继续在窗口内滚动。', checked: s.stickyPrompt, onChange: function (v) { patchState({ stickyPrompt: v }); }, action: 'sticky-prompt' })));
    }

    // 影子条目不能重复声明已被官方条目声明的子槽位，但渲染器仍需要官方条目的
    // children 授权（生成 renderSlot）与共享 store。注册后把这两项引用到影子条目上。
    function adoptOfficialEntry(ctx, slotName, component, official) {
      var entries = ctx.slots.entries(slotName);
      for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (entry.component !== component) continue;
        if (official.children !== undefined) entry.children = official.children;
        if (official.store !== undefined) entry.store = official.store;
        return entry;
      }
      return null;
    }
    // 影子条目管理：等官方条目出现后再注册，官方条目消失（卸载/HMR 重声明）时注销自己，
    // 再次出现时重新挂载并重新引用官方的 children/store。
    function manageShadow(ctx, slotName, component, optionsFor, officialFor, adopt) {
      var disposeShadow = null;
      function findShadow() {
        var entries = ctx.slots.entries(slotName);
        for (var i = 0; i < entries.length; i++) if (entries[i].component === component) return entries[i];
        return null;
      }
      function sync() {
        var official = officialFor();
        var existing = findShadow();
        if (!official || !official.component) {
          if (existing && disposeShadow) { disposeShadow(); disposeShadow = null; }
          return;
        }
        if (!existing) {
          disposeShadow = ctx.slots.register(optionsFor(official), component);
          adopt(ctx, slotName, component, official);
        } else {
          adopt(ctx, slotName, component, official);
        }
      }
      sync();
      var unsubscribe = ctx.slots.subscribe(slotName, sync);
      return function () {
        unsubscribe();
        if (disposeShadow) { disposeShadow(); disposeShadow = null; }
      };
    }

    // ---- 思考过程：包裹官方 assistant-step 渲染器，替换它传给推理行的开合钩子 ----
    // ---- 逐字输出：沿用 Reasonix Studio 的 Lh 显示曲线：回答与思考每帧向当前目标长度推进剩余量的 1/5（至少 1 个字符）。
    // Reasonix 的 1000ms 合批器（pacer）只在页面不可见或视图禁用时排队，可见时每个事件立即进入 Lh；这里不人为加前台延迟。
    function nextRevealedLength(current, target) {
      if (!(target > current)) return target;
      return Math.min(target, current + Math.max(1, Math.ceil((target - current) / 5)));
    }
    // 显示前缀的截断位置：不劈开代理对（emoji 等占两个 UTF-16 code unit 的字符）。
    function revealEnd(text, shown) {
      var end = Math.max(0, Math.min(shown, text.length));
      if (end > 0 && end < text.length) {
        var prev = text.charCodeAt(end - 1);
        var next = text.charCodeAt(end);
        if (prev >= 0xD800 && prev <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) end += 1;
      }
      return end;
    }
    // 推理块首帧至少显示到第一个非空白字符之后，避免官方渲染器因空前缀跳过整行。
    function revealStart(text, isReasoning) {
      if (!isReasoning) return 0;
      var match = /\S/.exec(text);
      if (!match) return 0;
      var unit = text.codePointAt(match.index) > 0xFFFF ? 2 : 1;
      return match.index + unit;
    }
    function useSmoothReveal(text, streaming, enabled, revealKey, isReasoning) {
      var length = typeof text === 'string' ? text.length : 0;
      function readReduce() {
        return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }
      function readVisible() {
        return typeof document === 'undefined' || document.visibilityState !== 'hidden';
      }
      var visibilityState = React.useState(readVisible);
      var visible = visibilityState[0];
      var setVisible = visibilityState[1];
      var motionState = React.useState(readReduce);
      var reduce = motionState[0];
      var setReduce = motionState[1];
      React.useEffect(function () {
        if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
        var onChange = function () { setVisible(readVisible()); };
        document.addEventListener('visibilitychange', onChange);
        return function () { document.removeEventListener('visibilitychange', onChange); };
      }, []);
      React.useEffect(function () {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
        var query = window.matchMedia('(prefers-reduced-motion: reduce)');
        var onChange = function () { setReduce(readReduce()); };
        if (typeof query.addEventListener === 'function') query.addEventListener('change', onChange);
        else if (typeof query.addListener === 'function') query.addListener(onChange);
        else return;
        return function () {
          if (typeof query.removeEventListener === 'function') query.removeEventListener('change', onChange);
          else if (typeof query.removeListener === 'function') query.removeListener(onChange);
        };
      }, []);
      var canAnimate = enabled && length > 0 && !reduce && visible;
      var animRef = React.useRef(null);
      var tickState = React.useState(0);
      var setTick = tickState[1];
      var anim = animRef.current;
      // 目标块切换（key 变化）或文本不是上一次的前缀（重试清空、替换、缩短）时重置进度。
      var sameTarget = !!anim && anim.key === revealKey && text.startsWith(anim.text);
      if (!sameTarget) {
        var autoStart = canAnimate && streaming === true;
        anim = {
          key: revealKey, text: text,
          shown: autoStart ? revealStart(text, isReasoning) : length,
          raf: 0, active: autoStart, streaming: streaming === true,
        };
        animRef.current = anim;
      } else {
        anim.streaming = streaming === true;
        if (!canAnimate) {
          anim.active = false;
          anim.shown = length;
        } else if (anim.shown > length) {
          anim.shown = length;
        }
        if (canAnimate && streaming === true) {
          anim.active = true;
          if (isReasoning) {
            var start = revealStart(text, isReasoning);
            if (anim.shown < start) anim.shown = start;
          }
        }
        // 与 Reasonix Lh 一致：流式结束后立即恢复全文并停止动画。
        if (streaming !== true) {
          anim.active = false;
          anim.shown = length;
        }
      }
      var animate = canAnimate && streaming === true;
      var display = animate ? Math.min(anim.shown, length) : length;
      React.useEffect(function () {
        var current = animRef.current;
        if (!current) return;
        current.text = text;
        if (!animate) {
          if (current.shown !== length) {
            current.shown = length;
            setTick(function (n) { return n + 1; });
          }
          return;
        }
        if (current.shown >= length || current.raf) return;
        var frame = function () {
          current.raf = 0;
          if (animRef.current !== current) return;
          var target = current.text.length;
          if (current.shown >= target) return;
          current.shown = nextRevealedLength(current.shown, target);
          // 先登记下一帧再触发重绘：若重绘同步触发清理/卸载，清理能取到并取消这一帧。
          if (current.shown < target && animRef.current === current && current.streaming === true && current.active !== false) {
            current.raf = requestAnimationFrame(frame);
          }
          setTick(function (n) { return n + 1; });
        };
        current.raf = requestAnimationFrame(frame);
        return function () {
          if (current.raf) {
            cancelAnimationFrame(current.raf);
            current.raf = 0;
          }
        };
      }, [text, animate, revealKey, isReasoning]);
      React.useEffect(function () {
        return function () {
          var current = animRef.current;
          if (current && current.raf) {
            cancelAnimationFrame(current.raf);
            current.raf = 0;
          }
        };
      }, []);
      return display;
    }
    function installThinkingTakeover(ctx) {
      function findOfficial() {
        var entries = ctx.slots.entries('conversation.chat.node');
        for (var i = 0; i < entries.length; i++) {
          var entry = entries[i];
          if (entry.options && entry.options.key === 'assistant-step' && (entry.options.priority || 0) === 0) return entry;
        }
        return null;
      }
      function ThinkingStep(props) {
        var s = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
        var official = findOfficial();
        var streaming = props.node && props.node.data && props.node.data.status === 'running';
        var blocks = props.node && props.node.data && Array.isArray(props.node.data.blocks) ? props.node.data.blocks : [];
        // 按座位选择要逐字揭示的块：推理座位取最后一个 reasoning 块，回答座位取最后一个 text 块；
        // 未分组（groupPart 为空）时取最后一个 text/reasoning 块。
        var targetIndex = -1;
        var targetKind = props.groupPart === 'reasoning' ? 'reasoning' : props.groupPart === 'response' ? 'text' : null;
        for (var bi = blocks.length - 1; bi >= 0; bi--) {
          var candidate = blocks[bi];
          if (!candidate || typeof candidate.text !== 'string') continue;
          if (targetKind !== null ? candidate.kind === targetKind : (candidate.kind === 'text' || candidate.kind === 'reasoning')) {
            targetIndex = bi;
            break;
          }
        }
        var lastBlock = targetIndex >= 0 ? blocks[targetIndex] : null;
        var revealText = lastBlock ? lastBlock.text : '';
        var revealKey = (props.node && props.node.key ? props.node.key : '') + '|' + (lastBlock ? lastBlock.kind : '') + '|' + targetIndex + '|' + (props.groupPart || '');
        var revealed = useSmoothReveal(revealText, streaming === true && !!props.node, s.smoothTyping !== false,
          revealKey, lastBlock ? lastBlock.kind === 'reasoning' : false);
        var prefixEnd = revealEnd(revealText, revealed);
        var nodeForOfficial = props.node;
        if (lastBlock && prefixEnd < revealText.length) {
          var nextBlocks = blocks.slice();
          nextBlocks[targetIndex] = Object.assign({}, lastBlock, { text: revealText.slice(0, prefixEnd) });
          nodeForOfficial = Object.assign({}, props.node, {
            data: Object.assign({}, props.node.data, { blocks: nextBlocks }),
          });
        }
        function thinkingDisclosure() {
          // 手动开合只保存在当前组件实例内存中（不跨刷新/重挂载），避免用 React.useId 当作跨挂载的稳定块 ID。
          var pair = React.useState(null);
          var manual = pair[0];
          var setManual = pair[1];
          var mode = s.modes.thinking;
          var autoOpen = mode === 'open' || (mode === 'live' && streaming);
          var expanded = manual === null ? autoOpen : manual;
          function setExpanded(open) {
            setManual(open);
          }
          return {
            expanded: expanded,
            setExpanded: setExpanded,
            toggle: function () { setExpanded(!expanded); },
          };
        }
        var originalUsePresentation = props.usePresentation;
        var preview = s.thinkingPreview;
        var usePresentation = function (selector) {
          return originalUsePresentation(function (policy) {
            return selector(Object.assign({}, policy, { settledReasoningPreview: preview }));
          });
        };
        if (!official || !official.component) return null;
        return h(official.component, Object.assign({}, props, {
          node: nodeForOfficial,
          useDisclosure: thinkingDisclosure, usePresentation: usePresentation,
        }));
      }
      ctx.slots.inject('conversation.chat.node', function () {
        return manageShadow(ctx, 'conversation.chat.node', ThinkingStep, function () {
          return {
            name: 'conversation.chat.node', key: 'assistant-step', priority: -5,
            locale: 'chat',
            inject: function (sessionId) {
              var own = findOfficial();
              return own && own.inject ? own.inject(sessionId) || {} : {};
            },
          };
        }, findOfficial, adoptOfficialEntry);
      });
    }

    // ---- 步骤详情：包裹官方 tool-call 渲染器，给每个 toolview 换开合钩子 ----
    var TOOL_FOLDS_KEY = 'dsh-conversation-display:tool-folds';
    var CHANGE_TOOLS = {
      write: 1, edit: 1, apply_patch: 1, write_file: 1, edit_file: 1, file_write: 1, file_edit: 1,
      multi_edit: 1, str_replace_editor: 1,
    };
    // 与官方 Bash 行一致：工具调用成功但结果文本末尾带非零退出码或被信号终止，也按失败处理。
    function toolResultFailed(block) {
      if (!block) return false;
      if (block.isError === true || !!block.error) return true;
      var content = block.content;
      if (!Array.isArray(content) || content.length !== 1) return false;
      var only = content[0];
      if (!only || only.type !== 'text' || typeof only.text !== 'string') return false;
      var text = only.text;
      var exit = /\n\[exit code: (-?\d+|null)\]$/.exec(text);
      if (exit && exit[1] !== 'null' && Number(exit[1]) !== 0) return true;
      return /\n\[killed by signal: [^\]\n]+\]$/.test(text);
    }
    // 真实发生文件改动：结果成功、且结果元数据带非空 diffs，或属于写/编辑类工具且调用成功。
    function toolResultChanged(block, toolName) {
      if (!block || block.isError === true || block.error) return false;
      var meta = block.meta;
      if (meta && typeof meta === 'object' && Array.isArray(meta.diffs) && meta.diffs.length > 0) return true;
      return !!CHANGE_TOOLS[toolName];
    }
    function readToolFolds() {
      try {
        var raw = window.localStorage.getItem(TOOL_FOLDS_KEY);
        var value = raw ? JSON.parse(raw) : {};
        return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
      } catch (error) { return {}; }
    }
    function writeToolFold(key, open) {
      var map = readToolFolds();
      map[key] = open;
      var keys = Object.keys(map);
      if (keys.length > 500) keys.slice(0, keys.length - 500).forEach(function (old) { delete map[old]; });
      try { window.localStorage.setItem(TOOL_FOLDS_KEY, JSON.stringify(map)); } catch (error) { /* 仅当前进程内生效 */ }
    }
    function installToolTakeover(ctx) {
      function findOfficialTool() {
        var entries = ctx.slots.entries('conversation.chat.node');
        for (var i = 0; i < entries.length; i++) {
          var entry = entries[i];
          if (entry.options && entry.options.key === 'tool-call' && (entry.options.priority || 0) === 0) return entry;
        }
        return null;
      }
      function ToolCallShadow(props) {
        var s = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
        var official = findOfficialTool();
        if (!official || !official.component) return null;
        var renderSlot = function (name, owner, opts) {
          if (name === 'tool.call.toolview' && owner && owner.useDisclosure) {
            var useToolDisclosure = function () {
              // 以工具调用 ID（callId）作为稳定键；无 callId 时只保存在内存中。
              var storageKey = owner.callId ? (props.sessionId || '') + '|tool|' + owner.callId : '';
              var pair = React.useState(function () {
                if (!storageKey) return null;
                var initial = readToolFolds()[storageKey];
                return typeof initial === 'boolean' ? initial : null;
              });
              var manual = pair[0];
              var setManual = pair[1];
              var result = owner.phase === 'result';
              var block = owner.block || {};
              var failed = result && toolResultFailed(block);
              var running = !result;
              var changed = result && toolResultChanged(block, owner.toolName);
              var mode = s.modes.steps;
              var autoOpen = running || mode === 'open' || (mode === 'failed' && failed) || (mode === 'changed' && changed);
              var expanded = manual === null ? autoOpen : manual;
              function setExpanded(open) { if (storageKey) writeToolFold(storageKey, open); setManual(open); }
              return { expanded: expanded, setExpanded: setExpanded, toggle: function () { setExpanded(!expanded); } };
            };
            return props.renderSlot(name, Object.assign({}, owner, { useDisclosure: useToolDisclosure }), opts);
          }
          return props.renderSlot(name, owner, opts);
        };
        return h(official.component, Object.assign({}, props, { renderSlot: renderSlot }));
      }
      ctx.slots.inject('conversation.chat.node', function () {
        return manageShadow(ctx, 'conversation.chat.node', ToolCallShadow, function () {
          return {
            name: 'conversation.chat.node', key: 'tool-call', priority: -5,
            locale: 'conversation',
            inject: function (sessionId) {
              var own = findOfficialTool();
              return own && own.inject ? own.inject(sessionId) || {} : {};
            },
          };
        }, findOfficialTool, adoptOfficialEntry);
      });
    }

    // ---- 整段会话流程：替换官方 ChatFlow 的展示策略（折叠中间过程 / 活动分组） ----
    // ---- 新回答分隔线：记录本次进入会话时上次已读的轮次，仅内存，不跨刷新 ----
    var dividerBoundary = { sessionId: null, readTurn: null };
    var dividerListeners = new Set();
    // 每个会话已经画过分隔线的最高已完成轮次；避免快速切换会话、确认尚未返回时重复画线。
    var dividerShownTurn = {};
    function getDividerBoundary() { return dividerBoundary; }
    function subscribeDividerBoundary(listener) {
      dividerListeners.add(listener);
      return function () { dividerListeners.delete(listener); };
    }
    function setDividerBoundary(sessionId, readTurn) {
      if (dividerBoundary.sessionId === sessionId && dividerBoundary.readTurn === readTurn) return;
      dividerBoundary = { sessionId: sessionId, readTurn: readTurn };
      dividerListeners.forEach(function (listener) { listener(); });
    }
    function resetDividerTracking() {
      dividerShownTurn = {};
      setDividerBoundary(null, null);
    }
    function hasVisibleReply(blocks) {
      if (!blocks || !blocks.length) return false;
      for (var i = 0; i < blocks.length; i++) {
        var block = blocks[i];
        if (!block || typeof block.kind !== 'string') continue;
        if (block.kind === 'reasoning' || block.kind === 'tool-call') continue;
        if (block.kind === 'text') {
          if (typeof block.text === 'string' && block.text.trim() !== '') return true;
          continue;
        }
        return true;
      }
      return false;
    }
    // 与官方 latestAnswer 一致：末步的 assistant-step 带 finalNode、含可见回答且不含 tool-call，
    // 折叠中间过程后这一条才会作为可见的最终回答保留。
    function isFinalAnswerStep(node) {
      var data = node && node.data;
      if (!data || data.finalNode === undefined) return false;
      var blocks = data.blocks || [];
      if (!hasVisibleReply(blocks)) return false;
      for (var i = 0; i < blocks.length; i++) {
        if (blocks[i] && blocks[i].kind === 'tool-call') return false;
      }
      return true;
    }
    // 在快照里找第一个未读轮次（轮次编号大于上次已读边界）的可见回答节点 key。
    // folded=false 取该轮次第一个可见回答；folded=true（折叠中间过程开启）取该轮次最后一个
    // assistant-step，且它必须满足官方最终回答条件，否则返回 null（该轮折叠后没有可见的独立回答）。
    function findFirstUnreadAnswerKey(snap, boundary, folded) {
      if (!snap || typeof boundary !== 'number' || boundary < 0) return null;
      var order = snap.order;
      var nodes = snap.nodes;
      if (!order || !nodes || typeof nodes.get !== 'function') return null;
      var firstTurn = null;
      var keys = [];
      var lastNode = null;
      for (var i = 0; i < order.length; i++) {
        var key = order[i];
        var node = nodes.get(key);
        if (!node || node.kind !== 'assistant-step') continue;
        var loc = node.location;
        if (!loc || (loc.kind !== 'turn' && loc.kind !== 'step')) continue;
        var turn = loc.turn && loc.turn.turn;
        if (typeof turn !== 'number' || !(turn > boundary)) continue;
        var visible = hasVisibleReply(node.data && node.data.blocks);
        if (firstTurn === null) {
          if (!visible) continue;
          firstTurn = turn;
          keys.push(key);
          lastNode = node;
          continue;
        }
        if (turn > firstTurn) break;
        if (visible) keys.push(key);
        lastNode = node;
      }
      if (firstTurn === null || keys.length === 0) return null;
      if (!folded) return keys[0];
      return isFinalAnswerStep(lastNode) ? lastNode.key : null;
    }
    // 监听主视图会话切换与已读位置变化；只在进入会话后第一次评估时抓取边界。
    function installNewAnswerDivider(ctx) {
      ctx.inject(['uiSession.sessionStatus', 'sessions'], function (scope) {
        var status = null;
        try { status = scope.get ? scope.get('uiSession.sessionStatus') : null; } catch (error) { status = null; }
        if (!status) { try { status = scope.uiSession && scope.uiSession.sessionStatus; } catch (error) { status = null; } }
        var readingState = status && status.reading && status.reading.state;
        var sessions = null;
        try { sessions = scope.get ? scope.get('sessions') : scope.sessions; } catch (error) { sessions = null; }
        if (!status || !readingState || typeof readingState.getSnapshot !== 'function' || typeof readingState.subscribe !== 'function') return;
        if (!sessions || !sessions.list || typeof sessions.list.getSnapshot !== 'function') return;
        var lastMain = null;
        var visitEvaluated = false;
        function mainSessionId() {
          var list = sessions.list.getSnapshot();
          var byId = list && list.byId;
          if (!byId) return null;
          var ids = Object.keys(byId);
          for (var i = 0; i < ids.length; i++) {
            var row = byId[ids[i]];
            if (row && row.retainedBy && (row.retainedBy.mainView || 0) > 0) return ids[i];
          }
          return null;
        }
        function captureIfUnread(id, record) {
          if (!state.newAnswerDivider) return false;
          if (!record || !(record.completedTurn > record.readTurn)) return false;
          if (record.completedTurn <= (dividerShownTurn[id] || 0)) return false;
          dividerShownTurn[id] = record.completedTurn;
          setDividerBoundary(id, record.readTurn);
          return true;
        }
        function sync() {
          var id = mainSessionId();
          if (id !== lastMain) {
            lastMain = id;
            visitEvaluated = false;
            // 离开旧会话即清空分隔线边界；进入新会话从“无边界”开始。
            setDividerBoundary(id, null);
          }
          var snap = readingState.getSnapshot();
          if (!snap || !snap.ready) {
            // 断连/重连期间基线不可用：清掉当前会话的边界与已画线记录，待新基线就绪后重新评估。
            visitEvaluated = false;
            if (id) {
              if (dividerBoundary.sessionId === id && dividerBoundary.readTurn !== null) setDividerBoundary(id, null);
              delete dividerShownTurn[id];
            }
            return;
          }
          if (!id) return;
          var record = snap.items && snap.items[id];
          if (!record) {
            // 基线已就绪但没有该会话的记录：表示没有已完成轮次（无未读），本次进入已评估完毕。
            visitEvaluated = true;
            if (dividerBoundary.sessionId === id && dividerBoundary.readTurn !== null) setDividerBoundary(id, null);
            delete dividerShownTurn[id];
            return;
          }
          if (visitEvaluated) return;
          visitEvaluated = true;
          captureIfUnread(id, record);
        }
        scope.effect(function () {
          var offList = sessions.list.subscribe(sync);
          var offRead = readingState.subscribe(sync);
          var offSettings = subscribe(function () {
            if (!state.newAnswerDivider && lastMain !== null && dividerBoundary.readTurn !== null) setDividerBoundary(lastMain, null);
          });
          sync();
          return function () {
            offList();
            offRead();
            offSettings();
            dividerShownTurn = {};
            setDividerBoundary(null, null);
          };
        }, 'conversation-display: new-answer divider');
      });
    }
    function installFlowTakeover(ctx) {
      function findOfficialFlow() {
        var entries = ctx.slots.entries('conversation.chat.flow');
        for (var i = 0; i < entries.length; i++) {
          var entry = entries[i];
          if ((entry.options.priority || 0) === 0) return entry;
        }
        return null;
      }
      function FlowShadow(props) {
        var s = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
        var divider = React.useSyncExternalStore(subscribeDividerBoundary, getDividerBoundary, getDividerBoundary);
        var dividerActive = s.newAnswerDivider && divider && divider.sessionId === props.sessionId
          && typeof divider.readTurn === 'number';
        var boundary = dividerActive ? divider.readTurn : -1;
        var folded = s.foldWork === true;
        var useChat = props.useChat;
        var firstAnswerKey = useChat(function (snap) { return findFirstUnreadAnswerKey(snap, boundary, folded); });
        var official = findOfficialFlow();
        if (!official || !official.component) return null;
        var originalUsePresentation = props.usePresentation;
        var usePresentation = function (selector) {
          return originalUsePresentation(function (policy) {
            var next = Object.assign({}, policy, {
              foldedReplies: s.foldWork ? 'final' : 'all',
              foldCompletedTurns: s.foldWork === true,
            });
            if (s.modes.activity === 'open') {
              next.stepGrouping = 'none';
              next.liveProcessDetail = false;
            } else if (s.modes.activity === 'folded') {
              next.stepGrouping = 'collapsed';
              next.liveProcessDetail = false;
            } else if (s.modes.activity === 'live') {
              // 运行中回合平铺（直接显示步骤），历史回合分组收起。
              next.stepGrouping = 'history';
              next.liveProcessDetail = true;
            } else if (s.modes.activity === 'changed') {
              // 近似于 live：运行中回合平铺显示，历史回合分组收起；DSH 原生策略没有“改动时展开”。
              next.stepGrouping = 'history';
              next.liveProcessDetail = true;
            }
            next.settledReasoningPreview = s.thinkingPreview;
            return selector(next);
          });
        };
        var baseRenderSlot = props.renderSlot;
        var flowProps = Object.assign({}, props, { usePresentation: usePresentation });
        // 始终使用同一种返回结构（Fragment：可选分隔线 + 官方内容），开关或目标变化时
        // 官方节点的元素位置与类型保持不变，不会整棵重挂载。
        flowProps.renderSlot = function (name, owner, opts) {
          var rendered = baseRenderSlot(name, owner, opts);
          var show = firstAnswerKey !== null && name === 'conversation.chat.node'
            && owner && owner.node && owner.node.key === firstAnswerKey && owner.groupPart !== 'reasoning';
          return h(React.Fragment, null,
            show ? h('div', {
              key: 'dcd-new-answer-divider', className: 'dcd-new-answer-divider', role: 'separator',
              'aria-label': '新回答', 'data-dcd-new-answer-divider': '',
            },
            h('span', { className: 'dcd-new-answer-line', 'aria-hidden': 'true' }),
            h('span', { className: 'dcd-new-answer-label' }, '新回答'),
            h('span', { className: 'dcd-new-answer-line', 'aria-hidden': 'true' })) : null,
            h(React.Fragment, { key: 'dcd-body' }, rendered));
        };
        return h(official.component, flowProps);
      }
      ctx.slots.inject('conversation.chat.flow', function () {
        return manageShadow(ctx, 'conversation.chat.flow', FlowShadow, function () {
          return {
            name: 'conversation.chat.flow', locale: 'chat', priority: -5,
            inject: function (sessionId) {
              var own = findOfficialFlow();
              return own && own.inject ? own.inject(sessionId) || {} : {};
            },
          };
        }, findOfficialFlow, adoptOfficialEntry);
      });
    }

    // ---- Host 侧工作步骤配置桥接 ----
    // ---- 压缩归档：包裹官方 compaction 节点渲染器，folded 时改为内联「查看归档说明」折叠块 ----
    function installCompactionTakeover(ctx, key) {
      function findOfficialCompaction() {
        var entries = ctx.slots.entries('conversation.chat.node');
        for (var i = 0; i < entries.length; i++) {
          var entry = entries[i];
          if (entry.options && entry.options.key === key && (entry.options.priority || 0) === 0) return entry;
        }
        return null;
      }
      function CompactionShadow(props) {
        var s = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
        // Hooks 必须无条件调用：模式切换或压缩状态推进时不能改变调用次数。
        var pair = React.useState(false);
        var open = pair[0];
        var setOpen = pair[1];
        var official = findOfficialCompaction();
        if (!official || !official.component) return null;
        var data = props.node && props.node.data;
        // 自动压缩进行中：kind === 'compaction-progress'；手动压缩未落地/失败：data.compaction == null。
        var inProgress = key === 'manual-compaction'
          ? (!data || data.compaction == null)
          : !!(data && data.kind === 'compaction-progress');
        if (inProgress || s.modes.compaction === 'open') return h(official.component, props);
        var landed = key === 'manual-compaction' ? (data && data.compaction) || {} : data || {};
        var count = typeof landed.shadowedItemCount === 'number' ? landed.shadowedItemCount : null;
        var tokens = typeof landed.shadowedTokenCount === 'number' ? landed.shadowedTokenCount : null;
        var meta = count !== null && tokens !== null ? '已替换 ' + count + ' 项 · ' + tokens + ' tokens' : '';
        return h('details', {
          className: 'dcd-compaction', open: open,
          onToggle: function (event) { if (event.currentTarget.open !== open) setOpen(event.currentTarget.open); },
        },
        h('summary', null,
          h('span', { className: 'dcd-compaction-title' }, '查看归档说明'),
          meta ? h('span', { className: 'dcd-compaction-meta' }, meta) : null),
        open ? h('div', { className: 'dcd-compaction-body' }, h(official.component, props)) : null);
      }
      ctx.slots.inject('conversation.chat.node', function () {
        return manageShadow(ctx, 'conversation.chat.node', CompactionShadow, function () {
          return {
            name: 'conversation.chat.node', key: key, priority: -5, locale: 'chat',
            inject: function (sessionId) {
              var own = findOfficialCompaction();
              return own && own.inject ? own.inject(sessionId) || {} : {};
            },
          };
        }, findOfficialCompaction, adoptOfficialEntry);
      });
    }

    // ---- 最近用户消息：仅在吸顶时把气泡限高为末尾三行并滚到底部（见对应 CSS 规则） ----
    function installStickyPromptTail(ctx) {
      if (typeof document === 'undefined' || typeof window === 'undefined'
        || typeof document.querySelector !== 'function' || typeof window.addEventListener !== 'function'
        || typeof window.requestAnimationFrame !== 'function') return;
      // 与 ChatView 的底部跟随阈值一致：在底部附近保持折叠，避免缩高后滚动位置被夹回导致的反复切换。
      var BOTTOM_TOLERANCE = 24;
      var scheduled = 0;
      var revision = 0;
      var lastEnabled = state.stickyPrompt;
      var seen = typeof WeakMap === 'function' ? new WeakMap() : null;
      var resizeObserver = null;
      var observedBubble = null;
      var stuckItem = null;
      function latestPrompt() {
        var scroll = document.querySelector('[data-conversation-scroll]');
        if (!scroll) return null;
        var items = scroll.querySelectorAll('[data-chat-flow-kind]');
        var last = null;
        for (var i = 0; i < items.length; i++) {
          var kind = items[i].getAttribute('data-chat-flow-kind');
          if (kind === 'user' || kind === 'steering') last = items[i];
        }
        return last ? { item: last, scroll: scroll } : null;
      }
      function clearStuck() {
        if (stuckItem) {
          stuckItem.removeAttribute('data-dcd-prompt-stuck');
          stuckItem.removeAttribute('data-dcd-prompt-folded');
          revision += 1;
        }
        stuckItem = null;
      }
      function bubbleOverlong(bubble) {
        var style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(bubble) : null;
        var lineHeight = style ? parseFloat(style.lineHeight) : NaN;
        if (!isFinite(lineHeight) || lineHeight <= 0) lineHeight = 22;
        var paddingY = style
          ? (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
          : 20;
        return bubble.scrollHeight - paddingY > 3 * lineHeight + 0.5;
      }
      function syncTail() {
        scheduled = 0;
        if (!state.stickyPrompt) { clearStuck(); return; }
        var found = latestPrompt();
        if (!found) { clearStuck(); return; }
        var item = found.item;
        var scroll = found.scroll;
        if (stuckItem && stuckItem !== item) clearStuck();
        // 只有消息真正贴到滚动区顶部时才铺背景；未吸顶保持完整显示、不改宽度。
        var stuck = item.getBoundingClientRect().top <= scroll.getBoundingClientRect().top + 1;
        var folded = item.getAttribute('data-dcd-prompt-folded') === 'true';
        if (!stuck) {
          // 折叠后内容变短，浏览器把滚动位置夹回新的底部，此时消息不再贴顶；
          // 在底部视图里保持折叠，直到用户真正离开底部再恢复完整高度。
          var atBottom = scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - BOTTOM_TOLERANCE;
          if (folded && atBottom) {
            stuck = true;
          } else {
            clearStuck();
            return;
          }
        }
        if (item.getAttribute('data-dcd-prompt-stuck') !== 'true') {
          item.setAttribute('data-dcd-prompt-stuck', 'true');
        }
        stuckItem = item;
        var bubbles = item.querySelectorAll('[data-message-bubble]');
        if (!folded) {
          // 只有超过三行的消息才需要折叠；短消息吸顶时保持原样。
          var overlong = false;
          for (var n = 0; n < bubbles.length; n++) {
            if (bubbleOverlong(bubbles[n])) { overlong = true; break; }
          }
          folded = overlong;
        }
        if (folded) {
          if (item.getAttribute('data-dcd-prompt-folded') !== 'true') {
            item.setAttribute('data-dcd-prompt-folded', 'true');
          }
        } else if (item.getAttribute('data-dcd-prompt-folded') === 'true') {
          item.removeAttribute('data-dcd-prompt-folded');
        }
        if (resizeObserver) {
          var first = bubbles.length > 0 ? bubbles[0] : null;
          if (first !== observedBubble) {
            if (observedBubble) resizeObserver.unobserve(observedBubble);
            observedBubble = first;
            if (first) resizeObserver.observe(first);
          }
        }
        if (folded) {
          for (var i = 0; i < bubbles.length; i++) {
            var bubble = bubbles[i];
            var signature = bubble.scrollHeight + ':' + bubble.clientHeight + ':' + revision;
            if (seen) {
              if (seen.get(bubble) === signature) continue;
              seen.set(bubble, signature);
            }
            if (bubble.scrollHeight > bubble.clientHeight + 1) bubble.scrollTop = bubble.scrollHeight;
          }
        }
      }
      function schedule() {
        if (!state.stickyPrompt || scheduled) return;
        scheduled = window.requestAnimationFrame(syncTail);
      }
      ctx.effect(function () {
        var off = subscribe(function () {
          if (state.stickyPrompt === lastEnabled) return;
          lastEnabled = state.stickyPrompt;
          revision += 1;
          if (!state.stickyPrompt) { clearStuck(); return; }
          schedule();
        });
        var relevantSelector = '[data-chat-flow-kind="user"], [data-chat-flow-kind="steering"], [data-message-bubble]';
        function relevantNode(node) {
          return !!node && node.nodeType === 1 && typeof node.matches === 'function'
            && (node.matches(relevantSelector)
              || (typeof node.querySelector === 'function' && !!node.querySelector(relevantSelector)));
        }
        resizeObserver = typeof window.ResizeObserver === 'function' ? new window.ResizeObserver(function () { schedule(); }) : null;
        var observer = typeof window.MutationObserver === 'function' ? new window.MutationObserver(function (mutations) {
          for (var i = 0; i < mutations.length; i++) {
            var target = mutations[i].target;
            var element = target && target.nodeType === 1 ? target : target && target.parentElement;
            if (element && typeof element.closest === 'function'
              && element.closest('[data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]')) { revision += 1; schedule(); return; }
            var added = mutations[i].addedNodes || [];
            for (var j = 0; j < added.length; j++) {
              if (relevantNode(added[j])) { revision += 1; schedule(); return; }
            }
            var removed = mutations[i].removedNodes || [];
            for (var k = 0; k < removed.length; k++) {
              if (relevantNode(removed[k])) { revision += 1; schedule(); return; }
            }
          }
        }) : null;
        if (observer && document.body) observer.observe(document.body, { childList: true, subtree: true });
        window.addEventListener('resize', schedule);
        document.addEventListener('scroll', schedule, true);
        schedule();
        return function () {
          off();
          if (observer) observer.disconnect();
          if (resizeObserver) resizeObserver.disconnect();
          window.removeEventListener('resize', schedule);
          document.removeEventListener('scroll', schedule, true);
          clearStuck();
          if (scheduled) {
            window.cancelAnimationFrame(scheduled);
            scheduled = 0;
          }
        };
      }, 'conversation-display: sticky prompt tail');
    }

    // ---- 隐藏宿主端每步注入的「思考语言」提醒消息：这类上下文消息只给模型，不占对话界面的位置 ----
    function installLanguageNoticeHider(ctx) {
      function findOfficialContext() {
        var entries = ctx.slots.entries('conversation.chat.node');
        for (var i = 0; i < entries.length; i++) {
          var entry = entries[i];
          if (entry.options && entry.options.key === 'context' && (entry.options.priority || 0) === 0) return entry;
        }
        return null;
      }
      function ContextShadow(props) {
        var official = findOfficialContext();
        var source = props.node && props.node.data && props.node.data.source;
        if (source && source.kind === LANGUAGE_MESSAGE_KIND) return null;
        if (!official || !official.component) return null;
        return h(official.component, props);
      }
      ctx.slots.inject('conversation.chat.node', function () {
        return manageShadow(ctx, 'conversation.chat.node', ContextShadow, function () {
          return {
            name: 'conversation.chat.node', key: 'context', priority: -5,
            locale: 'chat',
            inject: function (sessionId) {
              var own = findOfficialContext();
              return own && own.inject ? own.inject(sessionId) || {} : {};
            },
          };
        }, findOfficialContext, adoptOfficialEntry);
      });
    }

    // ---- Office 文档预览：开关关闭时注册外部优先的实现，显示「预览已关闭」提示面板 ----
    var OFFICE_EXTENSIONS = ['doc', 'docx', 'ppt', 'pptx', 'xlsx', 'xls'];
    var OFFICE_OFF_ID = 'dsh-conversation-display/office-off';
    function OfficeOffBody() {
      return h('div', { className: 'dcd-office-off', 'data-dcd-office-off': '' },
        h('div', { className: 'dcd-office-off-title' }, 'Office 文档预览已关闭'),
        h('div', { className: 'dcd-office-off-desc' }, '在 设置 → 对话显示 → 文件与预览 中开启「Office 文档预览」后，可在这里预览 Word、Excel、PPT。'));
    }
    function installOfficePreviewGuard(ctx) {
      ctx.slots.inject('sidebar.right.tab.document', function () {
        return ctx.slots.register({ name: 'sidebar.right.tab.document', key: OFFICE_OFF_ID }, OfficeOffBody);
      });
      ctx.inject(['documentPreviews'], function (scope) {
        var registry = scope.documentPreviews;
        var disposeRegistration = null;
        function applyGuard() {
          if (!state.officePreview) {
            if (disposeRegistration === null) {
              disposeRegistration = registry.register({
                id: OFFICE_OFF_ID, extensions: OFFICE_EXTENSIONS, binaryExtensions: OFFICE_EXTENSIONS,
                priority: 'extension', title: function () { return 'Office 预览（已关闭）'; }, loading: 'renderer', wrap: false,
              });
            }
          } else if (disposeRegistration !== null) {
            disposeRegistration();
            disposeRegistration = null;
          }
        }
        scope.effect(function () { applyGuard(); return subscribe(applyGuard); }, 'conversation-display: office preview guard');
        scope.effect(function () {
          return function () {
            if (disposeRegistration !== null) { disposeRegistration(); disposeRegistration = null; }
          };
        }, 'conversation-display: office preview guard cleanup');
      });
    }

    exports.inject = ['slots'];
    exports.apply = function (ctx) {
      ctx.effect(function () {
        var style = document.createElement('style');
        style.dataset.plugin = PLUGIN;
        style.dataset.pluginCss = PLUGIN + '/display.css';
        style.textContent = CSS;
        document.head.appendChild(style);
        return function () { style.remove(); };
      }, 'conversation-display: styles');
      ctx.slots.inject('settings.section', function () {
        return ctx.slots.register({
          name: 'settings.section', id: 'conversation-display', order: 5,
          label: function () { return '对话显示'; },
        }, Section);
      });
      installThinkingTakeover(ctx);
      installToolTakeover(ctx);
      installFlowTakeover(ctx);
      installCompactionTakeover(ctx, 'compaction');
      installCompactionTakeover(ctx, 'manual-compaction');
      installLanguageNoticeHider(ctx);
      installOfficePreviewGuard(ctx);
      installNewAnswerDivider(ctx);
      installStickyPromptTail(ctx);
      // 把本机设置同步到根元素的 data 标记，供样式开关（文件改动卡片、交付文件卡片）使用。
      function syncRootFlags() {
        var root = document.documentElement;
        if (!root) return;
        root.dataset.dcdChangedFiles = state.changedFiles ? 'on' : 'off';
        root.dataset.dcdFileDelivery = state.fileDelivery ? 'on' : 'off';
        root.dataset.dcdOfficePreview = state.officePreview ? 'on' : 'off';
        root.dataset.dcdNewAnswerDivider = state.newAnswerDivider ? 'on' : 'off';
        root.dataset.dcdOutput = state.modes.output === 'open' ? 'open' : 'folded';
        root.dataset.dcdStickyPrompt = state.stickyPrompt ? 'on' : 'off';
      }
      syncRootFlags();
      ctx.effect(function () {
        var off = subscribe(syncRootFlags);
        return function () {
          off();
          var root = document.documentElement;
          if (!root) return;
          ['dcdChangedFiles', 'dcdFileDelivery', 'dcdOfficePreview', 'dcdNewAnswerDivider',
            'dcdOutput', 'dcdStickyPrompt'].forEach(function (name) { delete root.dataset[name]; });
        };
      }, 'conversation-display: root flags');
    };
    exports.__test = {
      normalize: normalize, matchingPreset: matchingPreset, isOpen: isOpen, DEFAULTS: DEFAULTS,
      PART_MODES: PART_MODES, PRESETS: PRESETS, KEY: KEY, loadState: loadState,
      getState: function () { return state; }, patchState: patchState, applyPreset: applyPreset, setPart: setPart,
      subscribe: subscribe,
      findFirstUnreadAnswerKey: findFirstUnreadAnswerKey,
      hasVisibleReply: hasVisibleReply,
      installNewAnswerDivider: installNewAnswerDivider,
      resetDividerTracking: resetDividerTracking,
      toolResultFailed: toolResultFailed, toolResultChanged: toolResultChanged,
      nextRevealedLength: nextRevealedLength,
      getDividerBoundary: getDividerBoundary, setDividerBoundary: setDividerBoundary,
      subscribeDividerBoundary: subscribeDividerBoundary,
    };
    return module.exports;
  },
});
