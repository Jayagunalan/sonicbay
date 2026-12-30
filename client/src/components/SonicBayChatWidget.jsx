import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { sendChatMessage, USE_MOCK } from '../services/api';
import '../styles/chat.css';

const STORAGE_KEY_PREFIX = 'sonicbay_chat_session';
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{8,80}$/;
const STARTERS = [
  'Best headphones for travel',
  'Payment options',
  'How do order statuses work?',
];
const UNAVAILABLE_MESSAGE = 'The assistant is temporarily unavailable. Please try again in a moment.';

function createId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createSessionId() {
  const id = createId().replace(/[^A-Za-z0-9_-]/g, '');
  if (SESSION_ID_PATTERN.test(id)) return id.slice(0, 80);
  return `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`.slice(0, 80);
}

function storageKeyFor(userId) {
  return userId ? `${STORAGE_KEY_PREFIX}:${userId}` : `${STORAGE_KEY_PREFIX}:guest`;
}

function loadStoredChat(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const sessionId =
      typeof parsed.sessionId === 'string' && SESSION_ID_PATTERN.test(parsed.sessionId)
        ? parsed.sessionId
        : '';
    const messages = Array.isArray(parsed.messages)
      ? parsed.messages
          .filter(
            (message) =>
              message &&
              (message.role === 'user' || message.role === 'assistant') &&
              typeof message.content === 'string' &&
              message.content.trim(),
          )
          .map((message) => ({
            id: typeof message.id === 'string' && message.id ? message.id : createId(),
            role: message.role,
            content: message.content,
          }))
      : [];

    return { sessionId: sessionId || createSessionId(), messages };
  } catch {
    return null;
  }
}

function ChatIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H8l-4 3v-4.2A8.5 8.5 0 1 1 21 11.5z" />
      <path d="M8 11.5h8M8 8.5h5" />
    </svg>
  );
}

