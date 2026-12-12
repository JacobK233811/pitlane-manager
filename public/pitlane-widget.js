/*
 * Pitlane chat widget.
 *
 * Drop one line on any site:
 *   <script src="https://your-pitlane-host/pitlane-widget.js" data-pitlane="KEY" async></script>
 *
 * The key names the workspace. Everything else lives here: styles, layout,
 * session memory, polling for a human reply, and optional speech.
 */
(function () {
  'use strict'

  var script = document.currentScript || document.querySelector('script[data-pitlane]')
  if (!script) return
  var key = script.getAttribute('data-pitlane')
  if (!key) return

  var base = script.src.replace(/\/[^/]*$/, '')
  var api = base + '/api/widget'
  var storeKey = 'pitlane_chat_' + key

  var state = {
    sessionId: null,
    messages: [],
    status: 'bot',
    name: 'Receptionist',
    businessName: '',
    delay: 8,
    open: false,
    busy: false,
    speak: false,
    spoken: {},
  }

  function el(tag, className, text) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }

  function initials(name) {
    return (name || 'P')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(function (part) {
        return part.charAt(0).toUpperCase()
      })
      .join('')
  }

  function readSession() {
    try {
      return window.localStorage.getItem(storeKey)
    } catch (error) {
      return null
    }
  }

  function writeSession(value) {
    try {
      if (value) window.localStorage.setItem(storeKey, value)
      else window.localStorage.removeItem(storeKey)
    } catch (error) {
      /* private mode */
    }
  }

  var css =
    '.pw-root{position:fixed;right:20px;bottom:20px;z-index:2147483000;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;color:#141418}' +
    '.pw-root *{box-sizing:border-box}' +
    '.pw-launch{display:flex;align-items:center;gap:10px;height:52px;padding:0 18px 0 14px;border:0;border-radius:18px;background:#141418;color:#fff;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 10px 30px -8px rgb(20 20 24/.45);transition:transform .15s ease,box-shadow .15s ease}' +
    '.pw-launch:hover{transform:translateY(-1px);box-shadow:0 14px 34px -8px rgb(20 20 24/.5)}' +
    '.pw-launch svg{width:20px;height:20px}' +
    '.pw-launch .pw-dot{width:8px;height:8px;border-radius:99px;background:#4ade80;box-shadow:0 0 0 3px rgb(74 222 128/.25)}' +
    '.pw-panel{position:absolute;right:0;bottom:0;display:flex;flex-direction:column;width:376px;height:min(600px,calc(100vh - 40px));border-radius:22px;background:#fff;box-shadow:0 0 0 1px rgb(20 20 24/.08),0 30px 80px -20px rgb(20 20 24/.4);overflow:hidden;opacity:0;transform:translateY(12px) scale(.98);pointer-events:none;transition:opacity .18s ease,transform .18s ease}' +
    '.pw-panel.pw-open{opacity:1;transform:none;pointer-events:auto}' +
    '.pw-head{display:flex;align-items:center;gap:10px;padding:14px 14px 12px;border-bottom:1px solid #ececf1;background:#fff}' +
    '.pw-avatar{display:grid;place-items:center;width:36px;height:36px;border-radius:12px;background:#141418;color:#fff;font-size:13px;font-weight:700;letter-spacing:.02em}' +
    '.pw-head-meta{flex:1;min-width:0}' +
    '.pw-title{font-size:14px;font-weight:640;line-height:1.2}' +
    '.pw-sub{display:flex;align-items:center;gap:5px;margin-top:2px;font-size:12px;color:#6a6a76}' +
    '.pw-sub i{width:6px;height:6px;border-radius:99px;background:#22c55e;display:inline-block}' +
    '.pw-icon{display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:10px;background:transparent;color:#6a6a76;cursor:pointer}' +
    '.pw-icon:hover{background:#f3f3f5;color:#141418}' +
    '.pw-icon svg{width:17px;height:17px}' +
    '.pw-icon.pw-on{background:#eeedfc;color:#5a55de}' +
    '.pw-body{flex:1;min-height:0;overflow-y:auto;padding:16px 14px;background:#fafafa;display:flex;flex-direction:column;gap:8px}' +
    '.pw-day{align-self:center;margin:4px 0 8px;padding:3px 10px;border-radius:99px;background:#ececf1;color:#6a6a76;font-size:11px;font-weight:600}' +
    '.pw-row{display:flex;gap:8px;max-width:88%}' +
    '.pw-row.pw-me{margin-left:auto;justify-content:flex-end}' +
    '.pw-bubble{padding:9px 12px;border-radius:15px;font-size:13.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;background:#fff;box-shadow:0 1px 2px rgb(20 20 24/.06),0 0 0 1px rgb(20 20 24/.05)}' +
    '.pw-me .pw-bubble{background:#141418;color:#fff;box-shadow:none}' +
    '.pw-bubble.pw-team{background:#f4f3ff;box-shadow:0 0 0 1px #dedcfb}' +
    '.pw-who{display:block;margin-bottom:3px;font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#5a55de}' +
    '.pw-typing{display:inline-flex;gap:3px;padding:11px 13px;border-radius:15px;background:#fff;box-shadow:0 1px 2px rgb(20 20 24/.06),0 0 0 1px rgb(20 20 24/.05)}' +
    '.pw-typing span{width:6px;height:6px;border-radius:99px;background:#b6b6c2;animation:pw-bounce 1.2s infinite}' +
    '.pw-typing span:nth-child(2){animation-delay:.15s}.pw-typing span:nth-child(3){animation-delay:.3s}' +
    '@keyframes pw-bounce{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-3px);opacity:1}}' +
    '.pw-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}' +
    '.pw-chip{padding:6px 10px;border:1px solid #dedee6;border-radius:99px;background:#fff;color:#3b3b46;font-size:12px;cursor:pointer}' +
    '.pw-chip:hover{border-color:#b9b7f0;background:#f7f6ff}' +
    '.pw-note{align-self:center;margin:2px 0;font-size:11.5px;color:#9b9ba6;text-align:center}' +
    '.pw-foot{padding:10px 12px 12px;border-top:1px solid #ececf1;background:#fff}' +
    '.pw-form{display:flex;align-items:flex-end;gap:6px;padding:6px 6px 6px 12px;border:1px solid #dedee6;border-radius:14px;background:#fff}' +
    '.pw-form:focus-within{border-color:#5a55de;box-shadow:0 0 0 3px rgb(90 85 222/.12)}' +
    '.pw-form textarea{flex:1;max-height:96px;min-height:22px;padding:6px 0;border:0;outline:0;resize:none;font:inherit;font-size:13.5px;line-height:1.45;background:transparent;color:inherit}' +
    '.pw-send{display:grid;place-items:center;width:32px;height:32px;border:0;border-radius:10px;background:#141418;color:#fff;cursor:pointer}' +
    '.pw-send:disabled{opacity:.35;cursor:default}' +
    '.pw-send svg{width:15px;height:15px}' +
    '.pw-brand{margin-top:8px;text-align:center;font-size:10.5px;color:#b6b6c2}' +
    '.pw-brand b{color:#8a8a96;font-weight:600}' +
    '@media (max-width:460px){.pw-root{right:12px;left:12px;bottom:12px}.pw-panel{position:fixed;right:0;left:0;bottom:0;width:auto;height:82vh;border-radius:22px 22px 0 0}.pw-launch{margin-left:auto}}'

  var icons = {
    chat:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.8-.8L3 21l1.9-4.6A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z"/></svg>',
    close:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>',
    sound:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/></svg>',
    mute:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4Z"/><path d="m22 9-6 6M16 9l6 6"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>',
  }

  var root = el('div', 'pw-root')
  var style = document.createElement('style')
  style.textContent = css
  document.head.appendChild(style)

  var launch = el('button', 'pw-launch')
  launch.type = 'button'
  launch.setAttribute('aria-label', 'Open chat')
  launch.innerHTML = icons.chat + '<span>Chat with us</span><span class="pw-dot"></span>'

  var panel = el('div', 'pw-panel')
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', 'Website chat')

  var head = el('div', 'pw-head')
  var avatar = el('div', 'pw-avatar', 'P')
  var meta = el('div', 'pw-head-meta')
  var title = el('div', 'pw-title', 'Chat')
  var sub = el('div', 'pw-sub')
  meta.appendChild(title)
  meta.appendChild(sub)

  var soundBtn = el('button', 'pw-icon')
  soundBtn.type = 'button'
  soundBtn.title = 'Read replies aloud'
  soundBtn.setAttribute('aria-label', 'Read replies aloud')
  soundBtn.innerHTML = icons.mute

  var closeBtn = el('button', 'pw-icon')
  closeBtn.type = 'button'
  closeBtn.setAttribute('aria-label', 'Close chat')
  closeBtn.innerHTML = icons.close

  head.appendChild(avatar)
  head.appendChild(meta)
  head.appendChild(soundBtn)
  head.appendChild(closeBtn)

  var body = el('div', 'pw-body')
  var foot = el('div', 'pw-foot')
  var form = el('form', 'pw-form')
  var input = el('textarea')
  input.rows = 1
  input.placeholder = 'Write a message…'
  input.setAttribute('aria-label', 'Message')
  var micBtn = el('button', 'pw-icon')
  micBtn.type = 'button'
  micBtn.title = 'Speak'
  micBtn.setAttribute('aria-label', 'Speak your message')
  micBtn.innerHTML = icons.mic
  var sendBtn = el('button', 'pw-send')
  sendBtn.type = 'submit'
  sendBtn.disabled = true
  sendBtn.setAttribute('aria-label', 'Send')
  sendBtn.innerHTML = icons.send
  form.appendChild(input)
  form.appendChild(micBtn)
  form.appendChild(sendBtn)
  var brand = el('div', 'pw-brand')
  brand.innerHTML = 'Powered by <b>Pitlane</b>'
  foot.appendChild(form)
  foot.appendChild(brand)

  panel.appendChild(head)
  panel.appendChild(body)
  panel.appendChild(foot)
  root.appendChild(panel)
  root.appendChild(launch)

  function mount() {
    if (document.body) document.body.appendChild(root)
    else document.addEventListener('DOMContentLoaded', mount)
  }

  function scrollDown() {
    body.scrollTop = body.scrollHeight
  }

  function statusLabel() {
    if (state.status === 'needs_human') return 'A teammate is joining'
    if (state.status === 'human') return 'A teammate is here'
    if (state.status === 'closed') return 'Chat ended'
    return state.businessName || 'Online now'
  }

  function paintHead() {
    avatar.textContent = initials(state.name || state.businessName)
    title.textContent = state.name || 'Chat'
    sub.innerHTML = '<i></i>' + statusLabel()
  }

  function speaking(text) {
    if (!state.speak || !('speechSynthesis' in window)) return
    try {
      var utter = new SpeechSynthesisUtterance(text)
      utter.rate = 1.02
      utter.pitch = 1
      window.speechSynthesis.speak(utter)
    } catch (error) {
      /* no voice */
    }
  }

  function bubble(message) {
    if (message.role === 'system') return null
    var row = el('div', 'pw-row' + (message.role === 'visitor' ? ' pw-me' : ''))
    var wrap = el('div')
    var box = el('div', 'pw-bubble' + (message.role === 'human' ? ' pw-team' : ''))
    if (message.role === 'human') {
      var who = el('span', 'pw-who', 'Teammate')
      box.appendChild(who)
    }
    box.appendChild(document.createTextNode(message.body))
    wrap.appendChild(box)
    row.appendChild(wrap)
    return row
  }

  function render() {
    body.innerHTML = ''
    var stamp = el('div', 'pw-day', 'Today')
    body.appendChild(stamp)
    var rendered = 0
    state.messages.forEach(function (message) {
      var node = bubble(message)
      if (node) {
        body.appendChild(node)
        rendered += 1
        if (message.role !== 'visitor' && !state.spoken[message.id]) {
          state.spoken[message.id] = true
          speaking(message.body)
        }
      }
    })
    if (rendered <= 1 && state.messages.length === 0) {
      body.appendChild(el('div', 'pw-note', 'Say hello and we will pick it up.'))
    }
    if (rendered === 1 && state.status === 'bot') {
      var chips = el('div', 'pw-chips')
      ;['Book a test drive', 'Are you open today?', 'Talk to a person'].forEach(function (label) {
        var chip = el('button', 'pw-chip', label)
        chip.type = 'button'
        chip.addEventListener('click', function () {
          send(label)
        })
        chips.appendChild(chip)
      })
      body.appendChild(chips)
    }
    if (state.status === 'needs_human' || state.status === 'human') {
      body.appendChild(el('div', 'pw-note', 'A teammate can see this chat and will reply here.'))
    }
    if (state.status === 'closed') {
      body.appendChild(el('div', 'pw-note', 'This chat has ended.'))
    }
    paintHead()
    scrollDown()
  }

  function typing(on) {
    var existing = body.querySelector('.pw-typing')
    if (existing && !on) existing.parentNode.removeChild(existing)
    if (!on || existing) return
    var row = el('div', 'pw-row')
    var dots = el('div', 'pw-typing')
    dots.innerHTML = '<span></span><span></span><span></span>'
    row.appendChild(dots)
    body.appendChild(row)
    scrollDown()
  }

  function request(path, options) {
    return fetch(api + path, options).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) throw new Error(data.error || 'The chat is not available.')
        return data
      })
    })
  }

  function apply(data) {
    if (data.messages) state.messages = data.messages
    if (data.status) state.status = data.status
    if (data.name) state.name = data.name
    if (typeof data.delay === 'number') state.delay = data.delay
    render()
  }

  function openSession() {
    if (state.sessionId) return refresh()
    return request('/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: key, pageUrl: window.location.href }),
    })
      .then(function (data) {
        state.sessionId = data.sessionId
        state.name = data.name || state.name
        state.businessName = data.businessName || state.businessName
        state.delay = typeof data.delay === 'number' ? data.delay : state.delay
        state.status = 'bot'
        writeSession(data.sessionId)
        return refresh()
      })
      .catch(function (error) {
        state.messages = [{ id: 'error', role: 'bot', body: error.message, createdAt: Date.now() }]
        state.status = 'closed'
        render()
      })
  }

  function refresh() {
    if (!state.sessionId) return Promise.resolve()
    return request('/session/' + state.sessionId + '?key=' + encodeURIComponent(key), { method: 'GET' })
      .then(apply)
      .catch(function () {
        writeSession(null)
        state.sessionId = null
      })
  }

  function send(text) {
    var message = (text || '').trim()
    if (!message || state.busy) return
    input.value = ''
    input.style.height = 'auto'
    sendBtn.disabled = true
    state.busy = true
    var run = state.sessionId ? Promise.resolve() : openSession()
    run
      .then(function () {
        if (!state.sessionId) return
        state.messages = state.messages.concat([
          { id: 'local-' + Date.now(), role: 'visitor', body: message, createdAt: Date.now() },
        ])
        render()
        typing(true)
        return request('/session/' + state.sessionId + '/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ key: key, body: message }),
        }).then(function (data) {
          return new Promise(function (resolve) {
            setTimeout(function () {
              resolve(data)
            }, Math.min(Math.max(state.delay || 0, 0), 12) * 100)
          })
        })
      })
      .then(function (data) {
        typing(false)
        if (data) apply(data)
      })
      .catch(function (error) {
        typing(false)
        state.messages = state.messages.concat([
          { id: 'error-' + Date.now(), role: 'system', body: '', createdAt: Date.now() },
        ])
        state.messages.push({ id: 'err-' + Date.now(), role: 'bot', body: error.message, createdAt: Date.now() })
        render()
      })
      .then(function () {
        state.busy = false
        sendBtn.disabled = !input.value.trim()
      })
  }

  function toggle(open) {
    state.open = open === undefined ? !state.open : open
    panel.classList.toggle('pw-open', state.open)
    launch.style.display = state.open ? 'none' : ''
    if (state.open) {
      panel.style.display = ''
      openSession().then(function () {
        input.focus()
      })
    }
  }

  sendBtn.disabled = true
  input.addEventListener('input', function () {
    sendBtn.disabled = !input.value.trim()
    input.style.height = 'auto'
    input.style.height = Math.min(input.scrollHeight, 96) + 'px'
  })
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send(input.value)
    }
  })
  form.addEventListener('submit', function (event) {
    event.preventDefault()
    send(input.value)
  })
  launch.addEventListener('click', function () {
    toggle(true)
  })
  closeBtn.addEventListener('click', function () {
    toggle(false)
  })
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && state.open) toggle(false)
  })
  soundBtn.addEventListener('click', function () {
    state.speak = !state.speak
    soundBtn.classList.toggle('pw-on', state.speak)
    soundBtn.innerHTML = state.speak ? icons.sound : icons.mute
    if (!state.speak && 'speechSynthesis' in window) window.speechSynthesis.cancel()
  })

  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!Recognition) {
    micBtn.style.display = 'none'
  } else {
    micBtn.addEventListener('click', function () {
      var recognition = new Recognition()
      recognition.lang = document.documentElement.lang || 'en-US'
      recognition.interimResults = false
      recognition.maxAlternatives = 1
      micBtn.classList.add('pw-on')
      recognition.onresult = function (event) {
        var said = event.results[0][0].transcript
        input.value = said
        sendBtn.disabled = false
        send(said)
      }
      recognition.onerror = function () {
        /* keep the text box */
      }
      recognition.onend = function () {
        micBtn.classList.remove('pw-on')
      }
      recognition.start()
    })
  }

  state.sessionId = readSession()
  if (state.sessionId) {
    state.status = 'bot'
    state.messages = []
  }
  paintHead()
  render()
  mount()

  // Pick up a human reply and any scheduled follow-up while the panel is open.
  window.setInterval(function () {
    if (state.open && state.sessionId && state.status !== 'closed') refresh()
  }, 8000)
})()