export default function SonicBayChatWidget() {
  const { user } = useAuth();
  const storageKey = storageKeyFor(user?.id || '');
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState(() => loadStoredChat(storageKey)?.sessionId || createSessionId());
  const [messages, setMessages] = useState(() => loadStoredChat(storageKey)?.messages || []);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const requestSeq = useRef(0);
  const abortRef = useRef(null);
  const messagesRef = useRef(null);
  const inputRef = useRef(null);
  const prevStorageKeyRef = useRef(storageKey);

  // Isolate chat history & n8n session ID per signed-in customer or guest.
  useEffect(() => {
    if (prevStorageKeyRef.current === storageKey) return;
    prevStorageKeyRef.current = storageKey;
    requestSeq.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setError(null);
    const stored = loadStoredChat(storageKey);
    setSessionId(stored?.sessionId || createSessionId());
    setMessages(stored?.messages || []);
  }, [storageKey]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ sessionId, messages }));
    } catch {
      /* localStorage may be full or unavailable */
    }
  }, [storageKey, sessionId, messages]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    inputRef.current?.focus();
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const area = messagesRef.current;
    if (area) area.scrollTop = area.scrollHeight;
  }, [open, messages, sending, error]);

  const sendMessage = async (text, { appendUser = true } = {}) => {
    const trimmed = String(text || '').trim();
    if (!trimmed || sending) return;

    if (appendUser) {
      setMessages((previous) => [
        ...previous,
        { id: createId(), role: 'user', content: trimmed },
      ]);
      setInput('');
    }
    setError(null);
    setSending(true);

    const seq = ++requestSeq.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const data = await sendChatMessage({
        message: trimmed,
        sessionId,
        signal: controller.signal,
      });
      if (seq !== requestSeq.current) return;
      const reply = typeof data?.reply === 'string' ? data.reply.trim() : '';
      if (!reply) throw new Error('The assistant returned an empty reply.');
      setMessages((previous) => [
        ...previous,
        { id: createId(), role: 'assistant', content: reply },
      ]);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      if (err?.name === 'AbortError') return;
      setError({
        message: err?.message || UNAVAILABLE_MESSAGE,
        retryText: trimmed,
      });
    } finally {
      if (seq === requestSeq.current) setSending(false);
    }
  };

  const resetChat = () => {
    requestSeq.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setError(null);
    setInput('');
    setMessages([]);
    setSessionId(createSessionId());
    inputRef.current?.focus();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="sb-chat" data-position="bottom-left">
      {open && (
        <section
          className="sb-chat__panel"
          role="dialog"
          aria-label="SonicBay AI Assistant"
        >
          <header className="sb-chat__header">
            <div className="sb-chat__heading">
              <span className="sb-chat__title">SonicBay Assistant</span>
              <span className="sb-chat__status">
                <span className="sb-chat__status-dot" aria-hidden="true" />
                AI support
              </span>
            </div>
            <div className="sb-chat__header-actions">
              <button
                type="button"
                className="sb-chat__header-btn"
                onClick={resetChat}
              >
                New chat
              </button>
              <button
                type="button"
                className="sb-chat__close"
                onClick={() => setOpen(false)}
                aria-label="Close SonicBay AI Assistant"
              >
                ×
              </button>
            </div>
          </header>

          {USE_MOCK && (
            <div className="sb-chat__notice" role="note">
              Live AI replies require <code>VITE_USE_MOCK_DATA=false</code> in{' '}
              <code>client/.env</code>.
            </div>
          )}

          <div className="sb-chat__messages" ref={messagesRef} aria-live="polite">
            {messages.length === 0 && !sending && !error ? (
              <div className="sb-chat__welcome">
                <div className="sb-chat__row sb-chat__row--assistant">
                  <div className="sb-chat__bubble sb-chat__bubble--assistant">
                    Hi! I am the SonicBay Assistant. Ask me about headphones, orders, payments, or
                    delivery.
                  </div>
                </div>
                <div className="sb-chat__starters" aria-label="Suggested questions">
                  {STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      className="sb-chat__starter"
                      onClick={() => sendMessage(starter)}
                      disabled={sending}
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`sb-chat__row sb-chat__row--${message.role}`}
                  >
                    <div className={`sb-chat__bubble sb-chat__bubble--${message.role}`}>
                      {message.content}
                    </div>
                  </div>
                ))}

                {sending && (
                  <div className="sb-chat__row sb-chat__row--assistant">
                    <div
                      className="sb-chat__bubble sb-chat__bubble--assistant sb-chat__bubble--typing"
                      role="status"
                      aria-label="Assistant is thinking"
                    >
                      <span>Thinking</span>
                      <span className="sb-chat__dots" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                      </span>
                    </div>
                  </div>
                )}

                {error && !sending && (
                  <div className="sb-chat__row sb-chat__row--assistant">
                    <div className="sb-chat__bubble sb-chat__bubble--error" role="alert">
                      <span>{error.message}</span>
                      <button
                        type="button"
                        className="sb-chat__retry"
                        onClick={() => sendMessage(error.retryText, { appendUser: false })}
                        disabled={sending}
                      >
                        Retry
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <form className="sb-chat__form" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              className="sb-chat__input"
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about headphones, orders, or payments..."
              maxLength={1000}
              disabled={sending}
              aria-label="Chat message"
              autoComplete="off"
            />
            <button
              type="submit"
              className="sb-chat__send"
              disabled={sending || !input.trim()}
            >
              {sending ? 'Sending' : 'Send'}
            </button>
          </form>
        </section>
      )}

      {!open && (
        <button
          type="button"
          className="sb-chat__launcher"
          onClick={() => setOpen(true)}
          aria-label="Open SonicBay AI Assistant"
          aria-expanded={open}
        >
          <ChatIcon />
          <span className="sb-chat__launcher-label">Ask AI</span>
        </button>
      )}
    </div>
  );
}
